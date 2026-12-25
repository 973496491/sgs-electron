// Runtime equivalent of the two maintenance generators. OL identities and aliases
// are already shipped in the built-in table; no character.json is needed here.
'use strict'
const {prefixes}=require('./skin-catalog-seed.json')
const name=value=>typeof value==='string'?value.replace(/&/g,'').trim():''
const by=(rows,key)=>new Map(rows.map(row=>[row[key],row]))
const cmp=(a,b)=>a<b?-1:a>b?1:0
const comparePair=(a,b)=>cmp(a[0],b[0]) || cmp(a[1],b[1])
function addPair(map,pair) {map.set(JSON.stringify(pair),pair)}
// Shared by the embedded generator, Electron and browser worker. Only base forms
// are worn here. The enter clip is optional and never part of idle validation.
function addEntrances(rows,config,versions) {
  const skins=by(config.SkinConf,'SkinID')
  const baseSpine=by(config.SkinSpineConf.filter(s=>!s.AwakeType),'SkinID')
  const number=(n,fallback=0)=>Number.isFinite(Number(n)) ? Number(n) : fallback
  for (const row of rows) {
    const spec=row[9], skin=skins.get(spec.id), still=skins.get(spec.staticId)
    const frame=baseSpine.get(spec.id)?.EnterSceneAnimateInfoInGame?.find(item=>item.Index===1)
    if (!skin || (!frame && skin.IsNoChuChangEffect)) continue
    let file=frame ? frame.FileName : 'chuchang'
    if (typeof file!=='string') continue
    if (/^[\w-]+$/.test(file)) file+='.sk'
    if (!/^[\w-]+\.sk$/.test(file)) continue
    const placement=frame?'frame':skin.IsNewChuChang || still?.IsNewChuChang?'seat':'near'
    const version=versions['res/assets/runtime/general/big/dynamic/'+spec.resource+'/'+file] || ''
    const enter=spec.enter={file,version,placement}
    if (placement==='near') {
      const d=skin.DynamicDebut || {}
      enter.x=[number(d.LeftX),number(d.RightX)]
      enter.y=[number(d.TopY),number(d.BottomY)]
      enter.scale=[d.TopScale,d.BottomScale].map(n=>number(n)>0?number(n)/100:1)
    }
  }
}
function projectTen(source,base) {
  const {generals,familyAliases}=base.catalog
  const families=new Set(generals.map(row=>row[1]))
  const labels=new Map(generals.map(row=>[row[2],row[1]]))
  const characters=by(source.GeneralCards.Character,'CharacterId')
  const official=by(source.GameGeneralConfig.GeneralConf,'GeneralID')
  const direct=label=>labels.get(label) || (families.has(familyAliases[label] || label)?familyAliases[label] || label:null)
  const tokens=new Set(prefixes)
  for (const [id,row] of characters) {
    const parent=official.get(id) || {}, basic=name(parent.GeneralName), display=name(row.ai)+name(row.Name)
    if (basic && direct(basic) && row.exType>0 && row.exType===parent.ExType &&
        display.endsWith(basic) && display.length>basic.length) tokens.add(display.slice(0,-basic.length))
  }
  const sorted=[...tokens].sort((a,b)=>b.length-a.length || cmp(a,b))
  function match(label) {
    const found=direct(label)
    if(found)return found
    for(const prefix of sorted) if(label.startsWith(prefix)) {
      const family=direct(label.slice(prefix.length))
      if(family)return family
    }
  }
  const roles=new Map(),pages=new Map()
  const audit={missingName:0,unmatched:0,noPage:0,noStatic:0}
  for(const id of [...new Set([...characters.keys(),...official.keys()])].sort((a,b)=>a-b)) {
    if(!Number.isSafeInteger(id) || id<=0)continue
    const row=characters.get(id)||{}, general=official.get(id)||{}, raw=name(row.Name)
    const display=raw?name(row.ai)+raw:name(general.GeneralName)
    if(!display){audit.missingName++;continue}
    let family=match(display)||match(name(general.GeneralName)||raw), parent=general.BaseGeneralID
    const seen=new Set()
    while(!family && parent && !seen.has(parent)) {
      seen.add(parent)
      const p=official.get(parent)||{}
      family=roles.get(parent)?.[0] || match(name(p.GeneralName)) || match(name(characters.get(parent)?.Name))
      parent=p.BaseGeneralID
    }
    if(!family){audit.unmatched++;continue}
    roles.set(id,[family,display])
    addPair(pages,[family,display])
  }
  const {SkinConf,SkinSpineConf}=source.GeneralSkinInfoConfig
  const versions=source.versions, animated=new Set([7,8,10]), skins=[]
  for(const r of SkinConf) {
    if(animated.has(r.SkinGradeType))continue
    const associations=new Map()
    for(const id of r.RelationGeneralID || []) if(roles.has(id))addPair(associations,roles.get(id))
    if(!associations.size) {
      const hint=name(r.ItemName).split('*').pop(),family=match(hint)
      if(family)addPair(associations,[family,hint])
    }
    if(!associations.size){audit.noPage++;continue}
    const resource=String(r.Resource || '').trim(), title=name(r.ItemName).split('*')[0]
    if(!resource || !title){audit.noStatic++;continue}
    const place=kind=>versions['res/assets/runtime/general/'+kind+'/static/'+resource+'.png'] || ''
    const links=[...associations.values()].sort(comparePair)
    for(const pair of links)addPair(pages,pair)
    skins.push([r.SkinID,resource,r.ItemName.split('*')[0],r.SkinGradeType,r.Painter || '',
      Number(!!r.IsBanner),place('big'),place('seat'),links])
  }
  skins.sort((a,b)=>a[0]-b[0])
  const item=by(source.GameItemConfig.ItemConf,'ItemID'), all=by(SkinConf,'SkinID'), spine=by(SkinSpineConf,'SkinID')
  const still=new Map(skins.map(r=>[r[0],r])), dynamicCatalog=[], used=new Set()
  for(const it of source.GameItemConfig.ItemConf) {
    if(it.IsLimit || !still.has(it.SkinID) || !it.RelationSkinItemID)continue
    const r=all.get(item.get(it.RelationSkinItemID)?.SkinID)
    if(!r || !animated.has(r.SkinGradeType) || used.has(r.SkinID))continue
    const resource=String(r.Resource || ''), prefix='res/assets/runtime/general/big/dynamic/'+resource+'/'
    const pair=key=>[key+'.sk',key+'.png'].every(file=>Object.prototype.hasOwnProperty.call(versions,prefix+file))
    let mode, layers
    if(pair('daiji')) {
      mode='big'
      layers=['beijing','daiji','qianjing'].filter(pair).map(key=>({file:key+'.sk',version:versions[prefix+key+'.sk']}))
    } else if(r.ShowFrame) {
      const infos=spine.get(r.SkinID)?.SmallStandByAnimateInfos || []
      let file=infos.slice().sort((a,b)=>(a.Index||0)-(b.Index||0))[0]?.FileName || 'daiji2'
      if(!file.includes('.'))file+='.sk'
      if(!file.endsWith('.sk'))continue
      mode='seat'
      layers=[{file,version:versions[prefix+file] || '',animationIndex:0}]
    } else continue
    const row=still.get(it.SkinID).slice()
    row[0]='dynamic:'+r.SkinID
    row[2]='动态·'+row[2]
    row.push({id:r.SkinID,resource,layers,staticId:it.SkinID,mode})
    used.add(r.SkinID)
    dynamicCatalog.push(row)
  }
  dynamicCatalog.sort((a,b)=>a[9].id-b[9].id)
  addEntrances(dynamicCatalog,source.GeneralSkinInfoConfig,versions)
  return {data:{catalog:{generals,skins,versions:[...pages.values()].sort(comparePair),familyAliases},dynamicCatalog},audit}
}
module.exports={projectTen,addEntrances}

