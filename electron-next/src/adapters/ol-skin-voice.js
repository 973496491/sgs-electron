// Project only spoken hero lines. Never keep the complete sound configuration.
module.exports = function buildOlSkinVoice(root) {
  if (!Array.isArray(root?.heromusic)) return null;
  const fields = new Map((root.abbreviation?.field || root.abbreviation || []).map(f=>[f.Long,f.Short]));
  const index = new Map();
  const name = v=>String(v || '').normalize('NFKC').trim();
  for (const row of root.heromusic) {
    const field = key=>row[key] ?? row[fields.get(key)];
    const files = Array.from({length:6},(_,i)=>field('resources'+(i+1)))
      .filter(path=>typeof path==='string' && /^[\w-]+(?:\/[\w-]+)*$/.test(path))
      .map(path=>'ol/'+path+'.mp3');
    if (!files.length) continue;
    const line = {files,dead:Number(field('key'))===1,name:name(field('name')),
      ids:String(field('skillID')||'').split(',').map(Number).filter(id=>id>0)};
    for (const gid of String(field('CardID')).split(',').map(Number)) {
      for (const id of String(field('skinID')||-1).split(';').map(Number)) {
        const key = [gid,id,Number(field('SkinStyle'))||0].join('/');
        if (!index.has(key)) index.set(key,[]);
        index.get(key).push(line);
      }
    }
  }
  return function lines(gid,source,id,style,skills) {
    const result = new Map();
    if (id===-2 && !index.has([source,-2,0].join('/'))) id=-1;
    const rows = (index.get([source,id,style].join('/')) || index.get([source,id,0].join('/')) || [])
      .concat(source===gid ? [] : index.get([gid,id,style].join('/')) || index.get([gid,id,0].join('/')) || []);
    const death = rows.find(r=>r.dead);
    if (death) result.set('dead',death.files);
    const candidates = [...new Set(rows.filter(r=>r.ids.length && !r.dead))];
    for (const skill of skills || []) {
      let line = candidates.find(r=>r.ids.includes(skill.id));
      if (!line && name(skill.name)) {
        const same = candidates.filter(r=>r.name===name(skill.name));
        if (same.length===1) line=same[0];
      }
      if (!line) continue;
      result.set('skill:'+skill.id,line.files);
      result.set('hurt:'+skill.id,[line.files[1] || line.files[0]]);
    }
    return result;
  };
};
