(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.RKScreenTransfer = value;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const WINDOW_SIZE = 8; // At most 8 x 64 KiB of raw file data in flight.
  const CHUNK_SIZE = 65536;
  const HEADER_SIZE = 12;
  const FRAME_VERSION = 1;
  const KIND_CHUNK = 1;
  const MAGIC = [0x52, 0x4b, 0x53, 0x46]; // "RKSF"
  const FILE_LANE_LABEL = 'rk-screen-file-v10';
  function asBytes(data) {
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data))
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return null;
  }
  // Binary file frame (big-endian):
  //   0..3  magic "RKSF"   4  frame version   5  frame kind (1 = file chunk)
  //   6..7  reserved (0)   8..11 chunk index 12.. payload (1..65536 bytes)
  // Raw binary avoids the 33% Base64 overhead and is validated twice: once in
  // the renderer for acknowledgement, again in the main process before writing.
  const FileFrames = {
    HEADER_SIZE,
    CHUNK_SIZE,
    encode(index, data) {
      const bytes = asBytes(data);
      if (!Number.isSafeInteger(index) || index < 0 || index > 0xffffffff)
        throw Error('Geçersiz dosya parçası sırası.');
      if (!bytes || !bytes.byteLength || bytes.byteLength > CHUNK_SIZE)
        throw Error('Geçersiz dosya parçası boyutu.');
      const frame = new Uint8Array(HEADER_SIZE + bytes.byteLength);
      frame.set(MAGIC, 0);
      frame[4] = FRAME_VERSION;
      frame[5] = KIND_CHUNK;
      const view = new DataView(frame.buffer);
      view.setUint16(6, 0, false);
      view.setUint32(8, index, false);
      frame.set(bytes, HEADER_SIZE);
      return frame.buffer;
    },
    decode(frame) {
      const bytes = asBytes(frame);
      if (!bytes || bytes.byteLength <= HEADER_SIZE || bytes.byteLength > HEADER_SIZE + CHUNK_SIZE)
        throw Error('Geçersiz dosya çerçevesi.');
      for (let i = 0; i < MAGIC.length; i++)
        if (bytes[i] !== MAGIC[i]) throw Error('Geçersiz dosya çerçevesi.');
      if (bytes[4] !== FRAME_VERSION || bytes[5] !== KIND_CHUNK)
        throw Error('Uyumsuz dosya çerçevesi sürümü.');
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (view.getUint16(6, false) !== 0) throw Error('Geçersiz dosya çerçevesi.');
      return { index: view.getUint32(8, false), data: bytes.subarray(HEADER_SIZE) };
    },
  };
  class FilePacer {
    constructor() {
      this.reset();
    }
    reset(sendingVideo = false) {
      this.sendingVideo = sendingVideo;
      this.rate = 4000000;
      this.baseline = null;
      this.adjustedAt = 0;
      this.media = null;
    }
    updateMedia(sample, now = performance.now()) {
      this.media = { ...sample, time: now };
    }
    acknowledge(elapsed, now = performance.now()) {
      if (!Number.isFinite(elapsed) || elapsed < 0) return;
      this.baseline = Math.min(this.baseline ?? elapsed, elapsed);
      if (now - this.adjustedAt < 1000) return;
      if (elapsed > Math.max(750, this.baseline * 3)) this.rate = Math.max(64000, this.rate * 0.7);
      else if (elapsed <= Math.max(200, this.baseline * 2))
        this.rate = Math.min(16000000, this.rate * 1.25);
      this.adjustedAt = now;
    }
    budget(now = performance.now()) {
      // An inbound media connection's outgoing RTP estimate says nothing about
      // this computer's file upload capacity. Only reserve for OUR video uplink.
      if (!this.sendingVideo) return this.rate;
      const m = this.media;
      if (!m || now - m.time > 6000 || !Number.isFinite(m.available) || m.available <= 0)
        return Math.min(this.rate, 2000000);
      const used = Number.isFinite(m.videoBitrate) ? m.videoBitrate : m.available * 0.75;
      const spare = Math.max(0, m.available - used) * 0.7;
      const cap =
        m.limitation === 'bandwidth' || m.loss >= 3 ? Math.min(spare, m.available * 0.1) : spare;
      return Math.max(64000, Math.min(this.rate, cap));
    }
  }
  class ChunkWindow {
    constructor(id, send, timeoutMs = 45000) {
      this.id = id;
      this.sendMessage = send;
      this.timeoutMs = timeoutMs;
      this.pending = new Map();
      this.closed = false;
    }
    send(message) {
      if (
        this.closed ||
        this.pending.size >= WINDOW_SIZE ||
        message.id !== this.id ||
        this.pending.has(message.index)
      )
        return Promise.reject(Error('Dosya aktarım kuyruğu kapalı veya dolu.'));
      return new Promise((resolve, reject) => {
        this.pending.set(message.index, { resolve, reject, sentAt: performance.now() });
        this.arm(message.index);
        try {
          if (!this.sendMessage(message)) throw Error('Bağlantı kesildi.');
        } catch (err) {
          clearTimeout(this.pending.get(message.index)?.timer);
          this.pending.delete(message.index);
          reject(err);
        }
      });
    }
    arm(index) {
      const item = this.pending.get(index);
      clearTimeout(item.timer);
      item.timer = setTimeout(
        () =>
          this.cancel(
            Error(
              'Dosya parçası zaman aşımına uğradı. Karşı bilgisayar aktarımı yanıtlamıyor. Bağlantıyı kontrol edip dosyayı yeniden gönderin.',
            ),
          ),
        this.timeoutMs,
      );
    }
    acknowledge(id, index) {
      if (id !== this.id) return;
      const item = this.pending.get(index);
      if (!item) return;
      this.pending.delete(index);
      clearTimeout(item.timer);
      item.resolve();
      // A progressing slow link must not time out later chunks merely because
      // they have been waiting behind earlier bytes on the reliable channel.
      for (const pending of this.pending.keys()) this.arm(pending);
      return performance.now() - item.sentAt;
    }
    cancel(reason = Error('Aktarım iptal edildi.')) {
      this.closed = true;
      for (const item of this.pending.values()) {
        clearTimeout(item.timer);
        item.reject(reason);
      }
      this.pending.clear();
    }
  }
  // One reliable, ordered RTCDataChannel per direction carries binary file
  // frames ("out" is created locally, "in" arrives from the remote peer).
  // Only the binary lane is accepted for file bytes; JSON file-chunk messages
  // from old builds are rejected by the protocol version gate and validMessage.
  class BinaryFileLane {
    constructor(pc, receive) {
      this.pc = pc || null;
      this.receive = typeof receive === 'function' ? receive : () => {};
      this.out = null;
      this.in = null;
      this.closed = false;
      if (!this.pc) return;
      this.previous = this.pc.ondatachannel;
      this.handler = (event) => {
        const channel = event.channel;
        if (channel?.label === FILE_LANE_LABEL) this.attach(channel);
        else this.previous?.call(this.pc, event);
      };
      this.pc.ondatachannel = this.handler;
    }
    attach(channel) {
      if (this.in && ['closing', 'closed'].includes(this.in.readyState)) this.in = null;
      if (
        this.closed ||
        this.in ||
        !channel.ordered ||
        channel.maxRetransmits !== null ||
        channel.maxPacketLifeTime !== null
      ) {
        try {
          channel.close();
        } catch {}
        return;
      }
      this.in = channel;
      try {
        channel.binaryType = 'arraybuffer';
      } catch {}
      channel.onmessage = (event) => {
        if (this.closed || this.in !== channel) return;
        const data = event.data;
        if (data instanceof ArrayBuffer) this.receive(data);
        else if (ArrayBuffer.isView(data))
          this.receive(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
      };
      channel.onclose = () => {
        if (this.in === channel) this.in = null;
      };
    }
    start() {
      if (this.closed || !this.pc) return null;
      if (this.out && this.out.readyState !== 'closing' && this.out.readyState !== 'closed')
        return this.out;
      try {
        const channel = this.pc.createDataChannel(FILE_LANE_LABEL, { ordered: true });
        channel.binaryType = 'arraybuffer';
        channel.onclose = () => {
          if (this.out === channel) this.out = null;
        };
        this.out = channel;
      } catch {
        this.out = null;
      }
      return this.out;
    }
    ready(timeoutMs = 5000) {
      const channel = this.start();
      if (!channel) return Promise.reject(Error('Dosya kanalı açılamadı.'));
      if (channel.readyState === 'open') return Promise.resolve(channel);
      return new Promise((resolve, reject) => {
        const cleanup = () => {
          clearTimeout(timer);
          channel.removeEventListener?.('open', open);
          channel.removeEventListener?.('close', closed);
        };
        const open = () => {
          cleanup();
          resolve(channel);
        };
        const closed = () => {
          cleanup();
          reject(Error('Dosya kanalı kapandı.'));
        };
        const timer = setTimeout(() => {
          cleanup();
          reject(Error('Dosya kanalı açılamadı.'));
        }, timeoutMs);
        channel.addEventListener?.('open', open);
        channel.addEventListener?.('close', closed);
        if (channel.readyState === 'open') open();
        else if (channel.readyState === 'closing' || channel.readyState === 'closed') closed();
      });
    }
    send(frame) {
      const channel = this.out;
      if (this.closed || !channel || channel.readyState !== 'open') return false;
      if (!(frame instanceof ArrayBuffer) || frame.byteLength > HEADER_SIZE + CHUNK_SIZE)
        return false;
      // The acknowledgement window already bounds in-flight bytes; this is a
      // safety net against an unbounded SCTP send buffer.
      if ((channel.bufferedAmount || 0) > 2 * 1024 * 1024) return false;
      try {
        channel.send(frame);
        return true;
      } catch {
        return false;
      }
    }
    close() {
      this.closed = true;
      if (this.pc && this.pc.ondatachannel === this.handler) this.pc.ondatachannel = this.previous;
      for (const channel of [this.out, this.in]) {
        if (!channel) continue;
        channel.onmessage = null;
        channel.onclose = null;
        try {
          channel.close();
        } catch {}
      }
      this.out = null;
      this.in = null;
      this.pc = null;
    }
  }
  function paceChunk(bytes, bitrate, signal) {
    if (signal?.aborted) return Promise.reject(Error('Aktarım iptal edildi.'));
    const delay = Math.ceil(
      (Math.max(0, Math.min(CHUNK_SIZE + HEADER_SIZE, bytes)) * 8000) /
        Math.max(64000, Math.min(16000000, bitrate || 4000000)),
    );
    return new Promise((resolve, reject) => {
      if (delay <= 0) {
        resolve();
        return;
      }
      const abort = () => {
        clearTimeout(timer);
        reject(Error('Aktarım iptal edildi.'));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, delay);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
  return {
    ChunkWindow,
    FilePacer,
    paceChunk,
    WINDOW_SIZE,
    CHUNK_SIZE,
    FileFrames,
    BinaryFileLane,
    FILE_LANE_LABEL,
  };
});
