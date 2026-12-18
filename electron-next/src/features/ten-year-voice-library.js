// The generated payload is never loaded when the player only changes skins.
module.exports = function createTenYearVoiceLibrary({ window, getData, mobile }) {
  let pending;
  async function unpack() {
    const bytes = Uint8Array.from(window.atob(getData()), c => c.charCodeAt(0));
    const stream = new window.Blob([bytes]).stream().pipeThrough(new window.DecompressionStream('gzip'));
    const data = await new window.Response(stream).json();
    if (data?.schema !== 1 || !data.records || !data.owners || !data.titles || !data.fallback ||
        !Array.isArray(data.files) || !Array.isArray(data.texts)) throw Error('台词目录格式错误');
    return data;
  }
  function load() {
    if (!pending) pending = unpack().catch(error => { pending = null; throw error; });
    return pending;
  }

  async function query(key, label) {
    if (mobile && String(key).startsWith('cloud-')) return mobile.query(key,label);
    const match = /^(dynamic:)?([1-9]\d*)$/.exec(key);
    if (!match || !label) throw Error('皮肤来源或版本缺失');
    const data = await load();
    const id = Number(match[2]), other = match[1] && data.fallback[id];
    const found = [], occupied = new Set();
    let unresolved = false;
    function collect(source, fallback) {
      for (const [conf, refs, skill, form, slots] of data.records[source] || []) {
        for (const [owner, related] of refs) {
          if (!related || !data.owners[owner]) { unresolved = true; continue; }
          if (data.owners[owner] !== label) continue;
          const group = owner + '/' + skill + '/' + form;
          if (fallback && occupied.has(group)) continue;
          if (!fallback) occupied.add(group);
          for (const [slot, text, files] of slots) {
            const clips = files.map(i => data.files[i]).filter(file =>
              file && /^[\w-]+\/[\w-]+\.(mp3|wav|ogg)$/.test(file[0]));
            found.push({ source, conf, owner, skill, form, slot, fallback, clips,
              title: data.titles[skill], text: text < 0 ? '' : data.texts[text] });
          }
        }
      }
    }
    collect(id, false);
    if (other) collect(other, true);
    // Some game modes point to identical lines under a second character ID.
    // Collapse only completely identical display rows, retaining the original references.
    const unique = new Map();
    for (const row of found) {
      const signature = JSON.stringify([row.skill, row.form, row.slot, row.text, row.clips, row.source]);
      if (!unique.has(signature)) unique.set(signature, { ...row, refs: [] });
      unique.get(signature).refs.push([row.owner, row.conf]);
    }
    const lines = [...unique.values()].sort((a, b) => a.form - b.form ||
      Number(a.skill === -1) - Number(b.skill === -1) || a.skill - b.skill || a.conf - b.conf || a.slot - b.slot);
    const hasRows = !!(data.records[id]?.length || (other && data.records[other]?.length));
    return { lines, unresolved: unresolved || (hasRows && !lines.length), version: data.version };
  }
  return { query };
};
