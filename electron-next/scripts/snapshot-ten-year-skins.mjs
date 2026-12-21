// Maintenance only. Use the trusted sibling toolbox reader with the /10/pc/ source.
import { registerHooks } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const [toolbox, output] = process.argv.slice(2);
assert(toolbox && output, 'node snapshot-ten-year-skins.mjs <trusted toolbox> <new directory>');
const reader = pathToFileURL(resolve(toolbox, 'src/core/config-data.js')).href;
// Node 24 has native gzip and deflate-raw streams. No browser fallback dependency needed.
for (const format of ['gzip','deflate-raw']) new DecompressionStream(format);
const hook = registerHooks({load(url, context, next) {
  const result = next(url,context);
  if (url === reader) result.source = String(result.source).replace("import { Inflate, Gunzip } from 'fflate';", '');
  return result;
}});
const {createConfigData} = await import(reader);
hook.deregister();
const files = {};
const api = createConfigData({fetch:async(url,opts)=>{
  const origin = 'https://web.sanguosha.com/x/pc/';
  assert(url.startsWith(origin));
  const target = url.replace(origin,'https://web.sanguosha.com/10/pc/');
  const res = await fetch(target,opts);
  assert(res.ok, 'HTTP '+res.status+' '+target);
  const bytes = Buffer.from(await res.arrayBuffer());
  files[target]={size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  return new Response(bytes);
}}, {signal:AbortSignal.timeout(60000), add(){}});
const data = await api.loadConfigData('yjcm-skins');
mkdirSync(output);
for (const key of ['GameGeneralConfig','GeneralSkinInfoConfig','GameItemConfig','GeneralCards','Skills','versions','resources','textures']) {
  writeFileSync(join(output,(key === 'versions' ? 'version' : key)+'.json'),JSON.stringify(data[key]),{flag:'wx'});
}
const report = {version:data.version, time:new Date().toISOString(), files};
writeFileSync(join(output,'source.json'),JSON.stringify(report,null,2),{flag:'wx'});
process.stdout.write(JSON.stringify(report)+'\n');
