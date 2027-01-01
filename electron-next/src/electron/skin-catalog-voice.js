// Shared projection: the live worker must use the exact same skin rows and source data.
'use strict';
const assert = require('assert').strict;
const { createHash } = require('crypto');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const voiceRoot = 'res/assets/runtime/voice/skin/';

function project(source, stat, dyn, forms = []) {
  const skins = source.GeneralSkinInfoConfig;
  const index = (rows, field) => {
    assert.ok(Array.isArray(rows) && rows.length, '缺表或空表 ' + field);
    const map = new Map(rows.map(row => [row[field], row]));
    assert.ok(!map.has(undefined), '缺字段 ' + field);
    return map;
  };
  const bySkin = index(skins.SkinConf, 'SkinID');
  const cards = index(source.GeneralCards.Character, 'CharacterId');
  const general = index(source.GameGeneralConfig.GeneralConf, 'GeneralID');
  const skills = index(source.Skills.SpellDesc, 'SpellId');
  const items = index(source.GameItemConfig.ItemConf, 'ItemID');
  const dialogs = index(skins.DialogConf, 'ConfID');
  assert.equal(dialogs.size, skins.DialogConf.length, '重复 ConfID');
  assert.ok(Array.isArray(skins.ClientAwakeSkin) && source.versions && source.textures &&
    Array.isArray(source.resources?.resources), '形态或资源清单缺失');
  const listed = new Set(Object.keys(source.versions));
  for (const row of source.resources.resources) listed.add('res/' + row.url);
  for (const [key, rows] of Object.entries(source.textures)) {
    listed.add('res/' + key);
    for (const row of rows) listed.add('res/' + row.url);
  }
  const issues = { missingSkin: [], renamed: [], unpaired: [], unknownOwner: [], outside: [], unmatchedPage: [],
    missingSkill: [], missingText: [], unsafe: [], missingClip: [], noRows: [], conflicts: [] };
  const pairs = new Set();
  for (const item of items.values()) {
    const peer = items.get(item.RelationSkinItemID);
    if (peer && !peer.IsLimit && !item.IsLimit) pairs.add(item.SkinID + '/' + peer.SkinID);
  }
  const records = {}, fallback = {}, owners = {}, titles = {}, fingerprints = {};
  for (const row of [...stat, ...dyn]) {
    const alt = row[9], id = alt?.id ?? row[0], skin = bySkin.get(id);
    if (!skin) { issues.missingSkin.push(id); continue; }
    if (row[2].replace(/^动态·/, '') !== skin.ItemName.split('*')[0]) issues.renamed.push(id);
    if (alt) {
      if (pairs.has(alt.staticId + '/' + id)) fallback[id] = alt.staticId;
      else issues.unpaired.push(id);
    }
    records[id] = [];
  }
  // Child IDs have DialogConf rows but no separate SkinConf. Only inherit ownership.
  for (const [parent,row] of forms) {
    const owner = bySkin.get(Number(String(parent).replace(/^dynamic:/,'')));
    const id = row[9]?.id ?? row[0];
    assert.ok(owner && !Object.prototype.hasOwnProperty.call(records,id),'voice-form-parent');
    bySkin.set(id,owner);
    records[id]=[];
    if (row[9]) fallback[id]=row[9].staticId;
  }
  const texts = new Map(), clips = new Map(), byPath = new Map();
  function intern(map, value) {
    if (!map.has(value)) map.set(value, map.size);
    return map.get(value);
  }
  const clean = s => String(s ?? '').replace(/&/g, '').trim();
  const component = /^[A-Za-z0-9_-]+$/;
  for (const row of [...dialogs.values()].sort((a, b) => a.ConfID - b.ConfID)) {
    const { SkinID: id, SkillID: skill, GeneralID: ids, ConfID: conf, AwakeType: form = 0 } = row;
    if (!Object.prototype.hasOwnProperty.call(records, id)) continue;
    assert.ok(Number.isInteger(conf) && Number.isInteger(skill) && Number.isInteger(form) &&
      Array.isArray(ids) && ids.length && ids.every(Number.isInteger), '台词行异常 ' + conf);
    const allowed = bySkin.get(id).RelationGeneralID ?? [];
    const refs = ids.map(gid => {
      const card = cards.get(gid), g = general.get(gid);
      const label = card?.Name ? clean(card.ai) + clean(card.Name) : clean(g?.GeneralName);
      if (!label) issues.unknownOwner.push([conf, gid]);
      if (!allowed.includes(gid)) issues.outside.push([conf, gid]);
      owners[gid] = label;
      return [gid, Number(allowed.includes(gid))];
    });
    const title = skill === -1 ? '阵亡' : skills.get(skill)?.Name;
    if (!title) issues.missingSkill.push(conf);
    titles[skill] = title || '技能 ' + skill;
    const numbers = new Set(Object.keys(row).map(k => /^(?:Dialog|Effect)(\d+)$/.exec(k)?.[1]).filter(Boolean));
    const slots = [];
    for (const n of [...numbers].map(Number).sort((a, b) => a - b)) {
      const line = row['Dialog' + n], effects = row['Effect' + n] || [];
      assert.ok(Array.isArray(effects) && (line == null || typeof line === 'string'), '台词槽异常 ' + conf);
      const text = line?.trim() ? intern(texts, line) : -1;
      if (text < 0) issues.missingText.push([conf, n]);
      const files = [];
      for (const file of effects) {
        if (!component.test(row.SkillPath ?? '') || !component.test(file ?? '')) {
          issues.unsafe.push([conf, n]); continue;
        }
        const stem = row.SkillPath + '/' + file;
        files.push(intern(clips, stem));
        if (text < 0) continue;
        if (!byPath.has(stem)) byPath.set(stem, []);
        byPath.get(stem).push([conf, n, text]);
      }
      if (!files.length) issues.missingClip.push([conf, n]);
      slots.push([n, text, files]);
    }
    assert.ok(slots.length, '缺台词槽 ' + conf);
    records[id].push([conf, refs, skill, form, slots]);
    fingerprints[conf] = sha(JSON.stringify([row, titles[skill], refs.map(([gid, valid]) => [owners[gid], valid])]));
  }
  for (const [stem, refs] of byPath) {
    if (new Set(refs.map(r => r[2])).size > 1) issues.conflicts.push([stem, refs]);
  }
  const unlisted = [];
  const files = [...clips.keys()].map(stem => {
    const ext = ['mp3', 'wav', 'ogg'].find(e => listed.has(voiceRoot + stem + '.' + e));
    if (!ext) unlisted.push(stem);
    return [stem + '.' + (ext || 'mp3'), Number(!!ext)];
  });
  issues.noRows = Object.keys(records).filter(id => !records[id].length).map(Number);
  for (const row of [...stat, ...dyn]) {
    const id = row[9]?.id ?? row[0];
    const candidates = [...(records[id] || []), ...(records[fallback[id]] || [])];
    if (!candidates.length) continue;
    const labels = new Set(candidates.flatMap(r => r[1].filter(ref => ref[1]).map(ref => owners[ref[0]])));
    for (const [, label] of row[8] || []) {
      if (!labels.has(label)) issues.unmatchedPage.push([id, label, [...labels]]);
    }
  }
  const catalog = { schema: 1, version: source.version, records, owners, titles, fallback, texts: [...texts.keys()], files };
  const counts = { sources: Object.keys(records).length, rows: Object.keys(fingerprints).length,
    texts: texts.size, paths: clips.size, unlisted: unlisted.length,
    ...Object.fromEntries(Object.entries(issues).map(([k,v]) => [k, v.length])) };
  assert.ok(counts.rows && counts.texts && counts.paths, '语音目录为空');
  return { catalog, report: { version: source.version, counts, issues, unlisted, fingerprints, fallback } };
}

function withVoices(source, data) {
  const {catalog,report}=project(source,data.catalog.skins,data.dynamicCatalog,data.forms);
  if (data.forms) {
    catalog.formVoices=1;
    // ClientAwakeSkin identifies the artwork by Resource, but DialogConf keeps the parent ID.
    const types=new Map();
    for (const r of source.GeneralSkinInfoConfig.ClientAwakeSkin) {
      if (Number.isSafeInteger(r.AwakeType) && r.AwakeType>0)
        types.set(r.SkinID+'/'+(r.Resource || r.BigResource),r.AwakeType);
    }
    catalog.awake={};
    for (const [parent,row] of data.forms) {
      const id=Number(String(parent).replace(/^dynamic:/,''));
      const type=types.get(id+'/'+(row[9]?.resource || row[1]));
      if (!type) continue;
      catalog.awake[parent]=0;
      catalog.awake[row[0]]=type;
    }
  }
  const {missingSkin,unpaired}=report.counts;
  assert.ok(!missingSkin && !unpaired,'皮肤与配音目录不匹配');
  return {...data,voice:catalog};
}
// A skin can legitimately have zero lines. Require an explicit record even for
// those IDs so a partial index can never masquerade as a complete generation.
function validateVoice(data,version) {
  const v=data.voice;
  assert.ok(v && v.schema===1 && v.version===version && v.records && v.owners && v.titles && v.fallback &&
    Array.isArray(v.texts) && v.texts.length && Array.isArray(v.files) && v.files.length,'voice-version');
  assert.ok(v.texts.every(t=>typeof t==='string') &&
    v.files.every(f=>Array.isArray(f) && /^[\w-]+\/[\w-]+\.(mp3|wav|ogg)$/.test(f[0])),'voice-files');
  const sources=[...data.catalog.skins,...data.dynamicCatalog];
  if (v.formVoices===1) {
    assert.ok(Array.isArray(data.forms),'voice-forms');
    for (const [,row] of data.forms) sources.push(row);
  }
  if (v.awake) {
    const keys=new Set(sources.map(row=>String(row[0])));
    for (const [key,type] of Object.entries(v.awake))
      assert.ok(keys.has(key) && Number.isSafeInteger(type) && type>=0,'voice-awake');
  }
  assert.equal(Object.keys(v.records).length,sources.length,'voice-count');
  for(const skin of sources) {
    const id=skin[9]?.id ?? skin[0], records=v.records[id];
    assert.ok(Array.isArray(records),'voice-missing-source');
    if(skin[9])assert.equal(v.fallback[id],skin[9].staticId,'voice-pair');
    for(const [conf,refs,skill,form,slots] of records) {
      assert.ok(Number.isInteger(conf) && Number.isInteger(form) && Number.isInteger(skill) &&
        typeof v.titles[skill]==='string' && refs.length && refs.every(([gid])=>typeof v.owners[gid]==='string') &&
        slots.length && slots.every(([slot,text,files])=>Number.isInteger(slot) && Number.isInteger(text) &&
          text>=-1 && text<v.texts.length && files.every(i=>Number.isInteger(i) && i>=0 && i<v.files.length)),'voice-row');
    }
  }
}
module.exports = { project, withVoices, validateVoice };
