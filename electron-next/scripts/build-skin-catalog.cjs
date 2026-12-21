// Maintenance only: stage a local feed, never contact a remote bucket or change script versions.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const format=require('../src/electron/skin-catalog-format');
const mobile=require('./build-mobile-skins.cjs');
function ids(name,data) {
  return new Map((name==='ten'?[...data.catalog.skins,...data.dynamicCatalog]:data.entries)
    .map(r=>[r[0],name==='ten'?r[2]:r[1]]));
}
function diff(name,previous,next) {
  const a=ids(name,previous),b=ids(name,next);
  return {before:a.size,after:b.size,added:[...b].filter(([id])=>!a.has(id)),removed:[...a].filter(([id])=>!b.has(id))};
}
function publish(dir,values,versions,reference) {
  const sources={};
  fs.mkdirSync(dir,{recursive:true});
  for (const name of format.names) {
    const {bytes,meta}=format.describe(name,values[name],reference,versions[name]);
    const file=path.join(dir,meta.sha256+'.json.gz');
    if (!fs.existsSync(file)) fs.writeFileSync(file,bytes,{flag:'wx'});
    assert(fs.readFileSync(file).equals(bytes),'immutable file mismatch: '+name);
    sources[name]=meta;
  }
  const manifest={schema:1,relation:format.relation(reference),voice:values.ten.voice?'paired':'embedded-fallback',sources};
  const tmp=path.join(dir,'manifest-'+process.pid+'.tmp');
  fs.writeFileSync(tmp,JSON.stringify(manifest,null,2),{flag:'wx'});
  fs.renameSync(tmp,path.join(dir,'manifest.json'));
  return manifest;
}
async function main() {
  const {values:v}=require('node:util').parseArgs({options:Object.fromEntries(
    ['ten','ol','mobile','work','out'].map(key=>[key,{type:'string'}]))});
  for(const key of ['ten','ol','mobile','work','out'])assert(v[key],'missing --'+key);
  const work=path.resolve(v.work),out=path.resolve(v.out);
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const save=(file,data)=>fs.writeFileSync(path.join(work,file),JSON.stringify(data,null,2));
  const official=read(path.join(v.ten,'source.json'));
  for (const mode of ['static','dynamic']) execFileSync(process.env.PYTHON || 'python',[
    path.join(__dirname,'build-ten-year-'+mode+'-catalog.py'),'--data',v.ten,
    '--versions',path.join(v.ten,'version.json'),'--output-dir',work,...(mode==='static'?['--ol',v.ol]:[])
  ],{stdio:'inherit'});
  const base=format.embedded();
  const skinTables={catalog:read(path.join(work,'static.json')),dynamicCatalog:read(path.join(work,'dynamic.json'))};
  const voiceSource={version:official.version,versions:read(path.join(v.ten,'version.json'))};
  for(const key of ['GameGeneralConfig','GeneralSkinInfoConfig','GameItemConfig','GeneralCards','Skills','resources','textures'])
    voiceSource[key]=read(path.join(v.ten,key+'.json'));
  const ten=require('../src/electron/skin-catalog-voice').withVoices(voiceSource,skinTables);
  const source=mobile.build(fs.readFileSync(v.mobile),ten.catalog);
  save('mobile-audit.json',{...source,source:undefined,data:undefined});
  const values={ten,mobile:source.data};
  const versions={ten:official.version,mobile:source.data.version+':'+source.summary.sha256};
  const report={};
  const existing=path.join(out,'manifest.json');
  const previous=fs.existsSync(existing)?format.manifest(read(existing),base.ten):null;
  for (const name of format.names) {
    const meta=previous?.[name];
    if(meta)format.validateMeta(meta);
    const prior=meta?await format.decode(name,meta,fs.readFileSync(path.join(out,meta.sha256+'.json.gz')),base.ten):base[name];
    const delta=diff(name,prior,values[name]);
    report[name]={input:versions[name],...delta};
    // An unreviewed removal must never make a saved outfit disappear.
    if(delta.removed.length) {
      report[name].retained='previous';
      values[name]=prior;
      versions[name]=meta?.version || (name==='mobile'?base.mobile.version:'embedded');
    }
  }
  save('changes.json',report);
  const manifest=publish(out,values,versions,base.ten);
  save('published.json',manifest);
  process.stdout.write(JSON.stringify(manifest)+'\n');
}
if(require.main===module)main().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
module.exports={diff,publish};

