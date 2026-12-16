// Offline publisher tool. No private key material enters the repo or the plugin bundle.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const algorithm = 'RSA-SHA256';
const version = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const id = /^[a-z][a-z0-9-]{0,47}$/;
function publicKey(key) {
  return crypto.createPublicKey(key).export({type:'spki', format:'der'}).toString('base64');
}
function dpapi(bytes, protect) {
  const script = [
    "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security",
    "$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
    "$output=[Security.Cryptography.ProtectedData]::" + (protect ? "Protect" : "Unprotect") +
      "($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[Console]::Write([Convert]::ToBase64String($output))"
  ].join('\n');
  const result = spawnSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile','-NonInteractive','-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    {windowsHide:true, encoding:'utf8', input:bytes.toString('base64')});
  if (result.status || !result.stdout) throw Error('Windows DPAPI 操作失败，请核对发布账户。');
  return Buffer.from(result.stdout, 'base64');
}
function signBundle(manifest, source, key) {
  const {name,summary,description,dependencies,minCore} = manifest;
  if (typeof manifest.id !== 'string' || !id.test(manifest.id) || typeof manifest.version !== 'string' ||
      !version.test(manifest.version) || typeof minCore !== 'string' || !version.test(minCore) ||
      !Array.isArray(dependencies) || dependencies.length > 16 || new Set(dependencies).size !== dependencies.length ||
      dependencies.some(dep => typeof dep !== 'string' || !id.test(dep) || dep === manifest.id) ||
      ![name,summary,description].every(s => typeof s === 'string' && s.trim() && s.length <= 240) || name.length > 32)
    throw Error('插件清单字段无效');
  const payload = JSON.stringify({id:manifest.id, version:manifest.version, source});
  const catalog = JSON.stringify({id:manifest.id, version:manifest.version, api:1, minCore, dependencies,
    name, summary, description, bytes:Buffer.byteLength(payload), sha256:crypto.createHash('sha256').update(payload).digest('hex')});
  const sign = (kind, data) => crypto.sign(algorithm, Buffer.from('xc-plugin/v1/'+kind+'\n'+data), key).toString('base64');
  const text = JSON.stringify({format:1,catalog,catalogSignature:sign('catalog',catalog),
    payload,signature:sign('package',payload)});
  if (Buffer.byteLength(text) > 524288) throw Error('插件包超过 512 KiB');
  return text;
}
function main() {
  const directory = path.join(process.env.LOCALAPPDATA, 'XiaoChaoPublisher');
  const file = path.join(directory,'plugin-signing-v1.dpapi');
  if (process.argv[2] === '--init-key') {
    if (fs.existsSync(file)) throw Error('已有发布私钥，拒绝覆盖');
    fs.mkdirSync(directory,{recursive:true});
    const key = crypto.generateKeyPairSync('rsa',{modulusLength:3072}).privateKey;
    fs.writeFileSync(file, dpapi(key.export({format:'der',type:'pkcs8'}),true),{flag:'wx'});
    process.stdout.write(publicKey(key)+'\n');
    return;
  }
  const key = crypto.createPrivateKey({key:dpapi(fs.readFileSync(file),false),type:'pkcs8',format:'der'});
  const loader = fs.readFileSync(path.join(root,'src/features/external-plugins.js'),'utf8');
  if (!loader.includes('const publisherKey = "' + publicKey(key) + '";')) throw Error('发布私钥与核心信任的公钥不匹配');
  const filename = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root,'plugins/selection-ratings.json');
  const manifest = JSON.parse(fs.readFileSync(filename,'utf8'));
  const source = fs.readFileSync(path.resolve(path.dirname(filename),manifest.entry),'utf8')
    .replace(/\r\n/g,'\n').replace(/^(?:\/\/[^\n]*\n)*module\.exports\s*=\s*/, '').trim().replace(/;$/, '');
  // Parse without running the plugin on the publishing machine.
  new (require('node:vm').Script)('"use strict";\n('+source+'\n)');
  const text = signBundle(manifest,source,key);
  const target = path.join(root,'release/plugins',manifest.id+'-'+manifest.version+'.xcplugin.json');
  fs.mkdirSync(path.dirname(target),{recursive:true});
  if (fs.existsSync(target)) {
    if (fs.readFileSync(target,'utf8') !== text) throw Error('同版本包内容不同，请核对插件版本，未覆盖已有包');
  } else fs.writeFileSync(target,text,{flag:'wx'});
  process.stdout.write(target+'\n');
}
if (require.main === module) main();
module.exports = { signBundle, publicKey };
