// Main-process owner of the installed static face-theme channel; legacy tarot remains independent.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const CHANNEL = 'read-card-face-theme-asset', registrations = new WeakMap();
function validManifest(value) {
  return !!value && value.schemaVersion === 1 && value.id === 'ggbond' && typeof value.revision === 'string' &&
    value.faces && typeof value.faces === 'object' && !Array.isArray(value.faces) &&
    Object.keys(value.faces).length === 44 && Object.values(value.faces).every(variants => variants &&
      Object.keys(variants).length === 4 && ['1','2','3','4'].every(s => typeof variants[s] === 'string' && /^faces\/[A-Za-z0-9_]+\.png$/.test(variants[s]))) &&
    value.ranks && !Array.isArray(value.ranks) && Object.keys(value.ranks).length === 0 &&
    value.suits && !Array.isArray(value.suits) && Object.keys(value.suits).length === 0;
}
function createCardFaceThemeAssetReader({ root, whenIdle = () => Promise.resolve() }) {
  root = path.resolve(root);
  return async function readCardFaceThemeAsset(themeId, file) {
    if (themeId !== 'ggbond' || typeof file !== 'string' || !(file === 'manifest.json' || /^faces\/[A-Za-z0-9_]+\.png$/.test(file)))
      return { ok: false, code: 'invalid-asset' };
    await whenIdle();
    try {
      const realRoot = await fs.promises.realpath(root);
      async function read(name) {
        const real = await fs.promises.realpath(path.join(root, name)), relative = path.relative(realRoot, real);
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('invalid-path');
        const stat = await fs.promises.stat(real);
        if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw Error('invalid-size');
        return fs.promises.readFile(real);
      }
      const manifest = JSON.parse((await read('manifest.json')).toString('utf8').replace(/^\uFEFF/, ''));
      if (!validManifest(manifest)) return { ok: false, code: 'invalid-manifest' };
      if (file === 'manifest.json') return { ok: true, manifest };
      if (!Object.values(manifest.faces).some(variants => Object.values(variants).includes(file))) return { ok: false, code: 'invalid-asset' };
      const data = await read(file);
      if (data.length < 45 || data.readUInt32BE(0) !== 0x89504e47 || data.readUInt32BE(4) !== 0x0d0a1a0a ||
          data.toString('ascii', 12, 16) !== 'IHDR' || data.readUInt32BE(16) !== 135 || data.readUInt32BE(20) !== 190 ||
          data.toString('ascii', data.length - 8, data.length - 4) !== 'IEND') return { ok: false, code: 'invalid-png' };
      return { ok: true, dataUrl: 'data:image/png;base64,' + data.toString('base64'), sha256: crypto.createHash('sha256').update(data).digest('hex') };
    } catch (error) { return { ok: false, code: error.code === 'ENOENT' ? 'missing' : 'read-failed' }; }
  };
}
function registerCardFaceThemeAssets({ ipcMain, ...options }) {
  if (registrations.has(ipcMain)) return registrations.get(ipcMain);
  const read = createCardFaceThemeAssetReader(options);
  ipcMain.handle(CHANNEL, (_event, themeId, file) => read(themeId, file));
  registrations.set(ipcMain, read); return read;
}
function bootstrapCardFaceThemeAssets() {
  try {
    const { app, ipcMain } = require('electron');
    if (!app || !ipcMain) return { ok: false, code: 'host-unavailable' };
    if (registrations.has(ipcMain)) return { ok: true };
    const targetDirectory = app.getPath('userData');
    const installer = require(path.join(targetDirectory, 'modules/runtime/release-install.js')).getInstallCoordinator({ targetDirectory });
    registerCardFaceThemeAssets({ ipcMain, root: path.join(targetDirectory, 'card-themes/ggbond'), whenIdle: () => installer.whenIdle() });
    return { ok: true };
  } catch (_) { return { ok: false, code: 'bootstrap-failed' }; }
}
module.exports = { CHANNEL, validManifest, createCardFaceThemeAssetReader, registerCardFaceThemeAssets, bootstrapCardFaceThemeAssets };
