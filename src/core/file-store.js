const fs = require('node:fs/promises');
const { COPYFILE_EXCL } = require('node:fs').constants;
const path = require('node:path');
const crypto = require('node:crypto');
const { FileFrames, CHUNK_SIZE } = require('./transfer');
const MAX_FILE_SIZE = 512 * 1024 * 1024;
function safeName(name) {
  let clean = path.win32
    .basename(String(name))
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '_')
    .slice(0, 180)
    .replace(/[. ]+$/g, '');
  if (!clean || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean))
    clean = 'dosya_' + (clean || 'adsiz');
  return clean;
}
class FileReceiver {
  constructor(directory) {
    this.directory = directory;
    this.active = null;
  }
  async begin({ id, name, size }) {
    if (this.active) throw new Error('Bir aktarım zaten sürüyor.');
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FILE_SIZE)
      throw new Error('Dosya boyutu sınırı 512 MB.');
    const temp = path.join(this.directory, '.rk-screen-' + crypto.randomUUID() + '.part');
    const handle = await fs.open(temp, 'wx');
    this.active = {
      id,
      name: safeName(name),
      size,
      bytes: 0,
      index: 0,
      temp,
      handle,
      hash: crypto.createHash('sha256'),
    };
  }
  // `frame` is one binary "RKSF" frame; it is decoded and validated again here
  // in the main process before any bytes reach the temporary file.
  async chunk(id, index, frame) {
    const f = this.active;
    if (!f || id !== f.id || index !== f.index) throw new Error('Geçersiz dosya parçası.');
    const decoded = FileFrames.decode(frame);
    if (decoded.index !== index || decoded.data.length > CHUNK_SIZE)
      throw new Error('Geçersiz dosya parçası.');
    const buffer = decoded.data;
    if (!buffer.length || f.bytes + buffer.length > f.size)
      throw new Error('Dosya boyutu uyuşmuyor.');
    let written = 0;
    while (written < buffer.length) {
      const result = await f.handle.write(buffer, written, buffer.length - written);
      if (!result.bytesWritten) throw new Error('Dosyaya yazılamadı.');
      written += result.bytesWritten;
    }
    f.hash.update(buffer);
    f.bytes += buffer.length;
    f.index++;
    return f.bytes;
  }
  async finish(id, expectedHash) {
    const f = this.active;
    if (!f || f.id !== id || f.bytes !== f.size) throw new Error('Dosya eksik alındı.');
    if (
      typeof expectedHash !== 'string' ||
      !/^[a-f0-9]{64}$/.test(expectedHash) ||
      f.hash.copy().digest('hex') !== expectedHash
    )
      throw new Error('Dosya bütünlüğü doğrulanamadı.');
    await f.handle.close();
    const ext = path.extname(f.name),
      stem = path.basename(f.name, ext);
    for (let i = 0; i < 10000; i++) {
      const target = path.join(this.directory, i ? `${stem} (${i})${ext}` : f.name);
      try {
        try {
          await fs.link(f.temp, target);
        } catch (err) {
          if (!['EPERM', 'ENOTSUP', 'EXDEV', 'ENOSYS'].includes(err.code)) throw err;
          // FAT/network/restricted folders may not support hard links.
          // Exclusive copy still refuses to overwrite an existing file.
          await fs.copyFile(f.temp, target, COPYFILE_EXCL);
        }
        await fs.unlink(f.temp);
        this.active = null;
        return { name: path.basename(target), path: target };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    }
    throw new Error('Uygun dosya adı bulunamadı.');
  }
  async cancel() {
    const f = this.active;
    this.active = null;
    if (f) {
      await f.handle.close().catch(() => {});
      await fs.unlink(f.temp).catch(() => {});
    }
  }
}
module.exports = { FileReceiver, safeName, MAX_FILE_SIZE };
