// The generated payload is never loaded when the player only changes skins.
module.exports = function createTenYearVoiceLibrary({ window, getData, mobile }) {
  let pending, installed;
  function install(packet) {
    if (!packet?.version || typeof packet.packed!=='string' || !packet.packed) throw Error('台词更新缺少数据');
    installed=packet;
    pending=null;
  }
  async function unpack(packet) {
    const raw = window.atob(packet ? packet.packed : getData());
    const bytes = new Uint8Array(raw.length);
    for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    const stream = new window.Blob([bytes]).stream().pipeThrough(new window.DecompressionStream('gzip'));
    const data = await new window.Response(stream).json();
    if ((packet && data?.version !== packet.version) || data?.schema !== 1 || !data.records || !data.owners || !data.titles || !data.fallback ||
        !Array.isArray(data.files) || !Array.isArray(data.texts)) throw Error('台词目录格式错误');
    return data;
  }
  async function load() {
    // An earlier decompression may settle after a catalog switch. Neither its
    // result nor its failure belongs to the new generation.
    for (;;) {
      if (!pending) pending=unpack(installed);
      const reading=pending;
      try {
        const data=await reading;
        if (pending===reading) return data;
      } catch (error) {
        if (pending!==reading) continue;
        pending=null;
        throw error;
      }
    }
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
  return { query, install };
};
