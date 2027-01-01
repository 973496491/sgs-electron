// Deterministic source + validation tests; never contact an upstream or the user's cache.
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto')
const feature=name=>require(process.env.XC_TEN_YEAR_ROOT?
  path.join(process.env.XC_TEN_YEAR_ROOT,'modules/features',name):'../src/features/'+name)
const runtime=name=>require(process.env.XC_TEN_YEAR_ROOT?
  path.join(process.env.XC_TEN_YEAR_ROOT,'modules/runtime',name):'../src/electron/'+name)
const adapter=process.env.XC_TEN_YEAR_ROOT?path.join(process.env.XC_TEN_YEAR_ROOT,'modules/adapters/mobile-skin-assets'):'../src/adapters/mobile-skin-assets'
const fmt=runtime('skin-catalog-format'),{allowed,officialSources}=runtime('skin-catalog-official')
const {parseCloud,loadMobile}=runtime('skin-catalog-mobile')
const {projectTen}=runtime('skin-catalog-ten')
const base=fmt.embedded()
const toBytes=value=>Buffer.from(JSON.stringify(value))
const md5=data=>crypto.createHash('md5').update(data).digest('hex')
const tenVersion='abc:123'
const number='462011',digest='1'.repeat(32),prefix=number+':'+digest
const photo='https://sjwx-oss.sanguosha.cn/skins/image/skins123.jpg'
const galleryRow={id:9876,name:'官方测试皮肤',general:'赵云',inner_banner:photo}
const image=Buffer.from('fixture-data')
const sound='https://sjwx-oss.sanguosha.cn/skins/skins/fixture.wav'
const files=new Set()
let galleryText='首句台词'
const cfg='window.resourceVersion = "123";window.configVersion={"res/config/Config.sgs":"abc"}'
const meta={cloud:{url:'https://mres.sanguosha.cn/update_cloud/public/',md5:digest,version:number}}
async function source(url,limit,remaining,head) {
  assert(allowed(url));files.add(url)
  if(url.endsWith('versionConf.js')) return Buffer.from(cfg)
  if(url.endsWith('cloud.php'))return toBytes(meta)
  if(url.includes('skins/list'))return toBytes({code:0,data:{lists:{last_page:1,data:[
    galleryRow,{...galleryRow,id:9877,general:'未收录的武将'},
    {...galleryRow,id:9878,inner_banner:'https://other.invalid/fake.png'}
  ]}}})
  if(url.endsWith('/9876/detail'))return toBytes({code:0,data:{info:{...galleryRow,
    parts:{龙胆:[{files:sound,txt:galleryText},{txt:'暂无音频'}]}}}})
  if((url===photo || url===sound) && head)return {size:image.length,digest:md5(image)}
  throw Error('unexpected asset '+url)
}
async function run(){
  const update=officialSources(base,Date.now()+30000,source)
  const ten=await update('ten',base.ten,tenVersion)
  assert(ten.unchanged)
  assert.equal(files.size,1)
  const result=await update('mobile',base.mobile,prefix+':previous')
  const mobile=result.data,added=mobile.entries.at(-1)
  assert.equal(added[0],'cloud-gallery-9876')
  assert.equal(added[1],galleryRow.name)
  assert.equal(result.audit.galleryAdded,1)
  assert.deepEqual(added[2],[['赵云','赵云']])
  assert.equal(fmt.validate('mobile',mobile,base.ten).size,2061)
  files.clear()
  assert((await update('mobile',mobile,result.version)).unchanged)
  assert.equal(files.size,5)
  assert(!files.has(sound),'unchanged detail must not touch audio files')
  galleryText='后续补充的台词'
  const voiceOnly=await update('mobile',mobile,result.version)
  assert.equal(voiceOnly.audit.voiceUpdates,1)
  assert.equal(voiceOnly.data.entries.at(-1)[8][0][4][0],galleryText)
  assert.equal(voiceOnly.data.assets.length,mobile.assets.length)
  assert.equal(mobile.entries.at(-1)[8][0][4][0],'首句台词','previous generation remains immutable')
  const assets=require(adapter)({window:{AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{
    assert.equal(url,photo);assert.equal(options.credentials,'omit')
    return new Response(image)
  }},assets:mobile.assets,md5})
  assert.equal(assets.url(added[3]),photo)
  assert(Buffer.from(await assets.read(added[3])).equals(image))
  const owner=feature('mobile-skins')({window:{},catalog:mobile,assets,log(){}})
  assert.equal(owner.urls(owner.byId.get(added[0])).seat,photo)
  const lines=owner.query(added[0],'赵云').lines
  assert.deepEqual(lines.map(l=>l.text),['首句台词','暂无音频'])
  assert.equal(lines[1].clips.length,0)
  assert.equal(owner.audioUrl(lines[0].clips[0][0]),sound)
  const bad=structuredClone(mobile)
  bad.assets.at(-1)[0]='gallery/'+md5(image)+'/../../invalid.jpg'
  assert.throws(()=>fmt.validate('mobile',bad,base.ten),/asset-path/)
  for(const url of ['http://web.sanguosha.com/10/pc/versionConf.js','https://web.sanguosha.com.invalid/10/pc/versionConf.js',
    'https://web.sanguosha.com/10/pc/../file','https://mres.sanguosha.cn/update_cloud/public/cloud_462011.zip?token=x',
    'https://sgsol-1300866055.cos.ap-guangzhou.myqcloud.com/releases/version.json','https://127.0.0.1/']) assert(!allowed(url))
  const failed=officialSources(base,Date.now()+30000,async url=>{
    if(url.endsWith('versionConf.js'))return Buffer.from(cfg)
    if(url.includes('libs/min/resc'))return Buffer.from('unapproved')
    if(url.endsWith('cloud.php'))return toBytes(meta)
    if(url.includes('skins/list'))throw Error('offline')
    return Buffer.from('{}')
  })
  await assert.rejects(failed('ten',base.ten),/reader-version-changed/)
  await assert.rejects(failed('mobile',base.mobile),/cloud-digest/)
  const row='["ui/face/skin/505.png"] = {file="ui/face/skin/'+digest+'.png",code="'+digest+'",size=88},'
  const cloud='return {\nversion = "462011", dic = {\n'+row+'\n}}'
  assert.equal(parseCloud(cloud,number).size,1)
  assert.throws(()=>parseCloud(cloud.replace('size=88','size=-1'),number))
  assert.throws(()=>parseCloud(cloud,'000000'),/cloud-version/)
  const fake={GeneralCards:{Character:[{CharacterId:111,Name:'赵云'}]},GameGeneralConfig:{GeneralConf:[]},
    GameItemConfig:{ItemConf:[]},versions:{},GeneralSkinInfoConfig:{SkinSpineConf:[],SkinConf:[
      {SkinID:11101,SkinGradeType:1,RelationGeneralID:[111],Resource:'11101',ItemName:'新静态*赵云'},
      {SkinID:11102,SkinGradeType:1,RelationGeneralID:[111],ItemName:'缺图*赵云'}]}}
  const projected=projectTen(fake,base.ten)
  assert.equal(projected.data.catalog.skins.length,1)
  assert.equal(projected.audit.noStatic,1)
  assert.deepEqual(projected.data.catalog.skins[0][8],[['赵云','赵云']])
  const skin={SkinID:7111,SkinGradeType:7,ShowFrame:1,Resource:'7111',DynamicDebut:{TopY:80,BottomScale:75}}
  fake.GameItemConfig.ItemConf=[{ItemID:1,SkinID:11101,RelationSkinItemID:2},{ItemID:2,SkinID:7111}]
  fake.GeneralSkinInfoConfig.SkinConf.push(skin)
  const project=()=>projectTen(fake,base.ten).data
  const entry=()=>project().dynamicCatalog[0][9].enter
  assert.deepEqual(entry(),{file:'chuchang.sk',version:'',placement:'near',x:[0,0],y:[80,0],scale:[1,0.75]})
  fake.GeneralSkinInfoConfig.SkinConf[0].IsNewChuChang=1
  assert.equal(entry().placement,'seat')
  skin.IsNoChuChangEffect=1
  assert.equal(entry(),undefined,'no invented default when the dynamic form opts out')
  fake.GeneralSkinInfoConfig.SkinSpineConf=[
    {SkinID:7111,EnterSceneAnimateInfoInGame:[{Index:2,FileName:'wrong'},{Index:1,FileName:'daiji6'}]},
    {SkinID:7111,AwakeType:7,EnterSceneAnimateInfoInGame:[{Index:1,FileName:'awake'}]}]
  assert.deepEqual(entry(),{file:'daiji6.sk',version:'',placement:'frame'})
  assert.deepEqual(project().forms,[])
  fake.GeneralSkinInfoConfig.SkinColorful=[
    {BaseSkinID:11101,ShowIdx:2,ColorFulSkinID:9001,ColorfulTypeName:'冰',IsDynamic:1},
    {BaseSkinID:11101,ShowIdx:2,ColorFulSkinID:1234,BigResource:4321,ColorfulTypeName:'冰'}]
  fake.GeneralSkinInfoConfig.ClientAwakeSkin=[
    {SkinID:7111,Resource:'8008',BigResource:4567,AwakeType:6},
    {SkinID:11101,Resource:'4567',BigResource:4567,AwakeType:6}]
  const forms=project().forms
  assert.deepEqual(forms.map(([parent,row])=>[parent,row[0],row[1]]),[
    [11101,1234,'4321'],[11101,4567,'4567'],['dynamic:7111','dynamic:9001','4321'],
    ['dynamic:7111','dynamic:8008','4567']])
  assert.equal(forms[2][1][9].staticId,1234)
  assert.equal(forms[3][1][9].layers[0].file,'daiji2.sk')
  const unsafe=project()
  fmt.validate('ten',unsafe,base.ten)
  unsafe.dynamicCatalog[0][9].enter.file='../arbitrary.sk'
  assert.throws(()=>fmt.validate('ten',unsafe,base.ten),/dynamic-enter/)
  if(process.argv[2]){
    const {readFileSync}=require('node:fs')
    const read=file=>JSON.parse(readFileSync(path.join(process.argv[2],file+'.json')))
    const input=Object.fromEntries(['GameGeneralConfig','GeneralCards','GameItemConfig','GeneralSkinInfoConfig'].map(k=>[k,read('ten/'+k)]))
    input.versions=read('ten/version')
    const actual=projectTen(input,base.ten).data
    assert.equal(fmt.fingerprint(actual),fmt.fingerprint({catalog:read('built/static'),dynamicCatalog:read('built/dynamic')}))
  }
  process.stdout.write('PASS official source rules, warm cache, mobile gallery, verified media, malformed input, family projection\n')
}
run().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1})

