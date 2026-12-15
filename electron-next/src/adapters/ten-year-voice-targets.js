// Capture the live OL ids from the same decoded tables as spellDict/generalDict.
// Do not keep the raw tables or assume that ten-year spell ids are OL ids.
module.exports = function buildTenYearVoiceTargets(characters, spells) {
  const result = Object.create(null);
  const fields = table => new Map((table?.abbreviation?.field || []).map(f => [f.Long, f.Short]));
  const char = fields(characters), spell = fields(spells);
  const columns = Array.from({length:6}, (_,i) => char.get('spellId' + (i+1)) || 'jklmno'[i]);
  const byId = new Map();
  for (const row of spells?.GameSpells?.spell || []) {
    const id = Number(row[spell.get('id') || 'a']);
    const name = row[spell.get('name') || 'c'];
    if (id > 0 && name) byId.set(id, {name, derives: String(row[spell.get('DeriveSkills') || 'm'] || '').split(',').map(Number)});
  }
  for (const row of characters?.GameCharacters?.character || []) {
    const gid = Number(row[char.get('id') || 'a']);
    if (!gid) continue;
    const base = new Set(columns.map(key => Number(row[key])).filter(id => id > 0));
    const all = new Set(base), targets = [];
    for (const id of all) {
      const current = byId.get(id);
      if (!current) continue;
      targets.push({id,name:current.name,derived:!base.has(id)});
      for (const child of current.derives) if (child > 0) all.add(child);
    }
    result[gid] = targets;
  }
  return result;
};
