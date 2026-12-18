// Optional maintenance tool (Node 24). The offline build only needs the resulting snapshot.
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const [toolbox,destination]=process.argv.slice(2);
assert(toolbox && destination,'node snapshot-mobile-skins.mjs <trusted toolbox root> <new .json.gz>');
const root=pathToFileURL(resolve(toolbox,'src')+'/');
const skins=new URL('plugins/skins/mobile-skins.js',root);
// Expose just the existing catalogue projector, without changing the reference checkout.
const hook=registerHooks({ load(url,context,next) {
  const result=next(url,context);
  if(url===skins.href) result.source=Buffer.from(result.source).toString()+'\nexport {createCloudCatalogue};';
  return result;
}});
const {createCloudCatalogue}=await import(skins);
const {mobileGeneralName}=await import(new URL('./mobile-skin-names.js',skins));
const {createMobileCloud}=await import(new URL('./mobile-cloud.js',skins));
const {createMobileConfig}=await import(new URL('./mobile-config.js',skins));
const {createMobileSkinDownload}=await import(new URL('core/mobile-skin-download.js',root));
hook.deregister();
const signal=AbortSignal.timeout(120000);
const download=createMobileSkinDownload(globalThis,{signal});
const cloud=createMobileCloud(globalThis,download);
try {
  let digests;
  const cfg=createMobileConfig(globalThis,download,{signal,readCache:async()=>null,
    writeCache:async(_,v)=>{if(v.digests)digests=Object.fromEntries([...v.digests].sort());}});
  const pending=cloud.getIndex({signal});
  const [index,official]=await Promise.all([pending,cfg.load(pending)]);
  assert.equal(official.status,'official','Refusing degraded snapshot');
  assert(digests);
  const api=createCloudCatalogue(index,null,{},official);
  const roots=api.searchSkins('').all;
  const {generals,skins:configs}=official.data;
  const assets={};
  function file(path){
    if(!path)return null;
    const {size,md5,url}=index.resources.get(path);
    assert(url.endsWith('/'+md5+path.slice(path.lastIndexOf('.'))));
    assets[path]=[md5,size];
    return path;
  }
  const rows=roots.flatMap(root=>api.skinForms(root).map(e=>{
    const config=configs.get(e.number)??configs.get(e.number.split('#')[0]);
    const owners=e.number.startsWith('char-')?[Number(e.number.slice(5))]:config?.generalIds||[];
    return {id:e.id,root:root.id,general:e.general,owners,title:e.name,official:config?.officialTitle,
      portrait:file(e.portrait),art:file(e.art),head:file(e.head),motion:file(e.mobileMotion),
      form:e.mobileForm,layout:e.mobileMotionLayout,transitions:api.skinTransitions(root),
      voices:e.details.voices.map(v=>[v.id,v.name,v.kind,v.urls.map(file)])};
  }));
  const version=readFileSync(new URL('./index.js',skins),'utf8').match(/id: 'skins'.*?version: '([^']+)'/)[1];
  const data={schema:1,toolbox:version,cloud:index.version,md5:index.md5,configStatus:official.status,digests,
    configured:[...configs].map(([number,c])=>[number,c.officialTitle,c.generalIds]),
    aliases:Object.fromEntries([...generals].map(([id])=>[id,mobileGeneralName(id)])),generals:Object.fromEntries(generals),roots:roots.length,assets,rows};
  writeFileSync(destination,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'});
  process.stdout.write(JSON.stringify([index.version,roots.length,rows.length,Object.keys(assets).length]));
}finally{cloud.dispose()}

