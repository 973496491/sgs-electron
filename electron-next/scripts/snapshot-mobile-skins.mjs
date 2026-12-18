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
const configUrl=new URL('./mobile-config.js',skins),luaUrl=new URL('./mobile-config-lua.js',skins);
// Expose just the existing catalogue projector and retain SoundCfg text rows, without changing
// the reference checkout. The reference parser drops unknown `text` fields by design.
const hook=registerHooks({ load(url,context,next) {
  const result=next(url,context),source=Buffer.from(result.source).toString();
  if(url===skins.href) result.source=source+'\nexport {createCloudCatalogue};';
  else if(url===configUrl.href) {
    assert(source.includes('const data = buildMobileConfigData(tables);'),'config capture hook missing');
    result.source=source.replace('const data = buildMobileConfigData(tables);',
      'globalThis.__mobileRawTables = tables; const data = buildMobileConfigData(tables);');
  } else if(url===luaUrl.href) {
    assert(source.includes("const keepField = keep && key !== 'text';"),'text parser hook missing');
    result.source=source.replace("const keepField = keep && key !== 'text';","const keepField = keep;");
  }
  return result;
}});
const {createCloudCatalogue}=await import(skins);
const {mobileGeneralName}=await import(new URL('./mobile-skin-names.js',skins));
const {createMobileCloud}=await import(new URL('./mobile-cloud.js',skins));
const {createMobileConfig}=await import(configUrl.href);
const {readMobileConfigTable}=await import(luaUrl.href);
const {createMobileSkinDownload}=await import(new URL('core/mobile-skin-download.js',root));
hook.deregister();
function voiceTextIndex(tables) {
  const raw=readMobileConfigTable(tables.get('SoundCfg.lua'),'SoundCfg.lua');
  const byPath=new Map();
  const add=(path,value)=>{
    if(typeof path!=='string'||!path||typeof value!=='string') return;
    const text=value.trim();
    if(!text) return;
    if(!byPath.has(path)) byPath.set(path,new Set());
    byPath.get(path).add(text);
  };
  const mp3=name=>typeof name==='string'&&name ? (/\.mp3$/i.test(name)?name:name+'.mp3') : null;
  const type2=raw.get(2);
  if(type2 instanceof Map) for(const bySkin of type2.values()) if(bySkin instanceof Map)
    for(const byGeneral of bySkin.values()) if(byGeneral instanceof Map)
      for(const bySound of byGeneral.values()) if(bySound instanceof Map)
        for(const row of bySound.values()) if(row instanceof Map) {
          const file=mp3(row.get('filename'));
          if(file) add('audio/skill/'+file,row.get('text'));
        }
  for(const [type,folder] of [[3,'dead'],[4,'victory']]) {
    const table=raw.get(type);
    if(!(table instanceof Map)) continue;
    for(const byGeneral of table.values()) if(byGeneral instanceof Map)
      for(const row of byGeneral.values()) if(row instanceof Map)
        for(const [fileKey,textKey] of [['filename','text'],['filename2','text2']]) {
          const file=mp3(row.get(fileKey));
          if(file) add('audio/'+folder+'/'+file,row.get(textKey));
        }
  }
  // 同一路径可能被多个技能ID复用且仅标点或少量措辞不同；取最长的完整文本，平局按字典序稳定选择。
  return path=>{
    const values=byPath.get(path);
    if(!values?.size) return '';
    return [...values].filter(Boolean).sort((a,b)=>b.length-a.length||a.localeCompare(b,'zh-CN'))[0]||'';
  };
}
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
  assert(globalThis.__mobileRawTables?.get('SoundCfg.lua'),'raw SoundCfg.lua missing');
  const textFor=voiceTextIndex(globalThis.__mobileRawTables);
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
      voices:e.details.voices.map(v=>{
        const urls=v.urls.map(file);
        return [v.id,v.name,v.kind,urls,urls.map(path=>path?textFor(path):'')];
      })};
  }));
  const version=readFileSync(new URL('./index.js',skins),'utf8').match(/id: 'skins'.*?version: '([^']+)'/)[1];
  const data={schema:1,toolbox:version,cloud:index.version,md5:index.md5,configStatus:official.status,digests,
    configured:[...configs].map(([number,c])=>[number,c.officialTitle,c.generalIds]),
    aliases:Object.fromEntries([...generals].map(([id])=>[id,mobileGeneralName(id)])),generals:Object.fromEntries(generals),roots:roots.length,assets,rows};
  writeFileSync(destination,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'});
  process.stdout.write(JSON.stringify([index.version,roots.length,rows.length,Object.keys(assets).length]));
}finally{cloud.dispose()}

