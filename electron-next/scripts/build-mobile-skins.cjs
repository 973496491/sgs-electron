// Offline build. Pass --audit <file> to export all input-to-page decisions.
const fs = require('node:fs'), path = require('node:path'), z = require('node:zlib');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const snapshot = path.join(__dirname,'mobile-skins-462011.json.gz');
const staticCatalog = require('../src/features/ten-year-static-catalog.js');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function build(bytes, catalog) {
  const src = JSON.parse(z.gunzipSync(bytes));
  assert(src.schema === 1 && src.configStatus === 'official' && src.digests['config_list.zip']);
  const labels = new Map(), prefixes = new Set(), ids = new Set(), ten = new Set(catalog.skins.map(x=>String(x[0])));
  for (const [family,label] of [...catalog.generals.map(g=>g.slice(1)), ...catalog.versions]) {
    if (!labels.has(label)) labels.set(label,new Set());
    labels.get(label).add(family);
    if (label !== family && label.endsWith(family)) prefixes.add(label.slice(0,-family.length));
  }
  const families = new Set(catalog.generals.map(g=>g[1]));
  for (const [id,name] of Object.entries(src.aliases)) {
    const parts=name.split(/[·・]/);
    if (parts.length===2 && parts[0] && parts.join('')===src.generals[id] && families.has(parts[1])) prefixes.add(parts[0]);
  }
  const tokens = [...prefixes].sort((a,b)=>b.length-a.length);
  function match(label) {
    const direct = labels.get(label);
    if (direct) return direct.size===1 ? [...direct][0] : null;
    const base = catalog.familyAliases[label] || label;
    if (families.has(base)) return base;
    for (const token of tokens) if (label.slice(0,token.length).toLowerCase()===token.toLowerCase()) {
      const raw = label.slice(token.length).trim();
      const family = catalog.familyAliases[raw] || raw;
      if (families.has(family)) return family;
    }
  }
  const assets=[], files=new Map();
  function asset(p) {
    if (!p) return -1;
    if (files.has(p)) return files.get(p);
    const [md5,size]=src.assets[p];
    const m=/^(ui\/(?:face\/skin\/dynamicSkin|(?:[bs]?face|icon)\/(?:skin|char)(?:\/horSkin|\/horChar)?)|audio\/(?:skill|dead|victory))\/[\w# .-]+\.(png|jpg|mp3|zip)$/.exec(p);
    assert(m && /^[a-f0-9]{32}$/.test(md5) && Number.isSafeInteger(size) && size>0,p);
    const index=assets.push([m[1]+'/'+md5+'.'+m[2],size])-1;
    files.set(p,index);
    return index;
  }
  // Normalize the upstream voice tuple into one explicit kind per voice.
  // Death stays id===-1; missing kind is recovered only when every path is audio/skill/.
  function voiceKind(r, voice) {
    const [id,name,kind,urls]=voice;
    if (id === -1) return 'death';
    if (id > 0) {
      if (kind === 'skill' || kind === 'card' || kind === 'victory' || kind === 'unidentified') return kind;
      if (kind == null && Array.isArray(urls) && urls.length && urls.every(p=>/^audio\/skill\//.test(p))) return 'skill';
    }
    throw Error('语音类型待审计 '+r.id+' '+name+' '+kind);
  }
  const allVoices=new Map(), publishedVoices=new Map(), recovered=[];
  let voiceTextFiles=0, voiceTextFilled=0;
  function noteVoice(map,kind,rowId,urls) {
    if (!map.has(kind)) map.set(kind,{voices:0,rows:new Set(),files:new Map()});
    const bucket=map.get(kind);
    bucket.voices++; bucket.rows.add(rowId);
    for (const p of urls || []) {
      const [md5,size]=src.assets[p];
      if (!bucket.files.has(md5)) bucket.files.set(md5,size);
    }
  }
  function voiceSummary(map) {
    return Object.fromEntries([...map].map(([kind,b])=>[kind,
      {voices:b.voices,rows:b.rows.size,uniqueFiles:b.files.size,bytes:[...b.files.values()].reduce((a,size)=>a+size,0)}]));
  }
  const forms = new Map();
  for (const row of src.rows) {
    if (!forms.has(row.root)) forms.set(row.root,[]);
    forms.get(row.root).push(row.id);
  }
  const audit=[], entries=[], seen=new Map();
  for (const r of src.rows) {
    assert(/^cloud-(?:char-)?\d+(?:#\d+)?$/.test(r.id) && !ids.has(r.id));
    ids.add(r.id);
    const issues=[], pages=[], unresolved=[];
    const names = new Set([r.general]);
    for (const id of r.owners) {
      const name = src.generals[id];
      if (name) names.add(name);
      else unresolved.push(id);
    }
    const unmatched=[];
    for (const label of names) {
      if (!label || label==='未标注武将') {issues.push('missing-owner');continue;}
      const family=match(label);
      if (family) pages.push([family,label]);
      else { unmatched.push(label); if(family===null)issues.push('ambiguous-owner'); }
    }
    if (!pages.length) issues.push('no-page');
    if (!r.portrait) issues.push('no-portrait');
    if (!r.title || /^皮肤 \d/.test(r.title)) issues.push('missing-title');
    if (ten.has(r.id.slice(6))) issues.push('id-collision');
    const seat=r.portrait || r.art;
    if (!seat || seat.startsWith('ui/icon/')) issues.push(seat?'icon-only':'no-static');
    const duplicates=[];
    for(const [family,label] of pages) {
      const key=JSON.stringify([family,label,r.title]);
      if (seen.has(key)) duplicates.push([label,seen.get(key)]);
      else seen.set(key,r.id);
    }
    audit.push({id:r.id,title:r.title,owners:r.owners,pages,issues,unresolved,unmatched,duplicates});
    const voices=r.voices.map(voice=>[voice,voiceKind(r,voice)]);
    for (const [voice,kind] of voices) noteVoice(allVoices,kind,r.id,voice[3]);
    if (!pages.length || issues.includes('no-static') || issues.includes('icon-only')) continue;
    for (const [voice,kind] of voices) {
      noteVoice(publishedVoices,kind,r.id,voice[3]);
      if (voice[2] == null && voice[0] > 0) {
        const files=voice[3].map(p=>{const [md5,size]=src.assets[p];return {path:p,md5,size};});
        recovered.push({id:r.id,title:r.title,skillId:voice[0],name:voice[1],files,bytes:files.reduce((a,f)=>a+f.size,0)});
      }
    }
    const projected=voices.map(([[id,name,,urls,texts],kind])=>{
      const lines=urls.map((_,i)=>typeof texts?.[i]==='string'?texts[i]:'');
      for(const text of lines){ voiceTextFiles++; if(text) voiceTextFilled++; }
      return [id,name,kind,urls.map(asset),lines];
    });
    entries.push([r.id,r.title,pages,asset(seat),asset(r.art || seat),asset(r.motion),r.form,r.layout,
      projected,r.root,r.transitions.flatMap(({from,to})=>{
        const group=forms.get(r.root);
        return group[from-1]===r.id && group[to-1] ? [group[to-1]] : [];
      }),r.head?asset(r.head):-1]);
  }
  assert(src.rows.every(r=>ids.has(r.root)));
  const unlisted=src.configured.filter(([id])=>!ids.has('cloud-'+id));
  const referenced=new Set(src.rows.flatMap(row=>row.owners));
  const generals=Object.entries(src.generals).map(([id,label])=>({
    id:Number(id),label,family:match(label)||null,referenced:referenced.has(Number(id))
  }));
  const exact=new Set([...catalog.generals.map(x=>x[2]),...catalog.versions.map(x=>x[1])]);
  const additional=audit.filter((x,i)=>src.rows[i].root===x.id && x.pages.length && !exact.has(src.rows[i].general));
  const summary={configured:src.configured.length,unlisted:unlisted.length,generals:generals.length,
    additionalRoots:additional.length,unreferenced:generals.filter(x=>!x.referenced).length,version:src.cloud,config:src.configStatus,sha256:digest(bytes),roots:src.roots,expanded:audit.length,
    linked:audit.filter(x=>x.pages.length).length,multi:audit.filter(x=>x.pages.length>1).length,
    candidates:entries.length,issues:{}};
  for(const row of audit)for(const key of new Set(row.issues))summary.issues[key]=(summary.issues[key]||0)+1;
  const data={version:src.cloud,assets,entries};
  const payload=JSON.stringify(data);
  const source='// Generated by scripts/build-mobile-skins.cjs. Snapshot '+summary.sha256+'\n'+
    'module.exports = function getMobileSkinCatalog() { return '+payload+'; };\n';
  const voiceAudit={all:voiceSummary(allVoices),published:voiceSummary(publishedVoices),recoveredMissingKind:recovered,
    texts:{files:voiceTextFiles,withText:voiceTextFilled,empty:voiceTextFiles-voiceTextFilled}};
  return {source,data,audit,summary,unlisted,generals,voiceAudit,assetPaths:[...files.keys()]};
}
if (require.main===module) {
  const {source,audit,summary,unlisted,generals,voiceAudit}=build(fs.readFileSync(snapshot),staticCatalog());
  const file=path.join(__dirname,'../src/features/mobile-skin-catalog.js');
  if(process.argv.includes('--check')) assert.equal(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')===source,true,'Mobile catalogue is stale');
  else fs.writeFileSync(file,source);
  const flag=process.argv.indexOf('--audit');
  if(flag>=0) fs.writeFileSync(process.argv[flag+1],JSON.stringify({summary,unlisted,generals,audit,voiceAudit},null,2));
  process.stdout.write(JSON.stringify(summary)+'\n');
}
module.exports={build,snapshot};
