// Inline only the pure parts of the existing catalog pipeline in a dedicated
// browser Worker. Pin the boundaries so changes to a source fail the build.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const source = name => read('electron/skin-catalog-' + name + '.js');
function section(text, start, end) {
  const a=text.indexOf(start), b=text.indexOf(end,a+start.length);
  assert(a>=0 && b>a, 'Missing source range '+start+' ... '+end);
  return text.slice(a,b);
}
function replace(text,pattern,replacement) {
  const output = text.replace(pattern,()=>replacement);
  assert.notEqual(text,output,'Missing browser adapter boundary '+pattern);
  return output;
}
module.exports = function assembleBrowserWorker(factory) {
  const reader=source('reader'), official=source('official');
  const voice=section(source('voice'),'const voiceRoot','module.exports =').trim();
  const mobile=section(source('mobile'),'const root=','module.exports=');
  const project=section(source('worker'),'function projection(base)','async function run(');
  const pieces=[
    section(reader,'/*','*/')+'*/',
    section(reader,'const ENTRY_LIMIT','async function inflate'),
    section(reader,'async function readZipEntry','module.exports='),
    section(official,'const tenRoot','function request('),
    'const seed='+read('electron/skin-catalog-seed.json').trim()+', prefixes=seed.prefixes;',
    section(source('ten'),'const name=','module.exports='),
    section(source('format'),'function validate(name','function describe('),
    // Browser only needs the projected catalog, not per-line diagnostic hashes.
    replace(voice,/fingerprints\[conf\] = sha\([^\n]+/,'fingerprints[conf] = true;'),
    section(read('features/mobile-player.js'),'var md5Shifts','var crcTable'),
    // Web Crypto is async. Keep the mobile logic, including stable key numbers.
    'const loadMobile=(()=>{',
    replace(replace(replace(replace(mobile,
      "crypto.createHash('md5').update(bytes).digest('hex')",'mobileMd5(bytes)'),
      "(await readZipEntry(bytes,'cloud')).toString('utf8')","text(await readZipEntry(bytes,'cloud'))"),
      "zlib.gunzipSync(Buffer.from(seed.paths,'base64'))","text(await inflate(Uint8Array.from(atob(seed.paths),c=>c.charCodeAt(0)),'gzip'))"),
      'fingerprint(key).slice','(await fingerprint(key)).slice')
      .replace(/(?<!await )fingerprint\((info.parts \|\| \{\}|items|base)\)/g,'await fingerprint($1)'),
    'return loadMobile;})();',
    // Compression is asynchronous in the browser, performed after projection.
    replace(project,/if\(data.voice\)patch.voice=[\s\S]*?\.toString\('base64'\)\}/,'')
  ];
  const body=replace(factory.toString(),'/* CATALOG_DEPENDENCIES */',pieces.join('\n'));
  assert(!/\brequire\s*\(|\b(?:zlib|Buffer|module\.exports)\b/.test(body),'Node dependency in catalog worker');
  new Function('return ('+body+')'); // Parse at build time only.
  return body.replace(/[ \t]+$/gm,'');
};
