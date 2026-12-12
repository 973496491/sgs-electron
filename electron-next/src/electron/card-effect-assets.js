// Main-process owner of the independent, installed sprite-sheet asset contract.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const CHANNEL = 'read-card-effect-asset';
const registrations = new WeakMap();
const SHA = 'f5322b3526f3cf28f6d6166225b89859dc5f7ab5654eb117b1317e9ec49afcf4';
function validManifest(value) {
  const fixed = { schemaVersion: 1, effectId: 'ming-domain', format: 'sprite-sheet', file: 'frames.png',
    width: 1800, height: 900, frameWidth: 180, frameHeight: 180, columns: 10, rows: 5, frameCount: 50, sha256: SHA };
  if (!value || Object.keys(fixed).some(key => value[key] !== fixed[key]) ||
      !Number.isInteger(value.durationMs) || value.durationMs < 500 || value.durationMs > 10000) return false;
  const layout = { cardWidth: 93, cardHeight: 130, x: -36, y: -15, width: 166, height: 160 };
  return !!value.layout && Object.keys(layout).every(key => value.layout[key] === layout[key]);
}
function createCardEffectAssetReader({ roots, whenIdle = () => Promise.resolve() }) {
  const directories = roots.map(root => path.resolve(root));
  return async function readCardEffectAsset(effectId, file) {
    if (effectId !== 'ming-domain' || !['manifest.json', 'frames.png'].includes(file)) return { ok: false, code: 'invalid-asset' };
    await whenIdle(); // Installation/recovery failures must remain failures, not trigger registration.
    for (const root of directories) {
      try {
        const realRoot = await fs.promises.realpath(root);
        async function read(name) {
          const real = await fs.promises.realpath(path.join(root, effectId, name));
          const relative = path.relative(realRoot, real);
          if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('invalid-path');
          const stat = await fs.promises.stat(real);
          if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error('invalid-size');
          return fs.promises.readFile(real);
        }
        const manifest = JSON.parse((await read('manifest.json')).toString('utf8').replace(/^\uFEFF/, ''));
        if (!validManifest(manifest)) return { ok: false, code: 'invalid-manifest' };
        if (file === 'manifest.json') return { ok: true, manifest };
        const data = await read(file);
        if (data.length < 24 || data.readUInt32BE(0) !== 0x89504e47 || data.readUInt32BE(4) !== 0x0d0a1a0a ||
            data.readUInt32BE(16) !== manifest.width || data.readUInt32BE(20) !== manifest.height ||
            crypto.createHash('sha256').update(data).digest('hex') !== SHA) return { ok: false, code: 'invalid-png' };
        return { ok: true, dataUrl: 'data:image/png;base64,' + data.toString('base64'), sha256: SHA };
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        return { ok: false, code: 'read-failed' };
      }
    }
    return { ok: false, code: 'missing' };
  };
}
function registerCardEffectAssets({ ipcMain, ...options }) {
  if (registrations.has(ipcMain)) return registrations.get(ipcMain);
  const read = createCardEffectAssetReader(options);
  ipcMain.handle(CHANNEL, (_event, effectId, file) => read(effectId, file));
  registrations.set(ipcMain, read);
  return read;
}
function bootstrapCardEffectAssets() {
  try {
    const { app, ipcMain } = require('electron');
    if (!app || !ipcMain) return { ok: false, code: 'host-unavailable' };
    if (registrations.has(ipcMain)) return { ok: true };
    const targetDirectory = app.getPath('userData');
    const { getInstallCoordinator } = require(path.join(targetDirectory, 'modules/runtime/release-install.js'));
    const installer = getInstallCoordinator({ targetDirectory });
    registerCardEffectAssets({ ipcMain, roots: [path.join(targetDirectory, 'card-effects')], whenIdle: () => installer.whenIdle() });
    return { ok: true };
  } catch (_) { return { ok: false, code: 'bootstrap-failed' }; }
}
module.exports = { CHANNEL, validManifest, createCardEffectAssetReader, registerCardEffectAssets, bootstrapCardEffectAssets };
