// Offline. Node 24; Python 3 is needed only to read ZIP members from Config.sgs.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { gzipSync, gunzipSync } = require('node:zlib');
const { parseArgs } = require('node:util');
const assert = require('node:assert/strict');
const names = ['GameGeneralConfig', 'GeneralSkinInfoConfig', 'GameItemConfig', 'GeneralCards', 'Skills'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const features = path.resolve(__dirname, '../src/features');
const voiceRoot = 'res/assets/runtime/voice/skin/';

function sourceFrom(dir, expected, hashes) {
  assert.match(expected, /^[0-9a-f]{1,32}:[0-9a-f]{1,32}$/i, '版本参数格式错误');
  const filename = name => path.join(dir, name);
  function read(name) {
    const bytes = fs.readFileSync(filename(name));
    hashes[name] = sha(bytes);
    return bytes;
  }
  if (fs.statSync(dir).isFile()) {
    const bytes = fs.readFileSync(dir);
    hashes[path.basename(dir)] = sha(bytes);
    const source = json(bytes);
    assert.equal(source.version, expected, '配置版本不符');
    return source;
  }
  const manifest = read('versionConf.js').toString('utf8');
  const config = /"res\/config\/Config\.sgs"\s*:\s*"([a-f0-9]+)"/i.exec(manifest)?.[1];
  const resource = /\bresourceVersion\s*=\s*"([a-f0-9]+)"/i.exec(manifest)?.[1];
  assert.ok(config && resource, '无法读取版本对');
  assert.equal(config + ':' + resource, expected, '版本清单与指定批次不符');
  const source = { version: expected, versions: json(read('version.json')),
    resources: json(read('default.res.json')), textures: json(read('spinePngHash.json')) };
  if (!fs.existsSync(filename('Config.sgs'))) {
    for (const name of names) source[name] = json(read(name + '.json'));
    return source;
  }
  const archive = read('Config.sgs');
  const memory = new WebAssembly.Memory({ initial: 256, maximum: 256 });
  const decoder = new WebAssembly.Instance(new WebAssembly.Module(read('resc')), { env: { memory } }).exports;
  decoder.e(0, 0, 256);
  decoder.f(0, 0, 256);
  decoder.d(0, 0, 128);
  const unzip = [
    'import io,sys,zipfile',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
    'e=z.getinfo(sys.argv[1])',
    'if e.file_size>16760816: raise ValueError(e.file_size)',
    'sys.stdout.buffer.write(z.read(e))'
  ].join('\n');
  for (const name of names) {
    const data = execFileSync(process.env.PYTHON || 'python', ['-c', unzip, name + '.sgs'],
      { input: archive, maxBuffer: 16777216, windowsHide: true });
    const size = data.length + 16 - data.length % 16;
    const buf = new Uint8Array(memory.buffer, 16384, size);
    buf.fill(0);
    buf.set(data);
    decoder.a(buf.byteOffset, size);
    decoder.d(0, 0, 128);
    source[name] = json(gunzipSync(buf.subarray(0, data.length), { maxOutputLength: 32 * 1024 * 1024 }));
  }
  return source;
}

function project(source, stat, dyn) {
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
  const texts = new Map(), clips = new Map(), byPath = new Map();
  function intern(map, value) {
    if (!map.has(value)) map.set(value, map.size);
    return map.get(value);
  }
  const clean = s => String(s ?? '').replace(/&/g, '').trim();
  const component = /^[A-Za-z0-9_-]+$/;
  for (const row of [...dialogs.values()].sort((a, b) => a.ConfID - b.ConfID)) {
    const { SkinID: id, SkillID: skill, GeneralID: ids, ConfID: conf, AwakeType: form = 0 } = row;
    if (!Object.hasOwn(records, id)) continue;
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

function atomic(file, bytes) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, bytes, { flag: 'wx' });
  fs.renameSync(tmp, file);
}

function main() {
  const { values: args } = parseArgs({ options: { input: { type:'string' }, version: { type:'string' },
    output: { type:'string', default:path.join(features, 'ten-year-voice-catalog.js') },
    report: { type:'string' }, previous: { type:'string' }, check: { type:'boolean' } } });
  assert.ok(args.input && args.version && args.report, '需要 --input 数据目录或JSON --version 配置版本:资源版本 --report 审计文件');
  const hashes = {};
  const source = sourceFrom(path.resolve(args.input), args.version, hashes);
  const rows = kind => {
    const file = path.join(features, 'ten-year-' + kind + '-catalog.js');
    hashes[path.basename(file)] = sha(fs.readFileSync(file));
    return require(file)();
  };
  const { catalog, report } = project(source, rows('static').skins, rows('dynamic'));
  report.inputs = hashes;
  report.sourceHash = sha(JSON.stringify(names.map(name => source[name]).concat([
    source.versions, source.resources, source.textures
  ])));
  if (args.previous) {
    const old = json(fs.readFileSync(args.previous));
    if (old.version === report.version && old.sourceHash) {
      assert.equal(report.sourceHash, old.sourceHash, '同版本输入发生变化，请核对数据来源');
    }
    const a = old.fingerprints, b = report.fingerprints;
    report.delta = { from: old.version, added: Object.keys(b).filter(k => !a[k]), removed: Object.keys(a).filter(k => !b[k]),
      changed: Object.keys(b).filter(k => a[k] && a[k] !== b[k]),
      pairs: [...new Set([...Object.keys(old.fallback), ...Object.keys(report.fallback)])].filter(k => old.fallback[k] !== report.fallback[k]),
      counts: Object.fromEntries(Object.keys(report.counts).map(k => [k, report.counts[k] - old.counts[k]])) };
  }
  const raw = JSON.stringify(catalog);
  const packed = gzipSync(raw, { level: 9 });
  assert.equal(gunzipSync(packed).toString(), raw);
  const output = '// Generated by scripts/build-ten-year-voice-catalog.cjs. ' + source.version +
    '\nmodule.exports = function getTenYearVoiceCatalog() {\n  return "' + packed.toString('base64') + '";\n};\n';
  Object.assign(report, { bytes: Buffer.byteLength(raw), packed: packed.length, outputBytes: output.length, sha256: sha(output) });
  assert.notEqual(path.resolve(args.report), path.resolve(args.output));
  atomic(args.report, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ counts: report.counts, sha: report.sha256 }) + '\n');
  assert.ok(!report.counts.missingSkin && !report.counts.renamed && !report.counts.unpaired, '皮肤基线变化，请复核审计后更新');
  if (args.check) assert.equal(sha(fs.readFileSync(args.output, 'utf8').replace(/\r\n/g, '\n')), report.sha256, '台词目录不同步');
  else atomic(args.output, output);
}
module.exports = { project, sourceFrom };
if (require.main === module) main();
