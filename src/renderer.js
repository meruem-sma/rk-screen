/* UI coordination. Privileged operations are checked again in the main process. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    api = window.rkScreen;
  const { SessionGate, validMessage, inputTypes, RequestLimiter, validVideoKey } =
    window.RKScreenSession;
  const requestLimiter = new RequestLimiter();
  let traffic = new window.RKScreenSession.SessionTraffic();
  const pendingChats = new Map(),
    receivedChats = new Set();
  // Protocol 10: binary file frames on a dedicated channel. The signaling id
  // prefix stays "rkscreen-v9-" on purpose so older builds can still reach a
  // newer one and get an explicit "version" refusal instead of "not found".
  const gate = new SessionGate(),
    PROTOCOL = 10,
    PEER_PREFIX = 'rkscreen-v9-';
  const deviceIdFromPeer = (peerId) => String(peerId).replace(PEER_PREFIX, '');
  let liveLane = null,
    inputSequence = 0,
    lastPointerSent = 0;
  let cursorTimer,
    pointerTimer,
    pendingPointer = null,
    lastCursorPacket = '',
    lastCursorSent = 0;
  let qualityQueue = Promise.resolve(),
    videoInfo = null;
  let videoKey = null,
    hostVideoPending = false,
    activeSource = null,
    switchSources = [],
    switchRevision = 0;
  const {
    selectedRoute,
    receiveSample,
    sendSample,
    FrameMeter,
    AdaptiveQuality,
    RecoveryBudget,
    RealtimeLane,
    RetryBackoff,
  } = window.RKScreenTransport;
  const adaptive = new AdaptiveQuality();
  const frameMeter = new FrameMeter();
  const filePacer = new window.RKScreenTransfer.FilePacer();
  let oldSendStats = null;
  let lastControlSent = '',
    lastControlTime = 0,
    remoteControlRevision = 0;
  let remoteControlState = 'ready',
    remotePointerEnabled = true;
  let fullscreenActive = false,
    fullscreenChanging = false,
    focusAfterFullscreen = false;
  const diagnostics = new window.RKScreenDiagnostics.Diagnostics();
  const sessionMeter = new window.RKScreenDiagnostics.SessionMeter();
  const diagnose = window.RKScreenDiagnostics.diagnose;
  const signalingRetry = new RetryBackoff();
  let recoveryTimer = null,
    recoveryBudget = new RecoveryBudget(),
    qualityWarning = false;
  const { profiles, qualitySettings, geometry, coordinates } = window.RKScreenVideo;
  let peer,
    peerRevision = 0,
    token = null,
    stream = null,
    media = null,
    refreshingVideo = false,
    restartingVideo = false,
    sources = [],
    name = 'Bu bilgisayar',
    deviceId = '',
    connectedName = '';
  let quality = 'balanced',
    runtimeCompatibility = false,
    remotePaused = false,
    remoteInput = false,
    remoteClipboard = false,
    online = false,
    ending = Promise.resolve();
  let connectTimer,
    heartbeat,
    clipTimer,
    reconnectTimer,
    clipboardBaseline = null,
    unread = 0,
    toastTimer,
    lastPong = 0,
    oldStats = null;
  let mouseTimer = null,
    pendingMouse = null,
    lastInputError = 0,
    unicodeKeys = new Set(),
    lastMouse = 0,
    lastCoords = { x: 0, y: 0 },
    pressedButtons = new Set(),
    lastCursor = null,
    ownCursor = null;
  let lastInputSample = 0;
  let transfer = null,
    fileWaiter = null,
    fileTimer = null,
    fileQueue = Promise.resolve(),
    fileLane = null,
    fileFrameQueue = Promise.resolve(),
    queuedFileFrames = 0,
    selectingFile = false,
    queuedFileMessages = 0,
    outgoingFiles = [],
    drainingFiles = false,
    editingDevice = null;
  // Live connection measurements for the details panel, session meter and report.
  let sessionStats = {},
    reportedFreezes = 0,
    reportedFreezeMs = 0,
    lastSessionSummary = null,
    frameWatchEpoch = 0;
  function resetSessionStats() {
    sessionStats = {
      route: null,
      mediaRtt: null,
      dataRtt: null,
      sentFps: null,
      receivedFps: null,
      displayedFps: null,
      encodeMs: null,
      decodeMs: null,
      mbps: null,
      loss: null,
      jitterMs: null,
      freezes: 0,
      freezeMs: 0,
      droppedFrames: 0,
      available: null,
      targetFps: null,
      limitation: null,
      bottleneck: 'unknown',
    };
    reportedFreezes = 0;
    reportedFreezeMs = 0;
  }
  resetSessionStats();
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };
  const savedPrefs = read('menzil_preferences_v3', null);
  const prefs = {
    quality: Object.hasOwn(profiles, savedPrefs?.quality) ? savedPrefs.quality : 'auto',
    clipboard: savedPrefs?.clipboard === true,
    requests: savedPrefs?.requests !== false,
  };
  function toast(text, error = false) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.toggle('error', error);
    $('toast').hidden = false;
    toastTimer = setTimeout(() => ($('toast').hidden = true), error ? 7000 : 4000);
  }
  function errorText(err) {
    if (err?.type || ['NotAllowedError', 'NotReadableError'].includes(err?.name))
      return window.RKScreenErrors.explain(err, navigator.onLine);
    return String(err?.message || err).replace(
      /^Error invoking remote method '[^']+': Error: /,
      '',
    );
  }
  function on(id, event, fn) {
    $(id).addEventListener(event, (e) => {
      Promise.resolve()
        .then(() => fn(e))
        .catch((err) => toast(errorText(err), true));
    });
  }
  function formatted(id) {
    return String(id).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  }
  function message(text, error = false) {
    $('connect-message').textContent = text;
    $('connect-message').classList.toggle('error', error);
  }
  function network(state, label) {
    diagnostics.record('connection', { state });
    online = state === 'online';
    $('network-dot').className = 'status-dot ' + state;
    $('network-label').textContent =
      state === 'online' && !prefs.requests ? 'Gelen istekler kapalı' : label;
    $('retry').hidden = state !== 'offline';
    refreshControls();
  }
  function refreshControls() {
    $('connect-button').disabled = !online || !!gate.connection;
    $('remote-id').disabled = !!gate.connection;
    $('connect-button').firstChild.textContent =
      gate.connection && gate.role === 'controller' && !gate.approved ? 'Bağlanıyor…' : 'Bağlan';
    $('copy-id').disabled = !api || !deviceId;
    $('cancel-connect').hidden = !gate.connection || gate.role !== 'controller' || gate.approved;
    document
      .querySelectorAll('.recent-connect')
      .forEach((b) => (b.disabled = !online || !!gate.connection));
  }
  function send(data, conn = gate.connection) {
    if (!conn?.open) return false;
    try {
      if (inputTypes.has(data.type)) data = { ...data, videoKey };
      if (['mouse-move', 'mouse-button'].includes(data.type))
        data = { ...data, sequence: ++inputSequence };
      if (conn === gate.connection && liveLane?.sendInput(data)) return true;
      if (
        conn === gate.connection &&
        ['mouse-move', 'cursor', 'pointer'].includes(data.type) &&
        !data.pulse
      ) {
        if (liveLane?.send(data)) return true;
        if ((conn.dataChannel?.bufferedAmount || 0) > 16384) return false;
      }
      conn.send(data);
      return true;
    } catch (err) {
      if (inputTypes.has(data.type) && data.type !== 'release-input') {
        // A failed key/button send must not strand earlier pressed input.
        try {
          conn.send({ type: 'release-input', videoKey });
        } catch {}
        pressedButtons.clear();
        unicodeKeys.clear();
        pendingMouse = null;
        if (Date.now() - lastInputError > 5000) {
          lastInputError = Date.now();
          toast('Kontrol kanalı yoğun veya kesildi. Tuşlar bırakıldı; yeniden tıklayın.', true);
        }
      }
      return false;
    }
  }
  function armTimeout(ms, text) {
    clearTimeout(connectTimer);
    const owner = gate.connection;
    connectTimer = setTimeout(() => {
      if (gate.connection === owner) {
        cleanup();
        message(text, true);
        toast(text, true);
      }
    }, ms);
  }
  function showPage(settings) {
    $('dashboard').hidden = settings;
    $('settings-page').hidden = !settings;
    $('nav-home').classList.toggle('selected', !settings);
    $('nav-settings').classList.toggle('selected', settings);
    $('page-label').textContent = settings ? 'Ayarlar' : 'Bağlantı';
  }
  function recentItems() {
    return window.RKScreenDevices.normalize(read('menzil_recents', []));
  }
  function renderRecents() {
    const root = $('recents');
    root.replaceChildren();
    const items = recentItems().sort(
      (a, b) => Number(b.favorite) - Number(a.favorite) || b.time - a.time,
    );
    if (!items.length) {
      const row = document.createElement('div');
      row.className = 'recent-empty';
      row.innerHTML =
        '<svg><use href="#i-clock"/></svg><div><strong>Henüz bir bağlantı yok</strong><p>Bağlandığınız bilgisayarlar burada listelenir.</p></div>';
      root.append(row);
      return;
    }
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'recent-row';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.innerHTML = '<use href="#i-monitor"/>';
      const text = document.createElement('div'),
        title = document.createElement('strong'),
        caption = document.createElement('small');
      title.textContent = item.alias || item.name;
      caption.textContent = formatted(item.id);
      text.append(title, caption);
      const button = document.createElement('button');
      button.className = 'button small recent-connect';
      button.textContent = 'Bağlan';
      button.addEventListener('click', () => {
        $('remote-id').value = formatted(item.id);
        connect(item.id).catch((e) => toast(errorText(e), true));
      });
      const actions = document.createElement('div');
      actions.className = 'recent-actions';
      const favorite = document.createElement('button');
      favorite.className = 'text-button favorite-button';
      favorite.textContent = item.favorite ? '★' : '☆';
      favorite.setAttribute('aria-pressed', String(item.favorite));
      favorite.setAttribute('aria-label', item.favorite ? 'Favoriden kaldır' : 'Favoriye ekle');
      favorite.addEventListener('click', () => {
        write(
          'menzil_recents',
          recentItems().map((v) => (v.id === item.id ? { ...v, favorite: !v.favorite } : v)),
        );
        renderRecents();
      });
      const rename = document.createElement('button');
      rename.className = 'text-button';
      rename.textContent = 'Adlandır';
      rename.addEventListener('click', () => {
        editingDevice = item.id;
        $('device-alias').value = item.alias;
        $('device-dialog').showModal();
        $('device-alias').focus();
      });
      const remove = document.createElement('button');
      remove.className = 'text-button';
      remove.textContent = 'Sil';
      remove.addEventListener('click', () => {
        write(
          'menzil_recents',
          recentItems().filter((v) => v.id !== item.id),
        );
        renderRecents();
      });
      actions.append(favorite, rename, remove, button);
      row.append(icon, text, actions);
      root.append(row);
    }
    refreshControls();
  }
  function saveRecent(id, remoteName) {
    write('menzil_recents', window.RKScreenDevices.remember(recentItems(), id, remoteName));
    renderRecents();
  }
  function newDeviceId() {
    return String(100000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000000));
  }
  function reconnectSignaling(owner, initial = false) {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(
      () => {
        if (peer !== owner || online) return;
        if (owner.destroyed) {
          if (!gate.connection) initPeer();
          return;
        }
        try {
          if (owner.disconnected) owner.reconnect();
          else if (!gate.connection) {
            initPeer();
            return;
          }
        } catch {}
        reconnectSignaling(owner);
      },
      initial ? 10000 : signalingRetry.next(),
    );
  }
  async function initPeer() {
    if (!api) {
      network('offline', 'Arayüz önizlemesi');
      $('retry').hidden = true;
      return;
    }
    clearTimeout(reconnectTimer);
    const revision = ++peerRevision;
    if (peer) {
      peer.removeAllListeners();
      peer.destroy();
    }
    network('waiting', 'Bağlantı hazırlanıyor');
    let config;
    try {
      config = api.connectionConfig
        ? await api.connectionConfig()
        : {
            iceServers: [
              { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
            ],
          };
    } catch (err) {
      network('offline', 'Bağlantı sunucusu ayarını kontrol edin');
      toast(errorText(err), true);
      return;
    }
    if (revision !== peerRevision) return;
    peer = new Peer(PEER_PREFIX + deviceId, { debug: 0, config });
    const ownerPeer = peer;
    reconnectSignaling(ownerPeer, true);
    peer.on('open', () => {
      if (peer !== ownerPeer) return;
      clearTimeout(reconnectTimer);
      signalingRetry.reset();
      network('online', 'Bağlantıya hazır');
    });
    peer.on('disconnected', () => {
      if (peer !== ownerPeer) return;
      network('offline', 'Bağlantı hizmetine erişilemiyor');
      reconnectSignaling(ownerPeer);
    });
    peer.on('error', (err) => {
      if (peer !== ownerPeer) return;
      if (err.type === 'unavailable-id') {
        if (gate.approved) {
          // A stale signaling lease must not tear down an approved P2P session.
          network('offline', 'Bağlantı hizmeti yeniden deneniyor');
          reconnectSignaling(ownerPeer);
          return;
        }
        if (gate.connection) cleanup();
        deviceId = newDeviceId();
        write('menzil_device_id_v3', deviceId);
        $('device-id').textContent = formatted(deviceId);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(initPeer, 1000);
        return;
      }
      if (err.type === 'peer-unavailable') {
        cleanup();
        message(window.RKScreenErrors.explain(err, navigator.onLine), true);
        return;
      }
      if (['network', 'socket-error', 'socket-closed', 'server-error'].includes(err.type)) {
        network('offline', 'Bağlantı hizmeti yeniden deneniyor');
        message(window.RKScreenErrors.explain(err, navigator.onLine), true);
        reconnectSignaling(ownerPeer);
      } else if (gate.connection && !gate.approved) {
        cleanup();
        message(window.RKScreenErrors.explain(err, navigator.onLine), true);
      } else if (err.type === 'webrtc' && media) scheduleVideoRecovery(media);
    });
    peer.on('connection', (conn) => {
      const refusal =
        conn.metadata?.version !== PROTOCOL
          ? 'version'
          : !prefs.requests
            ? 'disabled'
            : !requestLimiter.allow(conn.peer)
              ? 'rate'
              : !gate.reserve(conn, 'host')
                ? 'busy'
                : null;
      if (refusal) {
        const refuse = () => {
          send({ type: 'denied', reason: refusal }, conn);
          setTimeout(() => conn.close(), 100);
        };
        conn.on('open', refuse);
        if (conn.open) refuse();
        return;
      }
      connectedName = window.RKScreenPointer.cleanName(conn.metadata.name);
      bindConnection(conn);
      refreshControls();
      armTimeout(45000, 'Bağlantı isteğinin süresi doldu.');
      let prompted = false;
      const prompt = async () => {
        if (prompted || gate.connection !== conn) return;
        prompted = true;
        await ending;
        if (gate.connection !== conn) return;
        $('incoming-name').textContent = connectedName + ' bağlanmak istiyor';
        $('incoming-id').textContent = 'Cihaz kimliği: ' + formatted(deviceIdFromPeer(conn.peer));
        $('allow-input').checked = false;
        $('allow-clipboard').checked = prefs.clipboard;
        $('allow-audio').checked = false;
        $('accept').disabled = true;
        $('incoming-error').textContent = '';
        $('incoming-dialog').showModal();
        try {
          sources = await api.sources();
          if (gate.connection !== conn) return;
          $('source-select').replaceChildren(
            ...sources.map((s, i) => {
              const o = document.createElement('option');
              o.value = s.id;
              o.textContent = sourceLabel(s, i);
              return o;
            }),
          );
          updateSource();
          $('accept').disabled = !sources.length;
          if (!sources.length)
            $('incoming-error').textContent = 'Paylaşılabilecek ekran bulunamadı.';
        } catch (e) {
          $('incoming-error').textContent = errorText(e);
        }
      };
      conn.on('open', () => prompt().catch((e) => toast(errorText(e), true)));
      if (conn.open) prompt().catch((e) => toast(errorText(e), true));
    });
    peer.on('call', (call) => {
      if (
        !gate.approved ||
        gate.role !== 'controller' ||
        call.peer !== gate.connection?.peer ||
        media ||
        call.metadata?.version !== PROTOCOL ||
        !validVideoKey(videoKey) ||
        call.metadata?.videoKey !== videoKey
      ) {
        call.close();
        return;
      }
      media = call;
      call.answer();
      // PeerJS creates the receiving RTCPeerConnection inside answer().
      bindMedia(call);
      call.on('stream', (remote) => {
        if (media !== call || !gate.approved) return;
        $('remote-video').srcObject = remote;
        startFrameWatch(call);
        $('remote-video')
          .play()
          .catch(() => toast('Görüntüyü başlatmak için uzak ekrana tıklayın.'));
        const audio = remote.getAudioTracks().length > 0;
        $('audio-toggle').disabled = !audio;
        $('audio-toggle').textContent = audio
          ? $('remote-video').muted
            ? 'Sesi aç'
            : 'Sesi kapat'
          : 'Ses paylaşılmıyor';
        $('audio-toggle').setAttribute('aria-pressed', String(audio && !$('remote-video').muted));
        const track = remote.getVideoTracks()[0];
        if (track)
          track.onended = () => {
            if (media === call) scheduleVideoRecovery(call);
          };
        saveRecent(deviceIdFromPeer(call.peer), connectedName);
      });
    });
  }
  function scheduleVideoRecovery(call) {
    if (media !== call || !gate.approved || !gate.connection?.open) return;
    diagnostics.record('recovery');
    if (gate.role === 'controller') {
      if (!refreshingVideo) {
        prepareControllerVideo();
        send({ type: 'video-interrupted', videoKey });
      }
      return;
    }
    if (restartingVideo || recoveryTimer) return;
    const owner = gate.connection,
      ownerToken = token,
      key = videoKey;
    hostVideoPending = true;
    // Pause native input immediately, retaining the current capability until rebuild.
    api.videoState(ownerToken, { videoKey: key, displayId: activeSource.displayId }).catch(() => {
      if (gate.connection === owner && token === ownerToken)
        cleanup('Kontrol güvenli biçimde bekletilemedi.');
    });
    $('host-label').textContent = 'Bağlantı toparlanıyor · Kontrol beklemede';
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null;
      if (gate.connection === owner && media === call && videoKey === key) {
        if (!recoveryBudget.take(Date.now())) {
          cleanup('Görüntü bağlantısı tekrar tekrar kesiliyor. Ağı kontrol edip yeniden bağlanın.');
          return;
        }
        restartHostVideo().catch(() => cleanup('Görüntü yeniden başlatılamadı.'));
      }
    }, 4000);
  }
  function bindMedia(call) {
    call.on('close', () => scheduleVideoRecovery(call));
    call.on('error', () => scheduleVideoRecovery(call));
    const pc = call.peerConnection;
    const reapply = () => {
      if (media === call && gate.role === 'host' && pc.signalingState === 'stable')
        applyQuality().catch(() => {});
    };
    pc?.addEventListener('signalingstatechange', reapply);
    pc?.addEventListener('icecandidateerror', (event) => {
      if (media === call) diagnostics.record('relay-error', { code: event.errorCode });
    });
    pc?.addEventListener('connectionstatechange', () => {
      if (media !== call) return;
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState))
        scheduleVideoRecovery(call);
      if (pc.connectionState === 'connected') {
        reapply();
        if (gate.role === 'controller' && refreshingVideo && $('remote-video').srcObject) {
          startFrameWatch(call);
        }
      }
    });
  }
  function bindConnection(conn) {
    traffic = new window.RKScreenSession.SessionTraffic();
    liveLane = new RealtimeLane(conn.peerConnection, (data) => {
      if (gate.allows(conn)) handleData(conn, data).catch(() => {});
    });
    fileLane = new window.RKScreenTransfer.BinaryFileLane(conn.peerConnection, (frame) => {
      if (gate.allows(conn)) enqueueFileFrame(conn, frame);
    });
    conn.on('data', (data) =>
      handleData(conn, data).catch((err) => {
        if (gate.connection === conn) {
          toast(errorText(err), true);
          cleanup();
        }
      }),
    );
    conn.on('close', () => {
      if (gate.connection === conn) cleanup('Bağlantı sona erdi.');
    });
    conn.on('error', () => {
      if (gate.connection === conn) cleanup(window.RKScreenErrors.explain('disconnected'));
    });
  }
  async function connect(id) {
    if (!navigator.onLine) {
      message(window.RKScreenErrors.explain('offline'), true);
      return;
    }
    if (!api || !online || gate.connection) return;
    if (!/^\d{9}$/.test(id)) {
      message('Dokuz haneli cihaz kimliğini girin.', true);
      return;
    }
    if (id === deviceId) {
      message('Bu bilgisayarın kendi kimliğini girdiniz.', true);
      return;
    }
    await ending;
    if (gate.connection) return;
    const conn = peer.connect(PEER_PREFIX + id, {
      reliable: true,
      metadata: { version: PROTOCOL, name },
    });
    gate.reserve(conn, 'controller');
    bindConnection(conn);
    refreshControls();
    message('Karşı bilgisayara bağlanılıyor…');
    armTimeout(25000, window.RKScreenErrors.explain('timeout'));
    conn.on('open', () => {
      if (gate.connection !== conn) return;
      message('Karşı tarafın onayı bekleniyor…');
      armTimeout(50000, 'Karşı taraf isteğe yanıt vermedi.');
    });
  }
  function updateSource() {
    const source = sources.find((s) => s.id === $('source-select').value);
    if (source) $('source-preview').src = source.thumbnail;
  }
  function sourceLabel(source, index) {
    return (
      'Ekran ' +
      (index + 1) +
      (source.width && source.height ? ' · ' + source.width + ' × ' + source.height : '')
    );
  }
  async function captureSource(source, audio = false) {
    const ratio = window.devicePixelRatio || 1;
    const width = source.width || Math.round((window.screen.width || 1920) * ratio);
    const height = source.height || Math.round((window.screen.height || 1080) * ratio);
    const video = {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: source.id,
        maxFrameRate: runtimeCompatibility ? 30 : 60,
        minWidth: width,
        maxWidth: width,
        minHeight: height,
        maxHeight: height,
      },
    };
    try {
      return await navigator.mediaDevices.getUserMedia({
        video,
        audio: audio ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
      });
    } catch (err) {
      if (!audio) throw err;
      const captured = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      toast('Sistem sesi alınamadı. Ekran sessiz paylaşılıyor.');
      return captured;
    }
  }
  function stopStream(value) {
    value?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
  }
  function prepareControllerVideo() {
    releaseInput();
    refreshingVideo = true;
    stopFrameWatch();
    frameMeter.pause();
    oldStats = null;
    videoInfo = null;
    $('quality-status').textContent = 'Yeni görüntü bilgisi bekleniyor';
    $('stat-fps').textContent = '— FPS';
    $('stat-rate').textContent = '— Mbps';
    lastCursor = null;
    $('remote-cursor').hidden = true;
    $('refresh-video').disabled = true;
    $('remote-video')
      .srcObject?.getTracks()
      .forEach((t) => {
        t.onended = null;
      });
    $('video-wait').hidden = false;
    $('session-state').textContent = 'Görüntü hazırlanıyor · Kontrol beklemede';
    armTimeout(20000, 'Yeni görüntü alınamadı. Bağlantıyı yeniden kurun.');
  }
  async function restartHostVideo(nextStream = stream, source = activeSource) {
    const owner = gate.connection,
      ownerToken = token;
    if (!gate.approved || gate.role !== 'host' || restartingVideo || !source) return false;
    restartingVideo = true;
    clearTimeout(recoveryTimer);
    recoveryTimer = null;
    hostVideoPending = true;
    $('host-screen').disabled = true;
    const nextKey = crypto.randomUUID();
    try {
      await api.videoState(ownerToken, { videoKey: nextKey, displayId: source.displayId });
      if (gate.connection !== owner || token !== ownerToken) return false;
      videoKey = nextKey;
      adaptive.reset();
      activeSource = source;
      const previous = media;
      media = null;
      previous?.close();
      if (stream !== nextStream) {
        stopStream(stream);
        stream = nextStream;
      }
      const track = stream.getVideoTracks()[0];
      track.onended = () => cleanup('Ekran paylaşımı sona erdi.');
      track.contentHint = 'detail';
      $('host-label').textContent = 'Yeni görüntünün ulaşması bekleniyor';
      $('host-detail').textContent = source.label;
      armTimeout(20000, 'Yeni görüntü karşı bilgisayara ulaşmadı.');
      send({ type: 'video-reset', videoKey });
      return true;
    } catch (err) {
      if (gate.connection === owner) cleanup('Görüntü değiştirilemedi: ' + errorText(err));
      return false;
    } finally {
      if (gate.connection === owner) restartingVideo = false;
    }
  }
  async function chooseScreen() {
    const owner = gate.connection;
    if (!gate.approved || gate.role !== 'host' || hostVideoPending) return;
    const revision = ++switchRevision;
    $('switch-source').disabled = false;
    $('switch-cancel').disabled = false;
    $('switch-confirm').disabled = true;
    $('switch-error').textContent = '';
    $('switch-source').replaceChildren();
    $('switch-preview').removeAttribute('src');
    $('screen-dialog').showModal();
    try {
      const list = await api.sources();
      if (gate.connection !== owner || revision !== switchRevision || !$('screen-dialog').open)
        return;
      switchSources = list.map((s, i) => ({ ...s, label: sourceLabel(s, i) }));
      $('switch-source').replaceChildren(
        ...switchSources.map((s) => {
          const option = document.createElement('option');
          option.value = s.id;
          option.textContent = s.label;
          return option;
        }),
      );
      if (switchSources.some((s) => s.id === activeSource?.id))
        $('switch-source').value = activeSource.id;
      updateSwitchPreview();
      if (!list.length) $('switch-error').textContent = 'Paylaşılabilecek ekran bulunamadı.';
    } catch (err) {
      if (gate.connection === owner) $('switch-error').textContent = errorText(err);
    }
  }
  function updateSwitchPreview() {
    const source = switchSources.find((s) => s.id === $('switch-source').value);
    if (source) $('switch-preview').src = source.thumbnail;
    $('switch-confirm').disabled = !source || source.id === activeSource?.id;
  }
  async function switchScreen() {
    const owner = gate.connection,
      ownerToken = token,
      revision = switchRevision;
    const source = switchSources.find((s) => s.id === $('switch-source').value);
    if (
      !source ||
      source.id === activeSource?.id ||
      !gate.approved ||
      gate.role !== 'host' ||
      hostVideoPending
    )
      return;
    $('switch-confirm').disabled = true;
    $('switch-source').disabled = true;
    $('switch-error').textContent = '';
    let captured;
    try {
      // Capture first: if the new source fails, the current screen remains available.
      captured = await captureSource(source, stream?.getAudioTracks().length > 0);
      if (
        gate.connection !== owner ||
        token !== ownerToken ||
        revision !== switchRevision ||
        !$('screen-dialog').open
      )
        return;
      // Once native coordinates are committing, finish the atomic transition.
      $('switch-cancel').disabled = true;
      if (await restartHostVideo(captured, source)) {
        captured = null;
        $('screen-dialog').close();
      }
    } catch (err) {
      if (gate.connection === owner && revision === switchRevision)
        $('switch-error').textContent = errorText(err);
    } finally {
      stopStream(captured);
      if (gate.connection === owner && revision === switchRevision) {
        $('switch-source').disabled = false;
        $('switch-cancel').disabled = false;
        updateSwitchPreview();
      }
    }
  }
  async function accept() {
    const conn = gate.connection;
    if (!conn || gate.role !== 'host' || gate.approved) return;
    $('accept').disabled = true;
    const source = sources.find((s) => s.id === $('source-select').value);
    if (!source) return;
    let captured;
    const input = $('allow-input').checked,
      clipboard = $('allow-clipboard').checked;
    try {
      await ending;
      const localToken = await api.begin({
        role: 'host',
        remoteName: connectedName,
        displayId: source.displayId,
        input,
        clipboard,
      });
      if (gate.connection !== conn) {
        await api.end(localToken);
        return;
      }
      token = localToken;
      videoKey = crypto.randomUUID();
      activeSource = { ...source, label: sourceLabel(source, sources.indexOf(source)) };
      hostVideoPending = true;
      $('host-screen').disabled = true;
      await api.videoState(localToken, { videoKey, displayId: source.displayId });
      captured = await captureSource(source, $('allow-audio').checked);
      if (gate.connection !== conn) {
        captured.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = captured;
      gate.approve(conn);
      remoteClipboard = false;
      $('host-input').checked = input;
      $('host-pointer').checked = true;
      $('host-clipboard').checked = clipboard;
      $('incoming-dialog').close();
      clearTimeout(connectTimer);
      $('host-label').textContent = connectedName + ' ile paylaşım başlatılıyor';
      $('host-detail').textContent =
        $('source-select').selectedOptions[0]?.textContent || 'Ekran paylaşımı';
      $('host-session').hidden = false;
      showPage(false);
      const track = stream.getVideoTracks()[0];
      track.onended = () => cleanup('Ekran paylaşımı sona erdi.');
      track.contentHint = 'detail';
      send({ type: 'granted', version: PROTOCOL, name, input, clipboard, videoKey });
      quality = prefs.quality;
      armTimeout(20000, 'Karşı bilgisayar ekran paylaşımına hazır değil.');
      startSession();
      refreshControls();
    } catch (err) {
      captured?.getTracks().forEach((t) => t.stop());
      if (gate.connection === conn) {
        send({ type: 'denied', reason: 'capture' });
        cleanup();
        toast('Ekran paylaşılamadı: ' + errorText(err), true);
      }
    } finally {
      $('accept').disabled = false;
    }
  }
  async function handleData(conn, m) {
    if (conn !== gate.connection || !m || typeof m !== 'object') return;
    if (!gate.approved) {
      if (gate.role !== 'controller') return;
      if (m.type === 'denied') {
        cleanup();
        message(window.RKScreenErrors.explain(m.reason), true);
        return;
      }
      if (m.type === 'granted' && m.version !== PROTOCOL) {
        cleanup();
        message(window.RKScreenErrors.explain('version'), true);
        return;
      }
      if (
        m.type !== 'granted' ||
        m.version !== PROTOCOL ||
        !validVideoKey(m.videoKey) ||
        typeof m.input !== 'boolean' ||
        typeof m.clipboard !== 'boolean'
      )
        return;
      gate.approve(conn);
      videoKey = m.videoKey;
      connectedName = window.RKScreenPointer.cleanName(m.name);
      $('cursor-name').textContent = connectedName;
      $('self-cursor-name').textContent = name;
      remoteInput = m.input;
      remoteClipboard = m.clipboard;
      const newToken = await api.begin({
        role: 'controller',
        clipboard: prefs.clipboard && remoteClipboard,
      });
      if (gate.connection !== conn) {
        await api.end(newToken);
        return;
      }
      token = newToken;
      liveLane?.start();
      $('session-clipboard').checked = prefs.clipboard;
      $('remote-name').textContent = connectedName;
      $('remote-session').hidden = false;
      prepareControllerVideo();
      $('input-mode').value = remoteInput ? 'control' : 'view';
      $('input-mode').disabled = false;
      $('input-mode').querySelector('[value="control"]').disabled = !remoteInput;
      updateControlStatus();
      $('viewport').focus();
      quality = prefs.quality;
      $('quality').value = quality;
      send({ type: 'quality', value: quality });
      send({ type: 'permissions', input: false, clipboard: prefs.clipboard });
      send({ type: 'ready', videoKey });
      $('chat-partner').textContent = connectedName;
      if (!$('remote-video').srcObject)
        armTimeout(20000, 'Ekran akışı başlamadı. Bağlantıyı yeniden deneyin.');
      startSession();
      refreshControls();
      return;
    }
    // Defense in depth: legacy Base64 file chunks are never accepted. Both
    // peers already agree on PROTOCOL 10; this catches a mismatched sender that
    // somehow reached an approved session and stops the transfer explicitly.
    if (m.type === 'file-chunk') {
      if (typeof m.id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(m.id))
        send({ type: 'file-reply', id: m.id, status: 'error' });
      if (transfer) {
        cancelTransfer(true);
        toast(
          'Eski sürümlü dosya aktarımı desteklenmiyor. İki bilgisayarda da güncel sürümü kullanın.',
          true,
        );
      }
      return;
    }
    if (!validMessage(m) || !token) return;
    if (!traffic.allow(m)) return;
    if (inputTypes.has(m.type)) {
      if (gate.role === 'host') {
        try {
          const currentKey = videoKey;
          const applyStart = performance.now();
          const result = await api.input(token, m);
          if (gate.connection === conn && videoKey === currentKey) {
            publishControl(result, currentKey);
            if (m.type !== 'mouse-move' && performance.now() - lastInputSample > 250) {
              diagnostics.record('input', {
                reason: result?.reason,
                applyMs: performance.now() - applyStart,
              });
              lastInputSample = performance.now();
            }
          }
        } catch (err) {
          if (Date.now() - lastInputError > 5000) {
            lastInputError = Date.now();
            toast(errorText(err), true);
            send({ type: 'input-error' });
          }
        }
      }
      return;
    }
    switch (m.type) {
      case 'video-interrupted':
        if (gate.role === 'host' && m.videoKey === videoKey && media) scheduleVideoRecovery(media);
        break;
      case 'refresh-video':
        if (gate.role === 'host' && stream && m.videoKey === videoKey) await restartHostVideo();
        break;
      case 'video-reset':
        if (gate.role !== 'controller' || m.videoKey === videoKey) break;
        prepareControllerVideo();
        videoKey = m.videoKey;
        {
          const previous = media;
          media = null;
          previous?.close();
        }
        $('remote-video').srcObject = null;
        send({ type: 'ready', videoKey });
        break;
      case 'video-visible':
        if (gate.role === 'host' && hostVideoPending && media && m.videoKey === videoKey) {
          const ownerToken = token;
          if (await api.videoReady(ownerToken, videoKey)) {
            if (gate.connection !== conn || token !== ownerToken || m.videoKey !== videoKey) break;
            hostVideoPending = false;
            clearTimeout(recoveryTimer);
            recoveryTimer = null;
            clearTimeout(connectTimer);
            $('host-screen').disabled = false;
            $('host-label').textContent = connectedName + ' ekranınızı görüntülüyor';
          }
        }
        break;
      case 'ready':
        if (gate.role === 'host' && stream && !media && m.videoKey === videoKey) {
          media = peer.call(conn.peer, stream, { metadata: { version: PROTOCOL, videoKey } });
          bindMedia(media);
          await applyQuality();
        }
        break;
      case 'input-error':
        remoteControlState = 'windows';
        releaseInput(false);
        updateControlStatus();
        toast(
          'Windows kontrolü engelledi. Karşı bilgisayardaki izinleri ve uygulamanın yetki düzeyini kontrol edin.',
          true,
        );
        break;
      case 'control-state':
        if (
          gate.role === 'controller' &&
          m.videoKey === videoKey &&
          m.revision >= remoteControlRevision
        ) {
          const changed = remoteControlState !== m.state;
          remoteControlRevision = m.revision;
          remoteControlState = m.state;
          remotePointerEnabled = m.pointerEnabled;
          remotePaused = ['local', 'manual', 'permission', 'video', 'busy'].includes(m.state);
          if (changed && (remotePaused || m.state === 'windows')) releaseInput(false);
          if (!remotePointerEnabled) {
            pendingPointer = null;
            ownCursor = null;
          }
          if (changed) diagnostics.record('control', { control: m.state });
          updateControlStatus();
          positionCursor();
        }
        break;
      case 'bye':
        cleanup('Karşı taraf bağlantıyı bitirdi.');
        break;
      case 'ping':
        send({ type: 'pong', time: m.time });
        if (gate.role === 'host') await api.inputKeepAlive?.(token);
        break;
      case 'pong':
        lastPong = Date.now();
        {
          const rtt = Math.max(0, performance.now() - m.time);
          $('stat-ping').textContent = Math.round(rtt) + ' ms';
          $('stat-ping').title =
            'Veri kanalında gidiş-dönüş süresi; görüntünün uçtan uca gecikmesi değildir.';
          sessionStats.dataRtt = rtt;
          diagnostics.record('data-network', { rtt });
          if (gate.role === 'controller' && $('session-details').open) updateSessionDetails();
        }
        break;
      case 'chat':
        send({ type: 'chat-ack', id: m.id });
        if (!receivedChats.has(m.id)) {
          receivedChats.add(m.id);
          if (receivedChats.size > 200) receivedChats.delete(receivedChats.values().next().value);
          addChat(m.text, false, m.id);
        }
        break;
      case 'chat-ack': {
        const item = pendingChats.get(m.id);
        if (item) {
          clearTimeout(item.timer);
          item.status.textContent = 'Teslim edildi';
          item.retry.hidden = true;
          pendingChats.delete(m.id);
        }
        break;
      }
      case 'permissions':
        remoteClipboard = m.clipboard;
        if (gate.role === 'controller') {
          const wasAllowed = remoteInput;
          remoteInput = m.input;
          if (!wasAllowed && remoteInput) $('input-mode').value = 'control';
          $('input-mode').disabled = false;
          $('input-mode').querySelector('[value="control"]').disabled = !remoteInput;
          if (!remoteInput) {
            $('input-mode').value = 'view';
            send({ type: 'release-input' });
          }
          updateControlStatus();
          await api.clipboardPermission(token, $('session-clipboard').checked && remoteClipboard);
        }
        clipboardBaseline = null;
        break;
      case 'clipboard':
        if (clipboardEnabled() && remoteClipboard) {
          clipboardBaseline = m.text;
          await api.clipboardWrite(token, m.text);
        }
        break;
      case 'quality':
        if (gate.role === 'host') {
          if (quality !== m.value) adaptive.reset();
          quality = m.value;
          adaptive.reset();
          await applyQuality();
        }
        break;
      case 'cursor':
        if (gate.role === 'controller' && m.videoKey === videoKey) {
          if (m.control !== lastCursor?.control)
            diagnostics.record('control', { control: m.control || 'none' });
          // Legacy hosts only carry state on the lossy position channel.
          if (!remoteControlRevision) {
            const paused = m.control === 'local' || m.control === 'manual';
            if (paused && !remotePaused) releaseInput(false);
            remotePaused = paused;
            remoteControlState = paused ? m.control : 'ready';
          }
          lastCursor = m;
          updateControlStatus();
          positionCursor();
        }
        break;
      case 'pointer':
        if (gate.role === 'host' && m.videoKey === videoKey) await api.pointer(token, m);
        break;
      case 'video-info':
        if (gate.role === 'controller' && m.videoKey === videoKey) {
          diagnostics.record('video', { ...m, profile: quality });
          videoInfo = m;
          updateQualityStatus();
        }
        break;
      default:
        if (m.type.startsWith('file-')) {
          if (m.type === 'file-reply') receiveFileReply(m);
          else {
            if (queuedFileMessages >= 10) {
              cleanup('Geçersiz dosya aktarım trafiği.');
              return;
            }
            queuedFileMessages++;
            fileQueue = fileQueue
              .then(() => receiveFileMessage(conn, m))
              .catch((err) => {
                if (gate.connection === conn) {
                  cancelTransfer(true);
                  toast(errorText(err), true);
                }
              })
              .finally(() => queuedFileMessages--);
          }
        }
    }
  }
  function applyQuality() {
    const ownerStream = stream,
      ownerMedia = media,
      requested = quality;
    const task = qualityQueue.then(() => configureQuality(ownerStream, ownerMedia, requested));
    qualityQueue = task.catch(() => {});
    return task;
  }
  async function configureQuality(ownerStream, ownerMedia, requested) {
    if (
      !ownerStream ||
      !ownerMedia?.peerConnection ||
      stream !== ownerStream ||
      media !== ownerMedia
    )
      return;
    const track = ownerStream.getVideoTracks()[0];
    if (!track) return;
    const settings = track.getSettings();
    const p = adaptive.limits(
      qualitySettings(requested, settings.width, settings.height, runtimeCompatibility),
    );
    track.contentHint = p.hint;
    await track.applyConstraints({ frameRate: { ideal: p.fps, max: p.fps } }).catch(qualityFailed);
    if (stream !== ownerStream || media !== ownerMedia) return;
    for (const sender of ownerMedia.peerConnection.getSenders()) {
      if (sender.track?.kind !== 'video') continue;
      const params = sender.getParameters();
      if (!params.encodings?.length) continue;
      for (const enc of params.encodings) {
        enc.scaleResolutionDownBy = p.scale;
        enc.maxBitrate = p.bitrate;
        enc.maxFramerate = p.fps;
      }
      params.degradationPreference = p.degradation;
      await sender.setParameters(params).catch(qualityFailed);
    }
  }
  function qualityFailed() {
    diagnostics.record('quality', { state: 'unsupported' });
    if (qualityWarning) return;
    qualityWarning = true;
    toast(
      'Bazı görüntü hedefleri uygulanamadı. Donanımın desteklediği ayarlar kullanılıyor.',
      true,
    );
  }
  function clipboardEnabled() {
    return gate.role === 'host' ? $('host-clipboard').checked : $('session-clipboard').checked;
  }
  function publishControl(status, currentKey) {
    if (!window.RKScreenControl.validStatus(status) || !currentKey) return;
    const message = {
      type: 'control-state',
      state: status.state,
      pointerEnabled: status.pointerEnabled,
      revision: status.revision,
      videoKey: currentKey,
    };
    const signature = JSON.stringify(message);
    if (signature === lastControlSent && Date.now() - lastControlTime < 1000) return;
    if (send(message)) {
      lastControlSent = signature;
      lastControlTime = Date.now();
    }
  }
  function msText(value, digits = 0) {
    return Number.isFinite(value) ? value.toFixed(digits) + ' ms' : '—';
  }
  function fpsText(value) {
    return Number.isFinite(value) ? Math.round(value) + ' FPS' : '—';
  }
  function bottleneckText(value) {
    return (
      {
        none: 'Belirgin bir darboğaz görülmüyor.',
        network: 'Darboğaz ağda görünüyor: kayıp veya bant genişliği sınırlı.',
        cpu: 'Darboğaz gönderen bilgisayarın işlemcisinde görünüyor.',
        receiver:
          'Gönderim geliyor ama gösterim/çözme geride: alan bilgisayar zorlanıyor olabilir.',
        other: 'Kaynak başka bir nedenle sınırlı (ör. yakalama veya pencere boyutu).',
        unknown: 'Ölçümler kesin bir neden göstermiyor.',
      }[value] || 'Ölçümler kesin bir neden göstermiyor.'
    );
  }
  function resetSessionDetails() {
    for (const id of [
      'detail-route',
      'detail-media-rtt',
      'detail-data-rtt',
      'detail-received-fps',
      'detail-displayed-fps',
      'detail-decode',
      'detail-bitrate',
      'detail-loss',
      'detail-freezes',
      'detail-available',
    ])
      $(id).textContent = '—';
    $('detail-diagnosis').textContent =
      'İlk ölçümler bekleniyor; özet birkaç saniye içinde güncellenir.';
    $('session-details').open = false;
    $('host-metrics').textContent = '';
    $('host-metrics').hidden = true;
  }
  function updateSessionDetails() {
    if (gate.role !== 'controller') return;
    const s = sessionStats;
    $('detail-route').textContent =
      s.route === 'relay' ? 'Aktarma sunucusu' : s.route === 'direct' ? 'Doğrudan' : '—';
    $('detail-media-rtt').textContent = msText(s.mediaRtt);
    $('detail-data-rtt').textContent = msText(s.dataRtt);
    $('detail-received-fps').textContent = fpsText(s.receivedFps);
    $('detail-displayed-fps').textContent = fpsText(s.displayedFps);
    $('detail-decode').textContent = msText(s.decodeMs);
    $('detail-bitrate').textContent = Number.isFinite(s.mbps) ? s.mbps.toFixed(1) + ' Mbps' : '—';
    $('detail-loss').textContent = Number.isFinite(s.loss) ? '%' + s.loss.toFixed(1) : '—';
    $('detail-freezes').textContent =
      (s.freezes || 0) + ' · ' + Math.round(s.freezeMs || 0) + ' ms';
    $('detail-available').textContent = Number.isFinite(s.available)
      ? (s.available / 1000000).toFixed(1) + ' Mbps'
      : '—';
    $('detail-diagnosis').textContent = bottleneckText(s.bottleneck);
  }
  function updateHostMetrics(effective, outgoing) {
    if (gate.role !== 'host' || $('host-session').hidden) return;
    const parts = [];
    if (Number.isFinite(outgoing.sentFps))
      parts.push('Gönderim ' + Math.round(outgoing.sentFps) + ' FPS');
    if (Number.isFinite(outgoing.encodeMs))
      parts.push('kodlama ' + Math.round(outgoing.encodeMs) + ' ms');
    parts.push(
      'hedef ' +
        effective.fps +
        ' FPS · tavan ' +
        (effective.bitrate / 1000000).toFixed(1) +
        ' Mbps',
    );
    $('host-metrics').textContent = parts.join(' · ');
    $('host-metrics').hidden = false;
  }
  // Called once per media measurement interval. Values stay missing (not zero)
  // when the peer does not provide them; SessionMeter averages only real samples.
  function addMeterSample(now = performance.now()) {
    if (sessionMeter.startedAt === null) return;
    const s = sessionStats;
    const host = gate.role === 'host';
    s.bottleneck = diagnose({
      limitation: s.limitation,
      networkLimited: host ? adaptive.networkLimited : undefined,
      loss: s.loss,
      rtt: s.mediaRtt ?? s.dataRtt,
      targetFps: s.targetFps,
      sentFps: host ? s.sentFps : null,
      encodeMs: host ? s.encodeMs : null,
      receivedFps: host ? null : s.receivedFps,
      displayedFps: host ? null : s.displayedFps,
      decodeMs: host ? null : s.decodeMs,
    });
    const freezeDelta = Math.max(0, (s.freezes || 0) - reportedFreezes);
    const freezeMsDelta = Math.max(0, (s.freezeMs || 0) - reportedFreezeMs);
    reportedFreezes = s.freezes || 0;
    reportedFreezeMs = s.freezeMs || 0;
    sessionMeter.add({
      sentFps: host ? s.sentFps : undefined,
      receivedFps: host ? undefined : s.receivedFps,
      displayedFps: host ? undefined : s.displayedFps,
      encodeMs: host ? s.encodeMs : undefined,
      decodeMs: host ? undefined : s.decodeMs,
      mbps: s.mbps,
      loss: s.loss,
      rtt: s.mediaRtt ?? s.dataRtt,
      jitterMs: host ? undefined : s.jitterMs,
      route: s.route,
      profile: quality,
      bottleneck: s.bottleneck,
      freezes: freezeDelta,
      freezeMs: freezeMsDelta,
      droppedFrames: host ? 0 : s.droppedFrames,
    });
    updateSessionDetails();
  }
  function summarizeCurrentSession() {
    if (sessionMeter.startedAt === null) return null;
    return sessionMeter.summary(performance.now(), {
      role: gate.role,
      bottleneck: sessionStats.bottleneck || 'unknown',
    });
  }
  function summaryToast(summary) {
    const parts = ['Oturum özeti'];
    if (summary.route === 'relay') parts.push('Aktarma sunucusu');
    else if (summary.route === 'direct') parts.push('Doğrudan');
    if (Number.isFinite(summary.displayedFps))
      parts.push(Math.round(summary.displayedFps) + ' FPS gösterim');
    else if (Number.isFinite(summary.sentFps))
      parts.push(Math.round(summary.sentFps) + ' FPS gönderim');
    if (Number.isFinite(summary.loss)) parts.push('%' + summary.loss.toFixed(1) + ' kayıp');
    if (summary.freezes) parts.push(summary.freezes + ' donma');
    return parts.join(' · ');
  }
  // Ends the current measurement window, stores it for the report and records
  // a compact 'session' event. Safe to call when no measured session exists.
  function finishSession() {
    const summary = summarizeCurrentSession();
    sessionMeter.reset();
    if (!summary) return null;
    lastSessionSummary = summary;
    diagnostics.record('session', { ...summary });
    return summaryToast(summary);
  }
  function currentSummary() {
    if (gate.approved && sessionMeter.startedAt !== null) return summarizeCurrentSession();
    return lastSessionSummary;
  }
  function stopFrameWatch() {
    frameWatchEpoch++;
  }
  function startFrameWatch(call) {
    const video = $('remote-video');
    frameMeter.pause();
    const epoch = ++frameWatchEpoch;
    if (typeof video.requestVideoFrameCallback !== 'function') return;
    const watchKey = videoKey;
    const step = (_now, metadata) => {
      if (
        epoch !== frameWatchEpoch ||
        media !== call ||
        gate.role !== 'controller' ||
        !gate.approved
      )
        return;
      frameMeter.frame(metadata, performance.now());
      if (refreshingVideo && videoKey === watchKey) {
        refreshingVideo = false;
        clearTimeout(connectTimer);
        $('refresh-video').disabled = false;
        $('video-wait').hidden = true;
        refreshVideoLayout();
        send({ type: 'video-visible', videoKey });
        updateControlStatus();
      }
      video.requestVideoFrameCallback(step);
    };
    video.requestVideoFrameCallback(step);
  }
  function startSession() {
    clearInterval(heartbeat);
    clearInterval(clipTimer);
    clearInterval(cursorTimer);
    clearInterval(pointerTimer);
    lastCursorPacket = '';
    lastControlSent = '';
    lastControlTime = 0;
    remoteControlRevision = 0;
    remoteControlState = 'ready';
    remotePointerEnabled = true;
    inputSequence = 0;
    lastPointerSent = 0;
    lastPong = Date.now();
    sessionMeter.start(performance.now());
    resetSessionStats();
    frameMeter.reset();
    stopFrameWatch();
    resetSessionDetails();
    const verificationOwner = gate.connection;
    $('host-code').textContent = $('session-code').textContent = 'Doğrulama kodu bekleniyor';
    window.RKScreenVerification.verificationCode(verificationOwner?.peerConnection)
      .then((code) => {
        if (gate.connection !== verificationOwner || !gate.approved) return;
        $('host-code').textContent = $('session-code').textContent = code
          ? 'Kod: ' + code
          : 'Doğrulama kodu alınamadı';
      })
      .catch(() => {});
    adaptive.reset();
    recoveryBudget = new RecoveryBudget();
    qualityWarning = false;
    oldStats = null;
    oldSendStats = null;
    filePacer.reset(gate.role === 'host');
    clipboardBaseline = null;
    remotePaused = false;
    $('host-pause').setAttribute('aria-pressed', 'false');
    $('host-pause').textContent = 'Kontrolü duraklat';
    $('chat-partner').textContent = connectedName;
    const owner = gate.connection;
    let pollingCursor = false;
    cursorTimer = setInterval(async () => {
      if (
        pollingCursor ||
        gate.connection !== owner ||
        gate.role !== 'host' ||
        !token ||
        hostVideoPending
      )
        return;
      pollingCursor = true;
      const currentKey = videoKey;
      try {
        const p = await api.cursor(token);
        if (gate.connection === owner && videoKey === currentKey && p)
          publishControl(p, currentKey);
        if (
          gate.connection !== owner ||
          videoKey !== currentKey ||
          !p ||
          ((!liveLane?.channel || liveLane.channel.readyState !== 'open') &&
            (owner.dataChannel?.bufferedAmount || 0) > 16384)
        )
          return;
        const signature = JSON.stringify(p);
        if (signature !== lastCursorPacket || Date.now() - lastCursorSent > 1000) {
          if (!send({ type: 'cursor', ...p, videoKey: currentKey })) return;
          lastCursorPacket = signature;
          lastCursorSent = Date.now();
        }
      } catch {
      } finally {
        pollingCursor = false;
      }
    }, 50);
    pointerTimer = setInterval(() => {
      if (
        !pendingPointer ||
        gate.connection !== owner ||
        refreshingVideo ||
        ((!liveLane?.channel || liveLane.channel.readyState !== 'open') &&
          (owner.dataChannel?.bufferedAmount || 0) > 16384)
      )
        return;
      if (Date.now() - lastPointerSent > 750 || pendingPointer.changed) {
        if (send({ type: 'pointer', ...pendingPointer, videoKey })) {
          pendingPointer.changed = false;
          lastPointerSent = Date.now();
        }
      }
    }, 40);
    let measuring = false;
    heartbeat = setInterval(async () => {
      if (gate.connection !== owner || !gate.approved) return;
      if (Date.now() - lastPong > 30000) {
        cleanup('Bağlantı yanıt vermiyor.');
        return;
      }
      send({ type: 'ping', time: performance.now() });
      if (measuring) return;
      measuring = true;
      try {
        const sampleNow = performance.now();
        if (gate.role === 'controller') {
          frameMeter.stall(
            sampleNow,
            !refreshingVideo && $('video-wait').hidden && !$('remote-video').paused,
          );
        }
        if (media?.peerConnection) {
          const currentMedia = media,
            currentKey = videoKey;
          const stats = await media.peerConnection.getStats();
          if (gate.connection !== owner || media !== currentMedia || videoKey !== currentKey)
            return;
          const route = selectedRoute(stats);
          const routeLabel =
            route.route === 'relay'
              ? 'Aktarma sunucusu'
              : route.route === 'direct'
                ? 'Doğrudan'
                : 'Rota —';
          $('stat-network').textContent = routeLabel;
          $('stat-network').title =
            'Medya gecikmesi: ' + (route.rtt === null ? '—' : Math.round(route.rtt) + ' ms');
          let changed = false;
          stats.forEach((r) => {
            if (gate.role === 'host' && r.type === 'outbound-rtp' && r.kind === 'video') {
              const outgoing = sendSample(r, oldSendStats);
              filePacer.updateMedia({
                ...route,
                videoBitrate: outgoing.videoBitrate,
                limitation: r.qualityLimitationReason,
                loss: window.RKScreenTransport.remoteLoss(stats.get(r.remoteId)),
              });
              oldSendStats = outgoing.previous;
              const source = stream?.getVideoTracks()[0]?.getSettings() || {};
              const profile = qualitySettings(
                quality,
                source.width,
                source.height,
                runtimeCompatibility,
              );
              changed =
                adaptive.update(profile, {
                  ...route,
                  limitation: r.qualityLimitationReason,
                  loss: window.RKScreenTransport.remoteLoss(stats.get(r.remoteId)),
                }) || changed;
              const effective = adaptive.limits(profile);
              const remoteLoss = window.RKScreenTransport.remoteLoss(stats.get(r.remoteId));
              diagnostics.record('video', {
                encodeMs: outgoing.encodeMs,
                sentFps: outgoing.sentFps,
                mbps: Number.isFinite(outgoing.videoBitrate)
                  ? outgoing.videoBitrate / 1000000
                  : undefined,
                loss: remoteLoss ?? undefined,
                profile: quality,
                limitation: r.qualityLimitationReason,
                route: route.route || 'unknown',
                rtt: route.rtt,
                available: route.available,
                sourceWidth: source.width,
                sourceHeight: source.height,
                sentWidth: r.frameWidth,
                sentHeight: r.frameHeight,
                targetFps: effective.fps,
                maxBitrate: effective.bitrate,
              });
              sessionStats.sentFps = outgoing.sentFps;
              sessionStats.encodeMs = outgoing.encodeMs;
              sessionStats.mbps = Number.isFinite(outgoing.videoBitrate)
                ? outgoing.videoBitrate / 1000000
                : null;
              sessionStats.loss = remoteLoss;
              sessionStats.mediaRtt = route.rtt;
              sessionStats.route = route.route;
              sessionStats.available = route.available;
              sessionStats.targetFps = effective.fps;
              sessionStats.limitation = r.qualityLimitationReason;
              updateHostMetrics(effective, outgoing);
              send({
                type: 'video-info',
                targetFps: effective.fps,
                maxBitrate: effective.bitrate,
                videoKey,
                sourceWidth: source.width || 0,
                sourceHeight: source.height || 0,
                sentWidth: r.frameWidth || 0,
                sentHeight: r.frameHeight || 0,
                limitation: ['none', 'cpu', 'bandwidth', 'other'].includes(
                  r.qualityLimitationReason,
                )
                  ? r.qualityLimitationReason
                  : 'unknown',
              });
            }
            if (r.type === 'inbound-rtp' && r.kind === 'video') {
              const sample = receiveSample(r, oldStats);
              const frameSample = frameMeter.sample();
              const decodeMs = sample.decodeMs ?? frameSample.decodeMs ?? null;
              diagnostics.record('receive', {
                ...sample,
                decodeMs: decodeMs ?? undefined,
                displayedFps: frameSample.displayedFps ?? undefined,
                freezes: frameSample.freezes,
                freezeMs: frameSample.freezeMs,
                route: route.route || 'unknown',
                rtt: route.rtt,
              });
              $('stat-fps').textContent =
                sample.fps === null ? '— FPS' : Math.round(sample.fps) + ' FPS';
              $('stat-rate').textContent =
                sample.mbps === null ? '— Mbps' : sample.mbps.toFixed(1) + ' Mbps';
              $('stat-network').textContent =
                routeLabel +
                (sample.loss === null ? '' : ' · %' + sample.loss.toFixed(1) + ' kayıp');
              sessionStats.receivedFps = sample.fps;
              sessionStats.mbps = sample.mbps;
              sessionStats.loss = sample.loss;
              sessionStats.jitterMs = sample.jitterMs;
              sessionStats.mediaRtt = route.rtt;
              sessionStats.route = route.route;
              sessionStats.available = route.available;
              sessionStats.decodeMs = decodeMs;
              sessionStats.displayedFps = frameSample.displayedFps ?? null;
              sessionStats.freezes = frameSample.freezes;
              sessionStats.freezeMs = frameSample.freezeMs;
              sessionStats.droppedFrames = sample.droppedFrames || 0;
              if (videoInfo) {
                sessionStats.targetFps = videoInfo.targetFps ?? null;
                sessionStats.limitation = videoInfo.limitation ?? null;
              }
              oldStats = sample.previous;
            }
          });
          addMeterSample(performance.now());
          if (changed) await applyQuality();
        }
      } catch {
      } finally {
        measuring = false;
      }
    }, 2000);
    let reading = false;
    clipTimer = setInterval(async () => {
      if (reading || !token || !clipboardEnabled() || !remoteClipboard) return;
      reading = true;
      try {
        const text = await api.clipboardRead(token);
        if (gate.connection !== owner || text === null) return;
        if (clipboardBaseline === null) {
          clipboardBaseline = text;
          return;
        }
        if (text !== clipboardBaseline) {
          clipboardBaseline = text;
          send({ type: 'clipboard', text });
        }
      } catch {
      } finally {
        reading = false;
      }
    }, 1200);
  }
  function cleanup(reason) {
    const conn = gate.connection,
      oldToken = token;
    const summary = finishSession();
    if (conn?.open && gate.approved) send({ type: 'bye' }, conn);
    releaseInput();
    gate.reset();
    fileLane?.close();
    fileLane = null;
    liveLane?.close();
    liveLane = null;
    videoKey = null;
    hostVideoPending = false;
    restartingVideo = false;
    activeSource = null;
    switchSources = [];
    switchRevision++;
    $('switch-cancel').disabled = false;
    $('screen-dialog').close();
    $('host-screen').disabled = false;
    refreshingVideo = false;
    $('refresh-video').disabled = false;
    token = null;
    clearTimeout(connectTimer);
    clearTimeout(recoveryTimer);
    recoveryTimer = null;
    clearInterval(heartbeat);
    clearInterval(clipTimer);
    clearInterval(cursorTimer);
    clearInterval(pointerTimer);
    pendingPointer = null;
    videoInfo = null;
    $('quality-status').textContent = 'Görüntü bilgisi bekleniyor';
    clearTimeout(fileTimer);
    if (fileWaiter) {
      const w = fileWaiter;
      fileWaiter = null;
      clearTimeout(w.timer);
      w.reject(new Error('Aktarım iptal edildi.'));
    }
    transfer?.chunks?.cancel(new Error('Bağlantı sona erdi.'));
    transfer?.abort?.abort();
    outgoingFiles = [];
    transfer = null;
    $('transfer-panel').hidden = true;
    $('file-approval').hidden = true;
    if (stream) {
      const old = stream;
      stream = null;
      old.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    }
    const oldMedia = media;
    media = null;
    try {
      oldMedia?.close();
    } catch {}
    try {
      conn?.close();
    } catch {}
    ending = ending.then(() => (oldToken ? api.end(oldToken).catch(() => {}) : undefined));
    $('remote-video').srcObject = null;
    $('remote-video').muted = true;
    $('remote-session').hidden = true;
    $('host-session').hidden = true;
    $('chat-panel').hidden = true;
    $('incoming-dialog').close();
    $('video-wait').hidden = false;
    $('remote-cursor').hidden = true;
    lastCursor = null;
    $('stat-ping').textContent = '— ms';
    $('stat-resolution').textContent = '—';
    $('stat-fps').textContent = '— FPS';
    $('stat-rate').textContent = '— Mbps';
    $('stat-network').textContent = 'Rota —';
    $('stat-network').title = '';
    for (const item of pendingChats.values()) clearTimeout(item.timer);
    pendingChats.clear();
    receivedChats.clear();
    $('chat-input').value = '';
    $('chat-search').value = '';
    $('chat-count').textContent = '0 / 4000';
    $('chat-new').hidden = true;
    $('chat-messages').replaceChildren();
    unread = 0;
    $('chat-unread').hidden = true;
    pressedButtons.clear();
    remoteInput = false;
    remotePaused = false;
    remoteControlRevision = 0;
    remoteControlState = 'ready';
    remotePointerEnabled = true;
    remoteClipboard = false;
    $('host-code').textContent = $('session-code').textContent = 'Doğrulama kodu bekleniyor';
    clipboardBaseline = null;
    refreshControls();
    message(reason || 'Bağlantı, karşı tarafın onayıyla başlar.', !!reason);
    if (reason) toast(reason);
    else if (summary) toast(summary);
    // A destroyed signaling peer could not be replaced while the session was active.
    if (!online && peer) reconnectSignaling(peer);
    return ending;
  }

  function addChat(text, mine, id) {
    const root = $('chat-messages');
    const nearBottom = root.scrollHeight - root.scrollTop - root.clientHeight < 48;
    root.querySelector('.empty-chat')?.remove();
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble' + (mine ? ' mine' : '');
    bubble.dataset.messageId = id;
    bubble.dataset.time = String(Date.now());
    bubble.dataset.text = text;
    bubble.dataset.mine = String(mine);
    const body = document.createElement('p');
    body.className = 'chat-text';
    body.textContent = text;
    bubble.append(body);
    const time = document.createElement('time');
    time.textContent = new Date().toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    bubble.append(time);
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'text-button chat-copy';
    copy.textContent = 'Kopyala';
    copy.addEventListener('click', () =>
      api
        ?.copyText?.(text)
        .then(() => toast('Mesaj kopyalandı.'))
        .catch((err) => toast(errorText(err), true)),
    );
    bubble.append(copy);
    if (mine) {
      const status = document.createElement('span');
      status.className = 'chat-delivery';
      status.setAttribute('role', 'status');
      bubble.append(status);
      const retry = document.createElement('button');
      retry.className = 'text-button chat-retry';
      retry.textContent = 'Yeniden dene';
      retry.type = 'button';
      retry.hidden = true;
      bubble.append(retry);
      const item = { id, text, status, retry, timer: null, connection: gate.connection };
      pendingChats.set(id, item);
      retry.addEventListener('click', () => deliverChat(item));
    }
    root.append(bubble);
    filterChat();
    while (root.children.length > 200) {
      const old = root.firstChild,
        item = pendingChats.get(old.dataset.messageId);
      if (item) clearTimeout(item.timer);
      pendingChats.delete(old.dataset.messageId);
      old.remove();
    }
    if (mine || nearBottom) {
      root.scrollTop = root.scrollHeight;
      $('chat-new').hidden = true;
    } else $('chat-new').hidden = false;
    if (!mine && $('chat-panel').hidden) {
      unread++;
      $('chat-unread').hidden = false;
      $('chat-unread').textContent = unread > 99 ? '99+' : String(unread);
      toast('Yeni sohbet mesajı');
    }
  }
  function filterChat() {
    const query = $('chat-search').value.toLocaleLowerCase('tr-TR');
    for (const bubble of $('chat-messages').querySelectorAll('.chat-bubble'))
      bubble.hidden = !bubble.dataset.text.toLocaleLowerCase('tr-TR').includes(query);
  }
  function deliverChat(item) {
    clearTimeout(item.timer);
    item.retry.hidden = true;
    item.status.textContent = 'Gönderiliyor…';
    const failed = () => {
      item.status.textContent = 'Teslim doğrulanamadı';
      item.retry.hidden = false;
    };
    if (
      !gate.approved ||
      gate.connection !== item.connection ||
      !send({ type: 'chat', id: item.id, text: item.text })
    ) {
      failed();
      return;
    }
    item.timer = setTimeout(failed, 10000);
  }
  function submitChat() {
    const text = $('chat-input').value.trim();
    if (!text || text.length > 4000 || !gate.approved) return;
    const id = crypto.randomUUID();
    addChat(text, true, id);
    deliverChat(pendingChats.get(id));
    $('chat-input').value = '';
    $('chat-count').textContent = '0 / 4000';
    $('chat-input').focus();
  }
  function openChat() {
    if (!gate.approved) return;
    $('chat-panel').hidden = false;
    unread = 0;
    $('chat-unread').hidden = true;
    $('chat-input').focus();
  }
  function canControl() {
    return (
      gate.approved &&
      gate.role === 'controller' &&
      remoteInput &&
      !remotePaused &&
      !fullscreenChanging &&
      document.hasFocus() &&
      !refreshingVideo &&
      $('video-wait').hidden &&
      $('input-mode').value === 'control'
    );
  }
  function updateControlStatus() {
    const help = {
      ready: 'Ekran sahibi faresini kullanırken uzak kontrol bekler. Çıkış: Ctrl+Alt+Shift+Boşluk.',
      local: 'Ekran sahibi faresini kullanıyor. İşaretleme açık; tıklama ve klavye bekliyor.',
      manual: 'Ekran sahibi kontrolü duraklattı. İzin verilen işaretçiler kullanılabilir.',
      permission:
        'Ekran sahibi fare ve klavye izni vermedi. Yalnızca izleyebilir veya işaretleyebilirsiniz.',
      video: 'Yeni görüntü gelene kadar yanlış ekrana tıklamayı önlemek için kontrol bekliyor.',
      windows:
        'Windows girdiyi kabul etmedi. Normal bir pencereye yeniden tıklayın; yönetici/UAC pencereleri kontrolü sınırlayabilir.',
      busy: 'Kontrol bağlantısı yoğun. Girdiler bekletilmeden bırakıldı; yeniden deneyin.',
    };
    $('input-help').textContent = help[remoteControlState] || help.ready;
    if (fullscreenChanging) {
      $('session-state').textContent = 'Tam ekran değişiyor · Kontrol beklemede';
      return;
    }
    if (refreshingVideo) {
      $('session-state').textContent = 'Görüntü hazırlanıyor · Kontrol beklemede';
      return;
    }
    if ($('input-mode').value === 'point') {
      $('session-state').textContent = 'İşaretleme · Tıklama ve klavye gönderilmez';
      return;
    }
    if (remoteControlState === 'windows') {
      $('session-state').textContent = 'Windows girdiyi reddetti · Yeniden tıklayın';
      return;
    }
    if (remotePaused) {
      $('session-state').textContent =
        {
          local: 'Ekran sahibinde kontrol · İşaretleme açık',
          manual: 'Ekran sahibi kontrolü duraklattı',
          permission: 'İzleme · Kontrol izni kapalı',
          video: 'Yeni görüntü bekleniyor · Kontrol beklemede',
        }[remoteControlState] || 'Kontrol bağlantısı bekleniyor';
      return;
    }
    const active =
      gate.approved &&
      remoteInput &&
      !refreshingVideo &&
      $('video-wait').hidden &&
      $('input-mode').value === 'control';
    $('session-state').textContent = !remoteInput
      ? 'İzleme · Karşı taraf kontrol izni vermedi'
      : !active
        ? 'Yalnızca izleme · Kontrol modu kapalı'
        : document.activeElement === $('viewport')
          ? 'Fare ve klavye kontrolü açık'
          : 'Kontrol hazır · Uzak ekrana tıklayın';
  }
  function coords(e, clamp = false) {
    const video = $('remote-video');
    return coordinates(
      $('video-stage').getBoundingClientRect(),
      video.videoWidth,
      video.videoHeight,
      $('scale').value,
      e.clientX,
      e.clientY,
      clamp,
      window.devicePixelRatio,
    );
  }
  function positionCursor() {
    if (refreshingVideo) return;
    const video = $('remote-video'),
      stage = $('video-stage');
    const g = geometry(
      { left: 0, top: 0, width: stage.clientWidth, height: stage.clientHeight },
      video.videoWidth,
      video.videoHeight,
      $('scale').value,
      window.devicePixelRatio,
    );
    const ownVisible = !!(remotePointerEnabled && ownCursor?.visible && g && !refreshingVideo);
    $('self-cursor').hidden = !ownVisible;
    $('viewport').classList.toggle('viewport-pointer-active', ownVisible);
    if (ownVisible) {
      $('self-cursor').style.left = g.left + ownCursor.x * g.width + 'px';
      $('self-cursor').style.top = g.top + ownCursor.y * g.height + 'px';
      $('self-cursor').classList.toggle('label-left', ownCursor.x > 0.75);
      $('self-cursor').classList.toggle('label-above', ownCursor.y > 0.8);
    }
    if (!remotePointerEnabled || !lastCursor?.visible || !g) {
      $('remote-cursor').hidden = true;
      return;
    }
    $('remote-cursor').style.left = g.left + lastCursor.x * g.width + 'px';
    $('remote-cursor').style.top = g.top + lastCursor.y * g.height + 'px';
    $('remote-cursor').classList.toggle('label-left', lastCursor.x > 0.75);
    $('remote-cursor').classList.toggle('label-above', lastCursor.y > 0.8);
    $('remote-cursor').hidden = false;
  }
  function flushMouse() {
    clearTimeout(mouseTimer);
    mouseTimer = null;
    if (!pendingMouse || !canControl()) {
      pendingMouse = null;
      return;
    }
    if (
      (!liveLane?.channel || liveLane.channel.readyState !== 'open') &&
      (gate.connection?.dataChannel?.bufferedAmount || 0) > 16384
    ) {
      mouseTimer = setTimeout(flushMouse, 16);
      return;
    }
    const p = pendingMouse;
    pendingMouse = null;
    lastMouse = performance.now();
    send({ type: 'mouse-move', ...p });
  }
  function releaseInput(clearPointer = true) {
    if (clearPointer) {
      ownCursor = null;
      $('self-cursor').hidden = true;
      $('viewport').classList.remove('viewport-pointer-active');
      pendingPointer = null;
    }
    if (clearPointer && gate.approved && gate.role === 'controller' && videoKey)
      send({ type: 'pointer', x: 0, y: 0, visible: false, videoKey });
    clearTimeout(mouseTimer);
    mouseTimer = null;
    pendingMouse = null;
    unicodeKeys.clear();
    if (gate.approved && gate.role === 'controller') send({ type: 'release-input' });
    pressedButtons.clear();
  }
  function setupInput() {
    const viewport = $('viewport');
    viewport.addEventListener('pointermove', (e) => {
      if (!gate.approved || gate.role !== 'controller' || refreshingVideo) return;
      const p = coords(e, pressedButtons.size > 0);
      ownCursor = { ...(p || { x: 0, y: 0 }), visible: !!p };
      positionCursor();
      pendingPointer = { ...(p || { x: 0, y: 0 }), visible: !!p, changed: true };
      if (!canControl()) return;
      if (document.activeElement !== viewport) return;
      if (!p) return;
      lastCoords = p;
      pendingMouse = p;
      if (!mouseTimer)
        mouseTimer = setTimeout(flushMouse, Math.max(0, 8 - (performance.now() - lastMouse)));
    });
    viewport.addEventListener('pointerdown', (e) => {
      viewport.focus();
      if (
        gate.approved &&
        gate.role === 'controller' &&
        !refreshingVideo &&
        $('input-mode').value === 'point'
      ) {
        const p = coords(e);
        if (p) {
          e.preventDefault();
          send({ type: 'pointer', ...p, visible: true, pulse: true, videoKey });
          $('self-cursor').classList.add('pulse');
          setTimeout(() => $('self-cursor').classList.remove('pulse'), 900);
        }
        return;
      }
      if (!canControl() || e.button > 2) return;
      const p = coords(e);
      if (!p) return;
      e.preventDefault();
      lastCoords = p;
      pendingMouse = null;
      viewport.setPointerCapture(e.pointerId);
      const button = ['left', 'middle', 'right'][e.button];
      pressedButtons.add(button);
      send({ type: 'mouse-button', button, pressed: true, ...p });
    });
    viewport.addEventListener('pointerup', (e) => {
      const button = ['left', 'middle', 'right'][e.button];
      if (!pressedButtons.has(button)) return;
      pressedButtons.delete(button);
      flushMouse();
      send({ type: 'mouse-button', button, pressed: false, ...(coords(e, true) || lastCoords) });
      if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    });
    viewport.addEventListener('lostpointercapture', () => {
      if (pressedButtons.size) releaseInput();
    });
    viewport.addEventListener('pointercancel', releaseInput);
    viewport.addEventListener('pointerleave', () => {
      ownCursor = null;
      positionCursor();
      pendingPointer = { x: 0, y: 0, visible: false, changed: true };
    });
    viewport.addEventListener('focus', updateControlStatus);
    viewport.addEventListener('contextmenu', (e) => e.preventDefault());
    viewport.addEventListener(
      'wheel',
      (e) => {
        if (!canControl() || document.activeElement !== viewport) return;
        e.preventDefault();
        const factor = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1;
        send({
          type: 'mouse-wheel',
          dx: Math.max(-2000, Math.min(2000, e.deltaX * factor)),
          dy: Math.max(-2000, Math.min(2000, e.deltaY * factor)),
        });
      },
      { passive: false },
    );
    for (const event of ['keydown', 'keyup'])
      viewport.addEventListener(event, (e) => {
        if (
          !canControl() ||
          e.key === 'F11' ||
          (e.ctrlKey && e.altKey && e.shiftKey && e.code === 'Space')
        )
          return;
        e.preventDefault();
        if (e.isComposing || e.key === 'Dead') return;
        const printable =
          [...e.key].length === 1 &&
          ((!e.ctrlKey && !e.metaKey && !e.altKey) || e.getModifierState('AltGraph'));
        if (event === 'keyup' && unicodeKeys.delete(e.code)) return;
        if (event === 'keydown' && printable) {
          unicodeKeys.add(e.code);
          send({ type: 'text', text: e.key });
          return;
        }
        send({ type: 'key', code: e.code, pressed: event === 'keydown' });
      });
    viewport.addEventListener('compositionend', (e) => {
      if (canControl() && e.data) for (const char of e.data) send({ type: 'text', text: char });
    });
    viewport.addEventListener('blur', () => {
      releaseInput();
      updateControlStatus();
    });
    window.addEventListener('blur', () => {
      releaseInput();
      updateControlStatus();
    });
    window.addEventListener('focus', updateControlStatus);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseInput();
    });
    new ResizeObserver(refreshVideoLayout).observe(viewport);
    window.addEventListener('resize', refreshVideoLayout);
  }
  function bytes(n) {
    return n < 1024
      ? n + ' B'
      : n < 1048576
        ? (n / 1024).toFixed(1) + ' KB'
        : (n / 1048576).toFixed(1) + ' MB';
  }
  function transferUI(title, filename, status, percent = 0) {
    $('transfer-panel').hidden = false;
    $('transfer-title').textContent = title;
    $('transfer-name').textContent = String(filename).replace(
      /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,
      '_',
    );
    $('transfer-status').textContent = status;
    $('transfer-progress').value = percent;
  }
  function transferStatus(task, count) {
    const now = performance.now();
    task.startedAt ??= now;
    const seconds = (now - task.startedAt) / 1000;
    const rate = seconds >= 1 ? count / seconds : 0;
    const remaining = rate > 0 ? Math.ceil(Math.max(0, task.size - count) / rate) : 0;
    return (
      bytes(count) +
      ' / ' +
      bytes(task.size) +
      (rate ? ' · ' + bytes(rate) + '/sn' : '') +
      (remaining > 0
        ? ' · Yaklaşık ' + (remaining < 60 ? remaining + ' sn' : Math.ceil(remaining / 60) + ' dk')
        : '')
    );
  }
  // Incoming binary "RKSF" frames from the dedicated file data channel. Each
  // frame is decoded here for shape and validated again before writing in main.
  // Writes serialize in arrival order; the ACK is sent only after bytes land.
  function enqueueFileFrame(conn, frame) {
    if (!gate.allows(conn) || !token) return;
    if (!transfer || transfer.direction !== 'in' || !transfer.accepted) return;
    if (queuedFileFrames >= 64) {
      cancelTransfer(true);
      toast('Dosya aktarımı güvenli sınırı aştı. Aktarımı yeniden başlatın.', true);
      return;
    }
    const task = transfer,
      ownerToken = token;
    queuedFileFrames++;
    fileFrameQueue = fileFrameQueue
      .then(async () => {
        if (transfer !== task || gate.connection !== conn || token !== ownerToken) return;
        const decoded = window.RKScreenTransfer.FileFrames.decode(frame);
        const count = await api.writeChunk(ownerToken, task.id, decoded.index, frame);
        if (transfer !== task) return;
        clearTimeout(fileTimer);
        fileTimer = setTimeout(() => cancelTransfer(true), 30000);
        transferUI(
          'Dosya alınıyor',
          task.name,
          transferStatus(task, count),
          task.size ? (count / task.size) * 100 : 100,
        );
        send({ type: 'file-reply', id: task.id, status: 'chunk', index: decoded.index });
      })
      .catch((err) => {
        if (transfer === task) {
          cancelTransfer(true).catch(() => {});
          toast(errorText(err), true);
        }
      })
      .finally(() => {
        queuedFileFrames--;
      });
  }
  function receiveFileReply(m) {
    if (!transfer || m.id !== transfer.id) return;
    if (m.status === 'chunk' && transfer.chunks) {
      const elapsed = transfer.chunks.acknowledge(m.id, m.index);
      if (elapsed !== undefined) filePacer.acknowledge(elapsed);
      if (elapsed !== undefined && performance.now() - (transfer.lastDiagnostic || 0) >= 1000) {
        transfer.lastDiagnostic = performance.now();
        diagnostics.record('file', {
          direction: 'out',
          ackMs: elapsed,
          chunkBytes: window.RKScreenTransfer.CHUNK_SIZE,
          windowChunks: transfer.chunks.pending.size,
          fileBudget: filePacer.budget(),
          buffered: transfer.channel?.bufferedAmount || 0,
        });
      }
      return;
    }
    if (['error', 'reject', 'cancel'].includes(m.status)) {
      if (fileWaiter) {
        const w = fileWaiter;
        fileWaiter = null;
        clearTimeout(w.timer);
        w.reject(
          new Error(
            m.status === 'reject' ? 'Dosya isteği reddedildi.' : 'Dosya aktarımı durduruldu.',
          ),
        );
      } else cancelTransfer(false);
      return;
    }
    if (
      fileWaiter &&
      fileWaiter.status === m.status &&
      (m.status !== 'chunk' || m.index === fileWaiter.index)
    ) {
      const w = fileWaiter;
      fileWaiter = null;
      clearTimeout(w.timer);
      w.resolve(m);
    }
  }
  function sendAndWait(data, status, index) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          fileWaiter = null;
          reject(new Error('Dosya aktarımı zaman aşımına uğradı.'));
        },
        status === 'accept' ? 60000 : 20000,
      );
      fileWaiter = { resolve, reject, status, index, timer };
      if (!send(data)) {
        clearTimeout(timer);
        fileWaiter = null;
        reject(new Error('Bağlantı kesildi.'));
      }
    });
  }
  async function cancelTransfer(notify = true) {
    const previous = transfer;
    transfer = null;
    previous?.abort?.abort();
    outgoingFiles = [];
    updateFileQueue();
    previous?.chunks?.cancel();
    clearTimeout(fileTimer);
    if (fileWaiter) {
      const w = fileWaiter;
      fileWaiter = null;
      clearTimeout(w.timer);
      w.reject(new Error('Aktarım iptal edildi.'));
    }
    if (previous && notify) send({ type: 'file-reply', id: previous.id, status: 'cancel' });
    $('file-approval').hidden = true;
    $('transfer-panel').hidden = true;
    if (token) await api.cancelFile(token).catch(() => {});
  }
  async function sendFile(droppedFile) {
    if (!token || !gate.approved || selectingFile) return;
    if (transfer && !api.pickFiles) {
      toast('Önce devam eden aktarımı bitirin.');
      return;
    }
    const owner = gate.connection,
      currentToken = token;
    selectingFile = true;
    let selected;
    try {
      if (api.pickFiles)
        selected = await api.pickFiles(
          currentToken,
          droppedFile ? (Array.isArray(droppedFile) ? droppedFile : [droppedFile]) : null,
        );
      else {
        const meta = droppedFile
          ? await api.droppedFile(currentToken, droppedFile)
          : await api.selectFile(currentToken);
        selected = meta ? [meta] : null;
      }
    } finally {
      selectingFile = false;
    }
    if (!selected?.length || gate.connection !== owner) return;
    outgoingFiles.push(...selected);
    updateFileQueue();
    await pumpFiles();
  }
  function updateFileQueue() {
    $('transfer-queue').textContent = outgoingFiles.length
      ? `Kuyrukta ${outgoingFiles.length} dosya · Her dosya için alıcı onayı gerekir.`
      : '';
  }
  async function pumpFiles() {
    if (drainingFiles || transfer || !gate.approved || !token) return;
    drainingFiles = true;
    const owner = gate.connection,
      currentToken = token;
    try {
      while (outgoingFiles.length && gate.connection === owner && !transfer) {
        const meta = outgoingFiles.shift();
        updateFileQueue();
        if (api.openFile) await api.openFile(currentToken, meta.id);
        if (gate.connection !== owner) return;
        await transmitFile(meta, owner, currentToken);
      }
    } catch (err) {
      if (gate.connection === owner) {
        await cancelTransfer();
        toast(errorText(err), true);
      }
    } finally {
      drainingFiles = false;
      if (outgoingFiles.length && !transfer && gate.approved)
        queueMicrotask(() => pumpFiles().catch((err) => toast(errorText(err), true)));
    }
  }
  async function transmitFile(meta, owner, currentToken) {
    transfer = { ...meta, direction: 'out' };
    const task = transfer;
    task.abort = new AbortController();
    transferUI('Dosya gönderiliyor', meta.name, 'Karşı tarafın onayı bekleniyor…');
    $('file-approval').hidden = true;
    try {
      await sendAndWait({ type: 'file-offer', ...meta }, 'accept');
      const lane = fileLane;
      if (!lane) throw new Error('Dosya kanalı hazır değil.');
      const channel = await lane.ready();
      if (transfer !== task || gate.connection !== owner || fileLane !== lane) return;
      task.channel = channel;
      task.startedAt = performance.now();
      // ChunkWindow still owns the in-flight window, timeouts and ACK pacing;
      // the frame itself travels as raw binary on the file channel.
      task.chunks = new window.RKScreenTransfer.ChunkWindow(meta.id, (m) => {
        if (!lane.send(m.frame)) throw new Error('Dosya kanalı kesildi.');
        return true;
      });
      const jobs = new Set();
      let failure;
      let index = 0;
      while (transfer === task && gate.connection === owner) {
        if (failure) throw failure;
        const part = await api.readFile(currentToken, meta.id);
        if (transfer !== task) return;
        if (part.done) {
          await Promise.all(jobs);
          if (failure) throw failure;
          if (transfer !== task || gate.connection !== owner) return;
          await sendAndWait({ type: 'file-end', id: meta.id, hash: part.hash }, 'saved');
          if (transfer !== task) return;
          diagnostics.record('file', {
            direction: 'out',
            bytes: meta.size,
            durationMs: Math.max(0, performance.now() - task.startedAt),
          });
          transferUI('Dosya gönderildi', meta.name, 'Karşı bilgisayara kaydedildi.', 100);
          transfer = null;
          return;
        }
        // File and video use separate peer connections. Bound raw uploads so a
        // large transfer cannot consume all of the video uplink.
        const frame = window.RKScreenTransfer.FileFrames.encode(index, part.data);
        await window.RKScreenTransfer.paceChunk(
          frame.byteLength,
          filePacer.budget(),
          task.abort.signal,
        );
        if (transfer !== task || gate.connection !== owner) return;
        const job = task.chunks.send({ type: 'file-chunk', id: meta.id, index, frame }).then(
          () => {
            if (transfer !== task) return;
            task.confirmedBytes = Math.max(task.confirmedBytes || 0, part.bytes);
            transferUI(
              'Dosya gönderiliyor',
              meta.name,
              transferStatus(task, task.confirmedBytes),
              meta.size ? (task.confirmedBytes / meta.size) * 100 : 100,
            );
          },
          (err) => {
            failure ??= err;
          },
        );
        jobs.add(job);
        job.then(() => jobs.delete(job));
        index++;
        if (jobs.size >= window.RKScreenTransfer.WINDOW_SIZE) await Promise.race(jobs);
      }
    } catch (err) {
      if (transfer === task) {
        await cancelTransfer();
        toast(errorText(err), true);
      }
    }
  }
  async function receiveFileMessage(conn, m) {
    if (!gate.allows(conn) || !token) return;
    if (m.type === 'file-offer') {
      if (transfer || selectingFile) {
        send({ type: 'file-reply', id: m.id, status: 'reject' });
        return;
      }
      transfer = { ...m, direction: 'in', accepted: false, processing: false };
      transferUI(
        'Dosya alma isteği',
        m.name,
        bytes(m.size) + ' · Onay verirseniz İndirilenler’e kaydedilir.',
      );
      $('file-approval').hidden = false;
      fileTimer = setTimeout(() => cancelTransfer(true), 60000);
      return;
    }
    if (
      m.type !== 'file-end' ||
      !transfer ||
      transfer.direction !== 'in' ||
      !transfer.accepted ||
      transfer.id !== m.id
    )
      return;
    const task = transfer;
    const ownerToken = token;
    clearTimeout(fileTimer);
    // Every chunk was acknowledged after its write, and frames arrive on an
    // ordered channel; await queued writes, then verify the hash in main.
    await fileFrameQueue;
    if (transfer !== task || gate.connection !== conn || token !== ownerToken) return;
    const result = await api.finishFile(ownerToken, m.id, m.hash);
    if (transfer !== task || token !== ownerToken) return;
    send({ type: 'file-reply', id: m.id, status: 'saved' });
    diagnostics.record('file', {
      direction: 'in',
      bytes: task.size,
      durationMs: Math.max(0, performance.now() - (task.startedAt || performance.now())),
    });
    transferUI('Dosya kaydedildi', result.name, 'İndirilenler klasöründe hazır.', 100);
    transfer = null;
    pumpFiles().catch((err) => toast(errorText(err), true));
  }
  async function acceptFile() {
    const task = transfer;
    if (!task || task.direction !== 'in' || task.accepted || task.processing) return;
    const owner = gate.connection,
      ownerToken = token;
    task.processing = true;
    try {
      await api.beginFile(ownerToken, task);
      if (transfer !== task || gate.connection !== owner || token !== ownerToken) return;
      task.accepted = true;
      task.startedAt = performance.now();
      $('file-approval').hidden = true;
      clearTimeout(fileTimer);
      send({ type: 'file-reply', id: task.id, status: 'accept' });
      fileTimer = setTimeout(() => cancelTransfer(true), 30000);
      transferUI('Dosya alınıyor', task.name, 'Aktarım başlıyor…');
    } catch (err) {
      if (transfer !== task || gate.connection !== owner || token !== ownerToken) return;
      await cancelTransfer();
      toast(errorText(err), true);
    }
  }
  async function init() {
    if (api) {
      const info = await api.info();
      name = window.RKScreenPointer.cleanName(info.name);
      $('compatibility-mode').checked = info.compatibility === true;
      runtimeCompatibility = info.compatibility === true;
      $('machine-name').textContent = name;
      const beta = /-beta\.(\d+)$/.exec(info.version);
      $('app-version').textContent =
        (beta ? 'Beta ' + beta[1] : 'Sürüm ' + info.version) +
        (info.build ? ' · ' + info.build : '');
      $('about-version').textContent = $('app-version').textContent;
    }
    deviceId = read('menzil_device_id_v3', '');
    if (!/^\d{9}$/.test(deviceId)) {
      deviceId = newDeviceId();
      write('menzil_device_id_v3', deviceId);
    }
    $('device-id').textContent = api ? formatted(deviceId) : '000 000 000';
    $('default-quality').value = prefs.quality;
    $('default-clipboard').checked = prefs.clipboard;
    $('allow-requests').checked = prefs.requests;
    renderRecents();
    setupInput();
    initPeer();
  }
  on('allow-requests', 'change', () => {
    prefs.requests = $('allow-requests').checked;
    write('menzil_preferences_v3', prefs);
    if (online) network('online', 'Bağlantıya hazır');
  });
  on('nav-home', 'click', () => showPage(false));
  on('host-pause', 'click', async () => {
    if (!token || gate.role !== 'host') return;
    const paused = $('host-pause').getAttribute('aria-pressed') !== 'true';
    await api.pauseControl(token, paused);
    $('host-pause').setAttribute('aria-pressed', String(paused));
    $('host-pause').textContent = paused ? 'Kontrolü sürdür' : 'Kontrolü duraklat';
    toast(
      paused
        ? 'Uzak fare ve klavye duraklatıldı. İşaretçi açık kalır.'
        : 'Uzak kontrol yeniden kullanılabilir.',
    );
  });
  on('check-update', 'click', async () => {
    if (!api?.checkUpdate) {
      $('update-result').textContent = 'Güncelleme kontrolü uygulamada kullanılabilir.';
      return;
    }
    $('check-update').disabled = true;
    $('download-update').hidden = true;
    $('update-result').textContent = 'GitHub’daki güncel yapı kontrol ediliyor…';
    try {
      const result = await api.checkUpdate();
      $('update-result').textContent =
        (result.available ? 'Yeni yapı var: ' : 'Yeni yapı bulunamadı. Yayındaki yapı: ') +
        result.build +
        (result.signed ? '' : ' · Setup imzasız; Windows engeli devam edebilir.');
      $('download-update').hidden = !result.available;
    } catch (err) {
      $('update-result').textContent = 'Kontrol tamamlanamadı: ' + errorText(err);
    } finally {
      $('check-update').disabled = false;
    }
  });
  on('download-update', 'click', () => api.openUpdate());
  on('device-cancel', 'click', () => $('device-dialog').close());
  $('device-form').addEventListener('submit', (e) => {
    e.preventDefault();
    write(
      'menzil_recents',
      window.RKScreenDevices.normalize(
        recentItems().map((v) =>
          v.id === editingDevice ? { ...v, alias: $('device-alias').value } : v,
        ),
      ),
    );
    $('device-dialog').close();
    renderRecents();
  });
  on('compatibility-mode', 'change', async () => {
    await api.compatibility($('compatibility-mode').checked);
    toast('Ayar kaydedildi. RK Screen’i kapatıp açınca uygulanır.');
  });
  on('nav-settings', 'click', () => showPage(true));
  document.querySelector('.brand').addEventListener('click', (e) => {
    e.preventDefault();
    showPage(false);
  });
  for (const id of ['about-button', 'help-button'])
    on(id, 'click', () => $('info-dialog').showModal());
  on('close-info', 'click', () => $('info-dialog').close());
  for (const id of ['report-settings', 'report-session'])
    on(id, 'click', async () => {
      if (await api?.saveDiagnostics(diagnostics.snapshot(), currentSummary()))
        toast('Bağlantı raporu kaydedildi.');
    });
  on('network-check', 'click', async () => {
    if (!api || gate.connection) {
      toast('Ağ testi için açık oturumu bitirin.');
      return;
    }
    const button = $('network-check');
    button.disabled = true;
    $('network-check-result').textContent = 'Ağ bağlantısı kontrol ediliyor…';
    try {
      const config = await api.connectionConfig();
      const result = await window.RKScreenNetworkCheck.checkNetwork(config);
      const hasRelay = config.iceServers.some((s) =>
        [].concat(s.urls).some((u) => /^turns?:/.test(u)),
      );
      const parts = [
        result.completed
          ? 'Aday toplama tamamlandı: ' +
            result.local +
            ' yerel, ' +
            result.public +
            ' internet (STUN), ' +
            result.relay +
            ' aktarma (TURN) adayı.'
          : 'Aday toplama süresi doldu: ' +
            result.local +
            ' yerel, ' +
            result.public +
            ' internet (STUN), ' +
            result.relay +
            ' aktarma (TURN) adayı.',
        result.public
          ? 'Doğrudan internet adayı bu ağda bulundu.'
          : 'Doğrudan internet adayı bu testte bulunamadı.',
        result.relay
          ? 'Ayarlanan aktarma sunucusu yanıt verdi.'
          : hasRelay
            ? 'Ayarlanan aktarma (TURN) sunucusundan aday alınamadı.'
            : 'Aktarma (TURN) sunucusu ayarlı değil; yalnızca doğrudan bağlantı denenir.',
      ];
      if (result.errors.length) parts.push('Aday hata kodları: ' + result.errors.join(', ') + '.');
      parts.push(
        'Bu test yalnızca bu bilgisayarın bağlantı adaylarını gösterir; karşı bilgisayarla bağlantıyı veya hızı garanti etmez.',
      );
      $('network-check-result').textContent = parts.join(' ');
      diagnostics.record('connection', {
        state: result.public || result.relay ? 'online' : 'offline',
        local: result.local,
        public: result.public,
        relay: result.relay,
      });
    } catch (err) {
      $('network-check-result').textContent = 'Test tamamlanamadı: ' + errorText(err);
    } finally {
      button.disabled = false;
    }
  });
  function showRelayStatus(settings) {
    if (!settings.url) {
      $('relay-status').textContent =
        'Aktarma sunucusu: ayarlı değil. Yalnızca doğrudan (STUN) bağlantı denenir; doğrudan bağlantı kurulamayan ağlarda kendi TURN sunucunuz gerekir.';
      return;
    }
    const count = settings.url.split(/[,\n]+/).filter((v) => v.trim()).length;
    $('relay-status').textContent =
      'Aktarma sunucusu: ayarlı (' +
      count +
      ' adres)' +
      (settings.hasPassword ? ' · parola Windows ile şifreli saklanıyor.' : '.');
  }
  if (api?.connectionSettings)
    api
      .connectionSettings()
      .then((settings) => {
        $('relay-url').value = settings.url;
        $('relay-user').value = settings.username;
        $('relay-password').placeholder = settings.hasPassword
          ? 'Kaydedilmiş · Değiştirmek için yazın'
          : '';
        showRelayStatus(settings);
      })
      .catch(() => {});
  on('relay-save', 'click', async () => {
    if (!api) return;
    const button = $('relay-save');
    button.disabled = true;
    try {
      await api.saveConnectionSettings({
        url: $('relay-url').value,
        username: $('relay-user').value,
        password: $('relay-password').value,
      });
      const settings = await api.connectionSettings();
      $('relay-url').value = settings.url;
      $('relay-user').value = settings.username;
      $('relay-password').value = '';
      $('relay-password').placeholder = settings.hasPassword
        ? 'Kaydedilmiş · Değiştirmek için yazın'
        : '';
      showRelayStatus(settings);
      toast('Bağlantı sunucusu ayarı kaydedildi.');
      await initPeer();
    } catch (err) {
      toast(errorText(err), true);
    } finally {
      button.disabled = false;
    }
  });
  on('retry', 'click', () => {
    if (!gate.connection) initPeer();
    else toast('Yeniden denemek için mevcut oturumu bitirin.');
  });
  on('remote-id', 'input', (e) => {
    e.target.value = e.target.value
      .replace(/\D/g, '')
      .slice(0, 9)
      .replace(/(\d{3})(?=\d)/g, '$1 ');
  });
  $('connect-form').addEventListener('submit', (e) => {
    e.preventDefault();
    connect($('remote-id').value.replace(/\D/g, '')).catch((err) => toast(errorText(err), true));
  });
  on('cancel-connect', 'click', () => cleanup());
  on('copy-id', 'click', async () => {
    await api.copyId(formatted(deviceId));
    toast('Cihaz kimliği kopyalandı.');
  });
  on('source-select', 'change', updateSource);
  on('accept', 'click', accept);
  on('reject', 'click', () => {
    send({ type: 'denied', reason: 'rejected' });
    cleanup();
  });
  $('incoming-dialog').addEventListener('cancel', (e) => {
    e.preventDefault();
    send({ type: 'denied', reason: 'rejected' });
    cleanup();
  });
  $('incoming-form').addEventListener('submit', (e) => e.preventDefault());
  on('host-stop', 'click', () => cleanup());
  on('host-pointer', 'change', () => {
    if (token) return api.pointerEnabled(token, $('host-pointer').checked);
  });
  on('host-screen', 'click', chooseScreen);
  on('switch-source', 'change', updateSwitchPreview);
  on('switch-confirm', 'click', switchScreen);
  on('switch-cancel', 'click', () => {
    switchRevision++;
    $('screen-dialog').close();
  });
  $('screen-dialog').addEventListener('cancel', (e) => {
    if ($('switch-cancel').disabled) e.preventDefault();
    else switchRevision++;
  });
  on('disconnect', 'click', () => cleanup());
  for (const id of ['host-input', 'host-clipboard'])
    on(id, 'change', async () => {
      if (!token) return;
      const permissions = {
        input: $('host-input').checked,
        clipboard: $('host-clipboard').checked,
      };
      await api.permissions(token, permissions);
      send({ type: 'permissions', ...permissions });
      clipboardBaseline = null;
    });
  on('session-clipboard', 'change', async () => {
    if (!token) return;
    await api.clipboardPermission(token, $('session-clipboard').checked && remoteClipboard);
    send({ type: 'permissions', input: false, clipboard: $('session-clipboard').checked });
    clipboardBaseline = null;
  });
  on('quality', 'change', () => {
    quality = $('quality').value;
    send({ type: 'quality', value: quality });
  });
  on('scale', 'change', () => {
    $('viewport').className = 'viewport scale-' + $('scale').value;
    positionCursor();
  });
  on('input-mode', 'change', () => {
    releaseInput();
    updateControlStatus();
    if (canControl()) $('viewport').focus();
  });
  on('audio-toggle', 'click', () => {
    const video = $('remote-video');
    video.muted = !video.muted;
    $('audio-toggle').textContent = video.muted ? 'Sesi aç' : 'Sesi kapat';
    $('audio-toggle').setAttribute('aria-pressed', String(!video.muted));
  });
  on('refresh-video', 'click', () => {
    if (!gate.approved || gate.role !== 'controller' || refreshingVideo) return;
    prepareControllerVideo();
    send({ type: 'refresh-video', videoKey });
  });
  function updateFullscreen(state) {
    if (!state || typeof state.active !== 'boolean' || typeof state.changing !== 'boolean') return;
    const settled = fullscreenChanging && !state.changing;
    fullscreenActive = state.active;
    fullscreenChanging = state.changing;
    const button = $('fullscreen');
    button.disabled = fullscreenChanging;
    button.setAttribute('aria-pressed', String(fullscreenActive));
    button.setAttribute('aria-label', fullscreenActive ? 'Tam ekrandan çık' : 'Tam ekran');
    button.title = (fullscreenActive ? 'Tam ekrandan çık' : 'Tam ekran') + ' · F11';
    if (fullscreenChanging) releaseInput();
    requestAnimationFrame(() => {
      refreshVideoLayout();
      if (
        settled &&
        focusAfterFullscreen &&
        document.hasFocus() &&
        !document.querySelector('dialog[open]') &&
        $('chat-panel').hidden &&
        gate.role === 'controller' &&
        gate.approved
      )
        $('viewport').focus();
      if (settled) focusAfterFullscreen = false;
      updateControlStatus();
    });
  }
  api?.onFullscreen?.(updateFullscreen);
  api?.onReleaseControl?.((options) => {
    releaseInput();
    focusAfterFullscreen = !options?.escape && document.activeElement === $('viewport');
    if (options?.escape) $('input-mode').value = 'view';
    updateControlStatus();
  });
  api
    ?.fullscreenState?.()
    .then(updateFullscreen)
    .catch(() => {});
  on('fullscreen', 'click', async () => {
    if (fullscreenChanging) return;
    releaseInput();
    focusAfterFullscreen = true;
    updateFullscreen(await api.fullscreen(!fullscreenActive));
  });
  function refreshVideoLayout() {
    const video = $('remote-video'),
      ratio = window.devicePixelRatio || 1;
    if (!video.videoWidth) return;
    $('video-stage').style.setProperty('--video-width', video.videoWidth / ratio + 'px');
    $('video-stage').style.setProperty('--video-height', video.videoHeight / ratio + 'px');
    $('stat-resolution').textContent = video.videoWidth + ' × ' + video.videoHeight;
    updateQualityStatus();
    positionCursor();
  }
  function updateQualityStatus() {
    if (!videoInfo || refreshingVideo) return;
    const m = videoInfo;
    const size = (w, h) => (w && h ? w + '×' + h : '—');
    const reason = {
      cpu: ' · İşlemci sınırı',
      bandwidth: ' · Ağ sınırı',
      other: ' · Kaynak sınırı',
      none: '',
      unknown: '',
    }[m.limitation];
    $('quality-status').textContent =
      'Kaynak ' +
      size(m.sourceWidth, m.sourceHeight) +
      ' · İletilen ' +
      size(m.sentWidth, m.sentHeight) +
      reason +
      (m.targetFps
        ? ' · Hedef ' +
          m.targetFps +
          ' FPS / ' +
          (m.maxBitrate / 1000000).toFixed(1) +
          ' Mbps tavan'
        : '');
  }
  $('remote-video').addEventListener('loadedmetadata', refreshVideoLayout);
  $('remote-video').addEventListener('resize', refreshVideoLayout);
  for (const id of ['host-chat', 'open-chat']) on(id, 'click', openChat);
  on('close-chat', 'click', () => ($('chat-panel').hidden = true));
  on('chat-search', 'input', filterChat);
  on('chat-export', 'click', async () => {
    if (!api?.exportChat || !gate.approved) return;
    const messages = [...$('chat-messages').querySelectorAll('.chat-bubble')].map((v) => ({
      text: v.dataset.text,
      mine: v.dataset.mine === 'true',
      time: Number(v.dataset.time),
    }));
    if (!messages.length) return toast('Kaydedilecek mesaj yok.');
    if (await api.exportChat(messages)) toast('Sohbet seçtiğiniz dosyaya kaydedildi.');
  });
  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitChat();
  });
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submitChat();
    }
  });
  $('chat-input').addEventListener('input', () => {
    $('chat-count').textContent = $('chat-input').value.length + ' / 4000';
  });
  $('chat-new').addEventListener('click', () => {
    $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
    $('chat-new').hidden = true;
  });
  $('chat-messages').addEventListener('scroll', () => {
    const r = $('chat-messages');
    if (r.scrollHeight - r.scrollTop - r.clientHeight < 48) $('chat-new').hidden = true;
  });
  for (const id of ['send-file', 'host-file']) on(id, 'click', () => sendFile());
  $('viewport').addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  $('viewport').addEventListener('drop', (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length)
      sendFile(api.pickFiles ? files : files[0]).catch((err) => toast(errorText(err), true));
  });
  on('accept-file', 'click', acceptFile);
  on('reject-file', 'click', () => cancelTransfer(true));
  on('cancel-file', 'click', () => cancelTransfer(true));
  on('default-quality', 'change', () => {
    prefs.quality = $('default-quality').value;
    write('menzil_preferences_v3', prefs);
    toast('Görüntü tercihi kaydedildi.');
  });
  on('default-clipboard', 'change', () => {
    prefs.clipboard = $('default-clipboard').checked;
    write('menzil_preferences_v3', prefs);
    toast('Pano tercihi kaydedildi.');
  });
  on('clear-recents', 'click', () => {
    write(
      'menzil_recents',
      recentItems().filter((v) => v.favorite),
    );
    renderRecents();
    toast('Bağlantı geçmişi temizlendi.');
  });
  on('clear-devices', 'click', () => {
    write('menzil_recents', []);
    renderRecents();
    toast('Favoriler ve kayıtlı cihazlar temizlendi.');
  });
  window.addEventListener('offline', () => {
    message(window.RKScreenErrors.explain('offline'), true);
    if (gate.approved) releaseInput();
    else if (gate.connection) cleanup(window.RKScreenErrors.explain('offline'));
  });
  window.addEventListener('online', () => {
    if (!gate.connection) initPeer();
  });
  window.addEventListener('beforeunload', () => {
    cleanup();
    peer?.destroy();
  });
  init().catch((err) => {
    network('offline', 'Uygulama hazırlanamadı');
    toast(errorText(err), true);
  });
})();
