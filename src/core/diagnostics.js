(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.RKScreenDiagnostics = value;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const choices = {
    event: [
      'connection',
      'video',
      'receive',
      'receiver',
      'recovery',
      'quality',
      'relay-error',
      'file',
      'control',
      'input',
      'data-network',
      'session',
    ],
    control: ['none', 'manual', 'local', 'ready', 'permission', 'video', 'windows', 'busy'],
    state: ['online', 'offline', 'waiting', 'unsupported'],
    route: ['direct', 'relay', 'unknown'],
    limitation: ['none', 'bandwidth', 'cpu', 'other', 'unknown'],
    profile: ['auto', 'balanced', 'detail', 'fluid', 'speed'],
    bottleneck: ['none', 'network', 'cpu', 'receiver', 'other', 'unknown'],
    role: ['host', 'controller'],
    reason: ['applied', 'released', 'stale', 'local', 'manual', 'permission', 'video', 'windows'],
    direction: ['in', 'out'],
  };
  const numbers = [
    'time',
    'rtt',
    'fps',
    'presentedFps',
    'displayedFps',
    'receivedFps',
    'sentFps',
    'loss',
    'freezeMs',
    'freezes',
    'mbps',
    'targetFps',
    'maxBitrate',
    'available',
    'sourceWidth',
    'sourceHeight',
    'sentWidth',
    'sentHeight',
    'buffered',
    'fileBudget',
    'ackMs',
    'code',
    'encodeMs',
    'decodeMs',
    'jitterMs',
    'droppedFrames',
    'applyMs',
    'bytes',
    'chunkBytes',
    'windowChunks',
    'durationMs',
    'samples',
    'local',
    'public',
    'relay',
  ];
  const summaryNumbers = [
    'durationMs',
    'samples',
    'sentFps',
    'receivedFps',
    'displayedFps',
    'encodeMs',
    'decodeMs',
    'mbps',
    'loss',
    'rtt',
    'jitterMs',
    'freezes',
    'freezeMs',
    'droppedFrames',
  ];
  const MAX_NUMBER = 1e15;

  function sanitizeEvents(entries) {
    if (!Array.isArray(entries) || entries.length > 120) throw Error('Geçersiz bağlantı raporu.');
    return entries
      .filter((e) => e && choices.event.includes(e.event))
      .map((e) => {
        const clean = {};
        for (const [key, allowed] of Object.entries(choices))
          if (allowed.includes(e[key])) clean[key] = e[key];
        for (const key of numbers)
          if (Number.isFinite(e[key]) && e[key] >= 0 && e[key] <= MAX_NUMBER) clean[key] = e[key];
        return clean;
      });
  }

  function sanitizeSummary(summary) {
    if (!summary || typeof summary !== 'object') return null;
    const clean = {};
    for (const key of ['route', 'profile', 'bottleneck', 'role'])
      if (choices[key].includes(summary[key])) clean[key] = summary[key];
    for (const key of summaryNumbers)
      if (Number.isFinite(summary[key]) && summary[key] >= 0 && summary[key] <= MAX_NUMBER)
        clean[key] = summary[key];
    return Object.keys(clean).length ? clean : null;
  }

  // A deliberately conservative, explainable hint. It never claims to know the
  // exact cause; missing measurements stay missing instead of becoming zero.
  function diagnose(input = {}) {
    const n = (key) => (Number.isFinite(input[key]) && input[key] >= 0 ? input[key] : null);
    if (input.limitation === 'cpu') return 'cpu';
    if (input.limitation === 'bandwidth' || input.networkLimited === true) return 'network';
    const loss = n('loss'),
      rtt = n('rtt'),
      target = n('targetFps'),
      received = n('receivedFps'),
      displayed = n('displayedFps'),
      decode = n('decodeMs'),
      sent = n('sentFps'),
      encode = n('encodeMs');
    if (loss !== null && loss >= 3 && (rtt === null || rtt >= 120)) return 'network';
    if (loss !== null && loss >= 5) return 'network';
    if (displayed !== null && target && received !== null) {
      if (received >= target * 0.75 && displayed < Math.min(target * 0.7, received * 0.8))
        return 'receiver';
    }
    if (decode !== null && decode >= 25) return 'receiver';
    if (encode !== null && encode >= 25) return 'cpu';
    if (input.limitation === 'other') return 'other';
    if (sent !== null && target && sent < target * 0.7) return 'unknown';
    if (displayed !== null && target && received !== null) {
      if (displayed >= target * 0.8 && received >= target * 0.8) return 'none';
    }
    if (sent !== null && target && sent >= target * 0.8 && (loss === null || loss < 3))
      return 'none';
    if (input.limitation === 'none' && (displayed !== null || received !== null || sent !== null)) {
      if (target && received !== null && received < target * 0.7) {
        if (displayed !== null && displayed < received * 0.75) return 'receiver';
        return 'unknown';
      }
      if (target && sent !== null && sent < target * 0.8) return 'unknown';
      return 'none';
    }
    return 'unknown';
  }

  const METER_FIELDS = [
    'sentFps',
    'receivedFps',
    'displayedFps',
    'encodeMs',
    'decodeMs',
    'mbps',
    'loss',
    'rtt',
    'jitterMs',
  ];

  class SessionMeter {
    constructor() {
      this.reset();
    }
    reset() {
      this.startedAt = null;
      this.samples = 0;
      this.totals = {};
      for (const field of METER_FIELDS) this.totals[field] = { sum: 0, count: 0 };
      this.totals.freezes = 0;
      this.totals.freezeMs = 0;
      this.totals.droppedFrames = 0;
      this.last = { route: null, profile: null, bottleneck: null };
    }
    start(now = Date.now()) {
      this.reset();
      this.startedAt = now;
    }
    add(values = {}) {
      if (this.startedAt === null) return;
      this.samples++;
      for (const field of METER_FIELDS) {
        const value = values[field];
        if (Number.isFinite(value) && value >= 0 && value <= MAX_NUMBER) {
          this.totals[field].sum += value;
          this.totals[field].count++;
        }
      }
      for (const field of ['freezes', 'freezeMs', 'droppedFrames']) {
        const value = values[field];
        if (Number.isFinite(value) && value >= 0 && value <= MAX_NUMBER)
          this.totals[field] += value;
      }
      if (choices.route.includes(values.route)) this.last.route = values.route;
      if (choices.profile.includes(values.profile)) this.last.profile = values.profile;
      if (choices.bottleneck.includes(values.bottleneck)) this.last.bottleneck = values.bottleneck;
    }
    summary(now = Date.now(), extra = {}) {
      if (this.startedAt === null) return null;
      const average = (field) => {
        const { sum, count } = this.totals[field];
        return count ? sum / count : undefined;
      };
      const result = {
        durationMs: Math.max(0, now - this.startedAt),
        samples: this.samples,
        freezes: this.totals.freezes,
        freezeMs: this.totals.freezeMs,
        droppedFrames: this.totals.droppedFrames,
        route: this.last.route || 'unknown',
        profile: this.last.profile || 'balanced',
        bottleneck: this.last.bottleneck || 'unknown',
      };
      for (const field of METER_FIELDS) {
        const value = average(field);
        if (value !== undefined) result[field] = value;
      }
      for (const key of ['route', 'profile', 'bottleneck', 'role']) {
        if (choices[key].includes(extra[key])) result[key] = extra[key];
      }
      for (const field of [...METER_FIELDS, 'freezes', 'freezeMs', 'droppedFrames']) {
        const value = extra[field];
        if (Number.isFinite(value) && value >= 0 && value <= MAX_NUMBER) result[field] = value;
      }
      return sanitizeSummary(result);
    }
  }

  class Diagnostics {
    constructor() {
      this.events = [];
    }
    record(event, data = {}) {
      const clean = sanitizeEvents([{ ...data, event, time: Date.now() }])[0];
      if (clean) {
        this.events.push(clean);
        if (this.events.length > 120) this.events.shift();
      }
    }
    snapshot() {
      return sanitizeEvents(this.events);
    }
  }
  return { Diagnostics, SessionMeter, sanitizeEvents, sanitizeSummary, diagnose };
});
