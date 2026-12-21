// Native self-seat methods + actual picker, avatar callbacks and name controller. No live account.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { setup } = require('./ten-year-native.cjs');
const fixture = require('./fixtures/local-optimization-name.json');
const root = process.env.XC_TEN_YEAR_ROOT;
const source = fs.readFileSync(root ? path.join(root, '三国杀打小抄.js') :
  path.join(__dirname, '../resources/daxiaochao.user.js'), 'utf8');
const createName = new Function('window','laya','Laya','room','appendLocalSkinDebugLine','setTimeout','clearTimeout',
  source.slice(source.indexOf('  const selfGeneralNameVertical ='),source.indexOf('  // BEGIN GENERATED MODULE: sha-count')) +
  'return selfGeneralNameVertical');
const Native = new Function('KOt','sE','class Base {'+fixture.getName+'} return class extends Base {'+
  fixture.getSelfName+fixture.layout+'}')({Soldier:'士兵',NoName:'无名'},{DATA_XINMO:1});
const format = new Function('return ({'+fixture.format+'}).generalNameDesc')();
const plain = text => text.replace(/<[^>]*>/g,'');
const dynamicCatalog = require(root ? path.join(root,'modules/features/ten-year-dynamic-catalog') :
  '../src/features/ten-year-dynamic-catalog')();
const initial = "<font color='#ffcc00'>魔</font>孙权";
function scenario(id, options = {}) {
  const data = new Map([['xcTenYearMergedSkins.v1',JSON.stringify({123:{711:id}})]]);
  const vo = {skinID:22601,generalID:226,SkinSeatUrl:'OL/22601'};
  const window = {}, timers = new Set(), context = {}, room = {}, logs = [];
  let vertical = false, skinName = false;
  const env = setup({data,dynamicCatalog,getSkin:sid=>sid===vo.skinID?vo:null,...options,
    onPortraitChange:()=>window.__xcLocalSkinSwitch.updateName(vertical,skinName,true)});
  const {seat,avatar,ctx,extension,requests} = env;
  window.__xcTenYearNative = extension;
  const card = avatar.generalCard;
  seat.GeneralId = card.CardId = 711;
  seat.General = card;
  card.SpecifyName = initial;
  const text = { style:{wordWrap:false},visible:true,fontSize:18,Txt:initial,PreventLayoutWidthWriteBack:false,
    set GeneralName(v){this.Txt=format(v,this.fontSize);},
    set FontSize(v){this.fontSize=v;this.GeneralName=this.Txt;},
    get wordsNum(){return plain(this.Txt).length;},
    get contextWidth(){return this.style.wordWrap ? 18 : 18*this.wordsNum;},
    get contextHeight(){return this.style.wordWrap ? this.wordsNum*18 : 18;},
    size(width,height){Object.assign(this,{width,height});},layout(){} };
  const render={localToGlobal:p=>p,globalToLocal:p=>p};
  const image=(x,y,width,height)=>({x,y,width,height,textureWidth:width,textureHeight:height,render,
    texture:{width,height},renderScaleX:1,renderScaleY:1,get renderX(){return this.x;},get renderY(){return this.y;},
    size(w,h){this.width=w;this.height=h;},posInteger(x,y){this.x=x;this.y=y;}});
  const ui=Object.assign(new Native(),{seat,generalNameTxt:text,countryBg:image(0,0,87,21),countryName:image(-5,-6,28,29),
    countryNameRes:'wu',bgResBase:'general_name_bg_{0}_s',renderX:0,renderY:0,seatScaleX:1,seatScaleY:1,
    getGeneralLeading(){return 0;},clear(){this.generalNameTxt=null;return 42;},UpdateCountryTex(){}});
  const power={x:9,y:8.5,parent:render,pos(x,y){Object.assign(this,{x,y});}};
  const seatUI=ctx.scene.SelfSeatUi={seat,seatAvatar:avatar,CountryUI:ui,powerIconEff:power,
    otherTopManager:{selfCover:{renderX:52}},updatePowerIconPos(){power.pos(9,8.5);}};
  const Laya={Point:class{constructor(x,y){Object.assign(this,{x,y});}},
    loader:{getRes:key=>key==='seat/general_name_bg_wu.png'?{width:24,height:90}:null}};
  const laya={gamescene:ctx.scene,class:()=>context};
  const name=createName(window,laya,Laya,room,msg=>logs.push(msg),fn=>{timers.add(fn);return fn;},id=>timers.delete(id));
  function configure(v,n) {vertical=v;skinName=n;name.configure(v,n);}
  function check(expected,v) {
    assert.equal(plain(text.Txt),expected,logs.join(','));
    assert.equal(text.style.wordWrap,v);
    assert.equal(ui.countryBg.texture.width,v?24:87);
    assert.equal(power.x,v?52:9);
    assert.equal(card.SpecifyName,initial);
  }
  extension.onSeatReady();
  return {env,requests,seat,seatUI,avatar,ui,text,card,check,name,configure,timers,room,context,laya,vo};
}
async function run() {
  for(const id of ['1220101','dynamic:7220101']){
    const {env,requests,seat,seatUI,avatar,ui,text,card,check,name,configure,timers,room,context,laya}=scenario(id);
    configure(false,true);check('魔孙权',false);
    requests.at(-1).resolve();check('威孙权',false);
    assert.equal(text.Txt,"<font color='#ffcc00'>威</font>孙权");
    const count=requests.length;
    for (let mask=0;mask<16;mask++) {
      const v=!!(mask&8 && mask&2), n=!!(mask&8 && mask&4 && mask&1);
      configure(v,n);check(n?'威孙权':'魔孙权',v);
      ui.layoutGeneralName();seatUI.updatePowerIconPos();check(n?'威孙权':'魔孙权',v);
    }
    assert.equal(requests.length,count);
    for (const [object,field,value] of [[seat,'GeneralNameOverride','替身'],[card,'IsShibing',true],
      [seat,'GetStateValue',()=>2],[seat,'IsNameless',true],[seat,'General2Id',5],[text,'visible',false]]) {
      const before=object[field];object[field]=value;
      ui.layoutGeneralName();check(plain(ui.getGeneralName(card)),true);
      object[field]=before;text.GeneralName=ui.getGeneralName(card);ui.layoutGeneralName();check('威孙权',true);
    }
    for (const [object,field,value] of [[room,'isGuoZhan',true],[room,'isRoguelike1v1',true],
      [context,'IsMatchOB',true],[context,'IsViewer',true],[context,'IsViewerOrReplay',()=>true],
      [ui,'generalFuNameTxt',{}],[seat,'IsSelf',false],[laya.gamescene,'IsReplay',true]]) {
      object[field]=value;name.configure(true,true,true);check('魔孙权',false);
      delete object[field];name.configure(true,true,true);check('威孙权',true);
    }
    text.GeneralName='匿名';ui.layoutGeneralName();check('匿名',true);
    text.GeneralName=initial;ui.layoutGeneralName();check('威孙权',true);
    assert.equal(env.extension.portraitSource(env.other),null);
    avatar.skinTex.texture=null;ui.layoutGeneralName();check('魔孙权',true);
    const wrapper=ui.layoutGeneralName, later=ui.layoutGeneralName=function(){return wrapper.apply(this,arguments);};
    name.reset();assert.equal(ui.layoutGeneralName,later);
    name.request();const old=[...timers][0];name.dispose();old();check('魔孙权',false);
    assert.equal(timers.size,0);
    env.extension.detach();
  }
  const ol=scenario(null), {avatar,vo,env,check,configure,requests}=ol;
  avatar.skinItemID=vo.skinID;avatar.skinBaseVO=vo;avatar.skinTex.texture={url:vo.SkinSeatUrl};
  configure(false,true);check('神孙权',false);
  avatar.skinBaseVO={...vo};ol.ui.layoutGeneralName();check('魔孙权',false);
  avatar.skinBaseVO=vo;avatar.skinTex.texture.url='OL/wrong';ol.ui.layoutGeneralName();check('魔孙权',false);
  avatar.loadSkin(vo.SkinSeatUrl,vo);
  const older=requests.at(-1);
  avatar.loadSkin(vo.SkinSeatUrl,vo);const latest=requests.at(-1);
  older.resolve();check('魔孙权',false);latest.resolve();check('神孙权',false);
  older.fail();check('神孙权',false);
  avatar.SetSkin(0);check('魔孙权',false);requests.at(-1).resolve();check('魔孙权',false);
  const rejected=scenario('1220101',{loadImage:async()=>{throw Error('decode');}});
  rejected.configure(true,true);rejected.requests.at(-1).resolve();rejected.check('威孙权',true);
  const {view}=rejected.env.open(711);
  rejected.env.h.tabs.selectTab('peer:226');
  const other=view.itemList.find(i=>i.skinData?.__xcTenYearEntry);
  assert.ok(other);await other.click();rejected.check('威孙权',true);
  rejected.avatar.loadSkin('OL/native');rejected.requests.at(-1).fail();rejected.check('魔孙权',true);
  assert.equal(rejected.ui.clear(),42);rejected.name.dispose();assert.equal(rejected.timers.size,0);
  env.extension.detach();rejected.env.extension.detach();
  process.stdout.write('PASS self name, native layout and power, 16 states, OL, static, dynamic, special names, stale loads and cleanup\n');
}
run().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
