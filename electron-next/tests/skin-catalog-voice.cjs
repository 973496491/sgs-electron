// Skin and voice revisions must change together, including pending reads and worn choices.
const assert=require('node:assert/strict'),z=require('node:zlib'),fs=require('node:fs'),path=require('node:path')
const root=process.env.XC_TEN_YEAR_ROOT
const mod=name=>require(root?path.join(root,'modules/features',name):'../src/features/'+name)
const runtime=name=>require(root?path.join(root,'modules/runtime',name):'../src/electron/'+name)
const {withVoices,validateVoice}=runtime('skin-catalog-voice')
const create=mod('ten-year-voice-library'), getData=mod('ten-year-voice-catalog')
const pack=voice=>({version:voice.version,packed:z.gzipSync(JSON.stringify(voice)).toString('base64')})
const sourceKey='dynamic:8256101', page='冥赵云'
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function testCatalog(children=false){
  const links=[['赵云',page]]
  const still=[[1256101,'1256101','经典形象',1,'',0,'','',links],[6256101,'6256101','镇狱冥王',6,'',0,'','',links]]
  const dynamic=[sourceKey,'6256101','动态·镇狱冥王',6,'',0,'','',links,{id:8256101,staticId:6256101}]
  const ids=[1256101,6256101,8256101]
  const source={version:'abcd:1234',versions:{},textures:{},resources:{resources:[]},
    GameItemConfig:{ItemConf:[{ItemID:1,SkinID:6256101,RelationSkinItemID:2},{ItemID:2,SkinID:8256101}]},
    GameGeneralConfig:{GeneralConf:[{GeneralID:2561,GeneralName:'赵云'}]},
    GeneralCards:{Character:[{CharacterId:2561,Name:page}]},
    Skills:{SpellDesc:[{SpellId:2883,Name:'惩魄'},{SpellId:2884,Name:'冥袭'},{SpellId:2885,Name:'黯击'}]},
    GeneralSkinInfoConfig:{
      SkinConf:ids.map((SkinID,i)=>({SkinID,RelationGeneralID:[2561],ItemName:(i?'镇狱冥王':'经典形象')+'*'+page})),
      ClientAwakeSkin:[],DialogConf:ids.flatMap((SkinID,i)=>[2883,2884,2885,-1].map((SkillID,j)=>({
        ConfID:i*4+j,GeneralID:[2561],SkillID,SkinID,SkillPath:'voice'+i,
        Dialog1:'测试甲',Effect1:['line'+j+'a'],...j===3?{}:{Dialog2:'测试乙',Effect2:['line'+j+'b']}
      })))
    }}
  if(children==='awake'){
    source.GeneralSkinInfoConfig.ClientAwakeSkin=[{SkinID:8256101,Resource:'99001',AwakeType:6}]
    source.GeneralSkinInfoConfig.DialogConf.push({ConfID:56,GeneralID:[2561],SkillID:2883,SkinID:8256101,
      AwakeType:6,SkillPath:'awakened',Dialog1:'觉醒',Effect1:['skill']})
    const forms=[[sourceKey,['dynamic:99001','6256101','觉醒',6,'',0,'','',links,
      {id:99001,resource:'99001',staticId:6256101}]]]
    return withVoices(source,{forms,catalog:{skins:still,versions:links},dynamicCatalog:[dynamic]})
  }
  if(children){
    const forms=[[6256101,[6256102,'6256102','镇狱冥王·雷',6,'',0,'','',links]],
      [sourceKey,['dynamic:8256102','6256102','动态·镇狱冥王·雷',6,'',0,'','',links,{id:8256102,staticId:6256102}]]]
    source.GeneralSkinInfoConfig.DialogConf.push({ConfID:55,GeneralID:[2561],SkillID:2883,SkinID:6256102,
      SkillPath:'thunder',Dialog1:'雷',Effect1:['first']})
    return withVoices(source,{forms,catalog:{skins:still,versions:links},dynamicCatalog:[dynamic]})
  }
  return withVoices(source,{catalog:{skins:still,versions:links},dynamicCatalog:[dynamic]})
}
function readCatalog(){
  if(!process.env.XC_TEST_CATALOG_CACHE)return testCatalog()
  const dir=process.env.XC_TEST_CATALOG_CACHE
  const meta=JSON.parse(fs.readFileSync(path.join(dir,'ten.json'))).records[0]
  assert.equal(meta.origin,'official-v2')
  const result=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(dir,meta.sha256+'.json.gz'))))
  validateVoice(result,meta.version)
  return result
}
async function run(){
  const children=testCatalog(true)
  validateVoice(children,children.voice.version)
  const queryForms=create({window:globalThis,voiceParent:()=>sourceKey})
  queryForms.install(pack(children.voice))
  const thunder=await queryForms.query('dynamic:8256102',page)
  assert.deepEqual(thunder.lines.map(l=>l.clips[0][0]),['thunder/first.mp3'])
  const awake=testCatalog('awake')
  validateVoice(awake,awake.voice.version)
  queryForms.install(pack(awake.voice))
  const selected=await queryForms.query('dynamic:99001',page)
  assert.equal(selected.selectedForm,6)
  assert.deepEqual(selected.lines.map(l=>[l.form,l.clips[0][0]]),[[6,'awakened/skill.mp3']])
  assert.equal((await queryForms.query(sourceKey,page)).lines.length,7)
  const data=readCatalog(),v=data.voice,packet=pack(v)
  validateVoice(data,v.version)
  assert.throws(()=>validateVoice(data,'wrong'),/voice-version/)
  const broken=structuredClone(data)
  delete broken.voice.records[1256101]
  assert.throws(()=>validateVoice(broken,v.version),/voice-count/)
  assert.throws(()=>validateVoice({...data,voice:null},v.version),/voice-version/)
  broken.voice.records[1256101]=v.records[1256101]
  broken.voice.fallback[8256101]=5
  assert.throws(()=>validateVoice(broken,v.version),/voice-pair/)
  const lib=create({window:globalThis,getData})
  const stale=lib.query(sourceKey,page)
  lib.install(packet)
  assert.equal((await stale).lines.length,7)
  assert.equal((await lib.query(sourceKey,'闪赵云')).lines.length,0)
  for(const key of ['1256101','6256101',sourceKey]){
    const {lines,version}=await lib.query(key,page)
    assert.equal(version,v.version)
    assert.deepEqual(lines.map(l=>l.title),['惩魄','惩魄','冥袭','冥袭','黯击','黯击','阵亡'])
    assert(lines.every(l=>l.text && l.clips.length))
  }
  const owner={CardId:688},seat={IsSelf:true,General:owner,GeneralId:688}
  const ctx={account:'abc',scene:{},selfSeat:seat}
  const prefs=new Map([['xcTenYearMergedSkins.v1',JSON.stringify({abc:{688:sourceKey}})]])
  const storage={getItem:k=>prefs.get(k),setItem:(k,value)=>prefs.set(k,value)}
  const current=create({window:globalThis,getData})
  const native=mod('ten-year-native')({window:{},storage,getContext:()=>ctx,getAvatars:()=>[],
    catalog:mod('ten-year-static-catalog')(),dynamicCatalog:mod('ten-year-dynamic-catalog')(),
    installVoiceCatalog:payload=>current.install(payload)})
  const skills=[{id:101,name:'惩魄'}]
  let play,attaches=0
  const bindings=mod('ten-year-voice-bindings')({library:current,window:{localStorage:storage,AbortController,
    setInterval:()=>1,clearInterval(){},setTimeout,clearTimeout},getContext:()=>ctx,getSkills:()=>skills,
    manager:()=>({}),skins:native,log(){},random:()=>0,client:{load:async f=>f,
      attach(s,resolve){attaches++;play=()=>resolve({owner,gid:688,target:'skill:101'});return ()=>{}}}})
  native.attach();bindings.attach()
  const patch={versions:v.versions||data.catalog.versions,rows:[...data.catalog.skins,...data.dynamicCatalog],remove:[],voice:packet}
  native.updateCatalog({ten:patch})
  for(let i=0;i<100&&!play?.();i++)await delay(10)
  assert(play(),'an already worn missing source must preload as soon as the paired update arrives')
  assert.equal(prefs.size,1)
  const old=await current.query(sourceKey,page)
  const editor=bindings.editor(688,sourceKey,page,old), target=editor.options.find(o=>o.id==='skill:101')
  const line=old.lines[1],file=line.clips[0]
  editor.toggle(line,file,target)
  const before=prefs.get('xcTenYearVoiceBindings.v2')
  const updated=structuredClone(v)
  updated.version='bada:2233'
  updated.records[8256101][0][0]+=50000
  const count=attaches
  native.updateCatalog({ten:{...patch,rows:[],voice:pack(updated)}})
  assert(attaches>count)
  const fresh=await current.query(sourceKey,page)
  const newer=bindings.editor(688,sourceKey,page,fresh)
  assert.equal(newer.bound(fresh.lines[1],file,target),true)
  assert.equal(prefs.get('xcTenYearVoiceBindings.v2'),before)
  for(let i=0;i<100&&play()!==file[0];i++)await delay(10)
  assert.equal(play(),file[0])
  newer.toggle(fresh.lines[1],file,target)
  assert(!newer.current().manual[target.id])
  bindings.detach();native.detach()
  process.stdout.write('PASS paired catalog, mixed-version rejection, lazy cache race, 688/2561 queries, preload and manual binding continuity\n')
}
module.exports={readCatalog,pack}
if(require.main===module)run().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1})

