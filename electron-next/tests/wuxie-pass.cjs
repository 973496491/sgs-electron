const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { connectWuxie } = require('../src/electron/wuxie-coordinator')
const createClient = require('../src/adapters/wuxie-client')
const createButtons = require('../src/adapters/wuxie-buttons')
const createFeature = require('../src/features/wuxie-pass')
const channel = 'xc:wuxie:v1'
let count=0
function check(name, fn) {
  fn()
  count++
  process.stdout.write('PASS '+name+'\n')
}
function setup() {
  let time=0, focus=0
  const ipcMain = new EventEmitter(), profile = {}, origin='https://web.sanguosha.com/220/h5_2/index.php'
  const contents = session => Object.assign(new EventEmitter(), {session, url:origin, isDestroyed:()=>false,
    getURL(){return this.url}, getType:()=> 'webview', send(_, type, data) { this.events.push({type,data}) }, events:[]})
  const host = contents({}), a = contents(host.session), b = contents(profile)
  a.hostWebContents = host
  const win=(page,index)=>({webContents:page,isDestroyed:()=>false,isVisible:()=>true,isMinimized:()=>false,isFocused:()=>index===focus})
  const dispose=connectWuxie({ipcMain,owner:win(host,0),win:win(b,1),profile,now:()=>time})
  const update=(sender,patch={})=>ipcMain.emit(channel,{sender},'state',patch===null?null:{
    room:'111',game:'game-1',epoch:sender===a?'first':'other',seat:sender===a?0:1,
    roster:['1001','2002'],prompt:sender===a?7:9,...patch
  })
  const link=p=>p.events.filter(e=>e.type==='link').at(-1)?.data
  const passes=p=>p.events.filter(e=>e.type==='pass').length
  const click=(sender,value=link(sender))=>ipcMain.emit(channel,{sender},'pass',value)
  update(a)
  return {a,b,link,passes,click,update,dispose,ipcMain,focus:i=>{focus=i},expire:()=>{time+=1900}}
}
for(const [name,patch] of Object.entries({
  'different room':{room:'222'}, 'different battle':{game:'game-2'}, 'different roster':{roster:['303','2002']},
  'same seat':{seat:0}, 'same account':{roster:['1001','1001']}, 'empty room':{room:''}, 'invalid seat':{seat:44}
})) check(name,()=>{
  const x=setup()
  assert(!x.link(x.a))
  x.update(x.b,patch)
  assert(!x.link(x.a))
  x.dispose()
})
check('same room without optional game id requires two-way seat identity',()=>{
  const x=setup()
  x.update(x.b,{game:''})
  assert(x.link(x.b).revision>0)
  x.update(x.a,{roster:['1001','']})
  assert.equal(x.link(x.b).revision,0)
  x.dispose()
})
check('foreground only, repeated requests deduplicated, separate target prompts',()=>{
  const x=setup()
  x.update(x.b)
  x.click(x.b)
  assert.equal(x.passes(x.b),0)
  x.click(x.a);x.click(x.a)
  assert.equal(x.passes(x.b),1)
  assert.equal(x.passes(x.a),1)
  assert.equal(x.b.events.at(-1).data.prompt,9)
  x.dispose()
  assert.equal(x.ipcMain.listenerCount(channel),0)
  assert.equal(x.a.listenerCount('did-start-navigation'),0)
})
check('cannot cancel a prompt from a source with no current cancel button',()=>{
  const x=setup()
  x.update(x.b,{prompt:0})
  x.focus(1);x.click(x.b)
  assert.equal(x.passes(x.a),0)
  x.focus(0);x.click(x.a)
  assert.equal(x.passes(x.a),1)
  assert.equal(x.passes(x.b),0)
  x.dispose()
})
for(const [name,change] of Object.entries({
  'page navigated':x=>x.b.emit('did-start-navigation',{},'',false,true),
  'peer destroyed':x=>x.b.emit('destroyed'), 'peer expired':x=>x.expire(),
  'peer cleared':x=>x.update(x.b,null), 'replacement prompt':x=>x.update(x.b,{prompt:10}),
  'reconnect':x=>x.update(x.b,{epoch:'new'}), 'login page':x=>{x.b.url='https://web.sanguosha.com/login/air/client/h5/index'}
})) check('drop stale command: '+name,()=>{
  const x=setup()
  x.update(x.b)
  const old=x.link(x.a)
  change(x)
  x.click(x.a,old)
  assert.equal(x.passes(x.a)+x.passes(x.b),0)
  x.dispose()
})

class Sprite extends EventEmitter {
  constructor(){super(); this.graphics={drawRect(){}};this.children=[];this.visible=true}
  size(w,h){this.width=w; this.height=h}
  pos(x,y){this.x=x;this.y=y}
  addChild(child){this.children.push(child); child.parent=this}
  removeSelf(){this.parent.children=this.parent.children.filter(c=>c!==this)}
  destroy(){this.destroyed=true}
  on(k,owner,fn){this.fire=()=>fn({stopPropagation(){}})}
  off(){this.fire=null}
}
class NativeButton extends Sprite {
  constructor(){super();this.enabled=true;this.InitSkin('selfSeatOkBtn_normal','selfSeatOkBtn_over','selfSeatOkBtn_down','selfSeatOkBtn_disabled')}
  InitSkin(...skins){this.skins=skins}
}
function renderer() {
  const seat={Index:1,IsSelf:true,PlayerInfo:{ClientId:202}}
  const manager={SelfSeat:seat,Seats:[{Index:0,PlayerInfo:{ClientId:101}},seat]}
  const bar=new Sprite(), hits=[], events=new EventEmitter()
  const flat=(name,x)=>Object.assign(new NativeButton(),{name,x,y:40,width:100,height:36,render:bar})
  const ok=flat('btnOK',40),cancel=flat('btnCancel',230),ignore=flat('btnIgnoreWuxie',350)
  ok.enabled=false
  Object.assign(bar,{btns:[ok,cancel,ignore],resultFuncs:[()=>{}],Button_Click:button=>hits.push(button.name),
    initBtnLabel(b,label){b.label=label;b.labelSize=16;b.labelBold=true;b.labelStroke=2},
    addDrawChild(b,layer){b.render=this;b.layer=layer;this.children.push(b)},
    removeDrawChild(b){this.children=this.children.filter(node=>node!==b);b.render=null},
    layout(left){ok.x=left;cancel.x=ok.x+ok.width+90;ignore.x=cancel.x+cancel.width+20;return this},
    Reset(){this.visible=false}})
  const hand={Seat:seat,selectCardContext:{SpecifySkillId:13}}
  const ui={seat,cardContainer:hand,getButtonBar:()=>bar,spellSelector:{visible:false}}
  const scene={Manager:manager,SelfSeatUi:ui}
  const room={TableId:299},windows={}
  const api={gamescene:scene,class:key=>({RoomControler:room,WindowManager:windows})[key]}
  const client=createClient({getLaya:()=>api,getPage:()=>({}),isActive:()=>true})
  let tick, receive,state,request
  const window={crypto:globalThis.crypto,location:{origin:'https://web.sanguosha.com',pathname:'/220/h5_2/index.php'},
    setInterval(fn){tick=fn;return 1},clearInterval(){tick=null},
    addEventListener:(...args)=>events.on(...args),removeEventListener:(...args)=>events.off(...args),
    xcWuxie:{state:v=>{state=v},pass:v=>{request=v},subscribe:fn=>{receive=fn}}}
  const errors=[]
  const feature=createFeature({window,client,createButtons,getEngine:()=>({Event:{CLICK:'click'}}),log:s=>errors.push(s)})
  feature.start();feature.start()
  const link=()=>receive('link',{epoch:state.epoch,prompt:state.prompt,revision:4})
  return {bar,hits,events,manager,room,client,seat,scene,windows,ui,ok,cancel,ignore,hand,feature,errors,
    tick:()=>tick(),link,reply:()=>receive('pass',request),state:()=>state,button:()=>bar.children[0]}
}
check('no button without pairing, original cancel remains local, layout follows native changes',()=>{
  const x=renderer()
  assert(!x.button())
  x.link()
  const b=x.button()
  assert.equal(b.label,'全部取消')
  assert(b instanceof NativeButton && b.layer===1 && b.labelBold && b.labelStroke===2)
  assert.deepEqual(b.skins,x.cancel.skins)
  assert.equal(x.bar.btns.length,3)
  assert.deepEqual([x.ok.x,x.cancel.x,b.x,x.ignore.x],[40,170,300,420])
  assert.deepEqual([x.ok.width,x.cancel.width,b.width],[100,100,100])
  assert.equal(x.ok.enabled,false)
  for(let i=0;i<5;i++)assert.equal(x.bar.layout(85),x.bar)
  assert.equal(b.x+b.width,445)
  assert.equal(x.cancel.x,215)
  assert.equal(x.ignore.x,465)
  x.bar.Button_Click(x.cancel)
  assert.deepEqual(x.hits,['btnCancel'])
  x.feature.stop()
  assert(!x.button())
  assert.deepEqual([x.ok.x,x.ok.width,x.cancel.x,x.cancel.width,x.ignore.x],[85,100,275,100,395])
  assert.equal(x.events.listenerCount('pagehide'),0)
  assert.equal(x.events.listenerCount('keydown'),0)
})
function wugu(x,name='WuGuFengDengWindow') {
  const popup={parent:{},visible:true,descText:{_innerHTML:'五谷丰登<font>正在询问无懈可击</font>'}}
  x.windows.CurrentGameWindow=popup
  x.windows.GetInstanceWindow=k=>k===name?popup:null
  return popup
}
for(const name of ['WuGuFengDengWindow','WuGuMushroomWindow'])check(name+' allows only the native Wuxie question',()=>{
  const x=renderer(),p=wugu(x,name)
  x.link();x.tick()
  assert(x.button())
  assert.equal(x.ignore.x,x.button().x+x.button().width+20)
  x.button().fire();x.reply()
  assert.deepEqual(x.hits,['btnCancel'])
  p.descText._innerHTML='五谷丰登请选一张牌'
  assert(!x.client.read().prompt)
  p.descText._innerHTML='五谷丰登等待无懈选牌'
  assert(!x.client.read().prompt)
  p.currentSeat=x.seat
  p.descText._innerHTML='五谷丰登<font>正在询问无懈可击</font>'
  assert(x.client.read().prompt)
  x.feature.stop()
})
check('Wugu transitions to selection between click and delivery',()=>{
  const x=renderer(),p=wugu(x)
  x.link();x.button().fire()
  p.descText._innerHTML='五谷丰登等待一号选牌'
  x.reply()
  assert(!x.button())
  assert.deepEqual(x.hits,[])
  assert.equal(x.cancel.x,230)
  x.feature.stop()
})
check('ignore always follows the extra button even if native coordinates lag behind',()=>{
  const x=renderer()
  x.ignore.x=x.cancel.x
  x.bar.btnIgnoreWuxie=x.ignore
  x.bar.btns=[x.ignore,x.cancel,x.ok]
  x.link()
  for(const left of [10,40,3,12]) {
    x.bar.layout(left)
    x.ignore.x=x.cancel.x-5
    x.tick()
    assert.equal(x.cancel.x-x.ok.x-x.ok.width,30)
    assert.equal(x.button().x-x.cancel.x-x.cancel.width,30)
    assert.equal(x.ignore.x-x.button().x-x.button().width,20)
  }
  x.feature.stop()
})
check('unrelated popup cannot opt in by title; pool alone cannot create an action',()=>{
  const x=renderer()
  wugu(x,'OtherWindow')
  assert(!x.client.read().prompt)
  wugu(x)
  x.hand.selectCardContext.SpecifySkillId=4
  assert(!x.client.read().prompt)
  x.feature.stop()
})
check('native reset restores layout immediately, retaining a later wrapper',()=>{
  const x=renderer(),original=x.bar.Reset
  x.link()
  const layer=x.bar.layout
  const later=x.bar.layout=function (...args){return layer.apply(this,args)}
  x.bar.Reset()
  assert.equal(x.bar.Reset,original)
  assert.equal(x.bar.layout,later)
  assert.deepEqual([x.ok.width,x.cancel.x,x.cancel.width,x.ignore.x],[100,230,100,350])
  assert(!x.button())
  x.feature.stop()
})
check('selector keeps preceding choices, uses 30px gaps and restores before pooling',()=>{
  const x=renderer()
  x.link()
  const selector=x.ui.spellSelector=new Sprite()
  wugu(x)
  selector.spell={ID:13}
  const opt=(x,value)=>Object.assign(new NativeButton(),{x,y:40,width:72,height:36,parent:selector,Data:{sendData:value}})
  const other=opt(0,0),first=opt(92,8),cancel=opt(184,255)
  selector.btnList=[other,first,cancel]
  selector.btnClick=node=>x.hits.push(node.Data.sendData)
  const clear=selector.clearBtns=()=>{assert.deepEqual([first.width,cancel.width,cancel.x],[72,72,184])}
  x.tick();x.link()
  const b=selector.children[0]
  assert(b && b.Data===undefined && b.label==='全部取消')
  assert.equal(other.width,72)
  assert.equal(first.x,92)
  assert.equal(cancel.x-first.x-first.width,30)
  assert.equal(b.x-cancel.x-cancel.width,30)
  assert.equal(first.width,cancel.width)
  assert.equal(first.width,b.width)
  selector.clearBtns()
  assert.equal(selector.clearBtns,clear)
  assert(!selector.children.length)
  x.feature.stop()
})
check('single invocation per prompt and next prompt reuses original cancel',()=>{
  const x=renderer()
  x.link()
  x.button().fire(); x.reply(); x.reply()
  assert.deepEqual(x.hits,['btnCancel'])
  assert(!x.button())
  x.hand.selectCardContext={CardSelector:{AttackSkill:{ID:13}}}
  x.tick(); x.link()
  assert(x.button())
  x.feature.stop()
})
for(const [name,change] of Object.entries({
  'new context':x=>{x.hand.selectCardContext={SpecifySkillId:13}}, 'new callback':x=>{x.bar.resultFuncs=[()=>{}]},
  'new round':x=>x.feature.message('GsCModifyUserseatNtf',{IsGameStart:true,GameId:'333'}),
  'room changed':x=>{x.room.TableId=700}, 'missing table':x=>{x.room.TableId=0},
  'changed skill':x=>{x.hand.selectCardContext.SpecifySkillId=2}, 'dead':x=>{x.seat.IsDead=true},
  'AI':x=>{x.seat.IsAiControl=true}, 'viewer':x=>{x.scene.IsViewer=true}, 'replay':x=>{x.scene.replayBar={}},
  'game over':x=>{x.manager.IsGameOver=true}, 'seat mismatch':x=>{x.manager.SelfSeat={}},
  'pause':x=>{x.scene.IsPause=true},'popup':x=>{x.windows.CurrentGameWindow={visible:true,parent:{}}},
  'disabled':x=>{x.cancel.enabled=false},'hidden':x=>{x.bar.visible=false},
  'ordinary spell selector':x=>{x.ui.spellSelector={visible:true,spell:{ID:14},btnList:[]}}
})) check('reject changed renderer state: '+name,()=>{
  const x=renderer()
  x.link(); x.button().fire()
  change(x)
  x.reply()
  assert(!x.button())
  assert.deepEqual(x.hits,[])
  x.feature.stop()
})
check('selector accepts only a verified cancellation for a pure wuxie choice',()=>{
  const x=renderer()
  const s=x.ui.spellSelector=new Sprite()
  s.btnClick=b=>x.hits.push(b.Data.label)
  const choice=n=>({parent:s,enabled:true,Data:{callBackParams:[{SpellId:n}]}})
  const cancel={parent:s,enabled:true,Data:{label:'取消',callBackParams:[null]}}
  s.btnList=[choice(13),choice(28),cancel]
  assert(!x.client.read().prompt)
  s.btnList=[choice(13),cancel]
  x.client.read().prompt.invoke()
  assert.deepEqual(x.hits,['取消'])
  s.seat={}
  assert(!x.client.read().prompt)
  x.feature.stop()
})
check('room model fallback from the active proxy after reconnect',()=>{
  const x=renderer()
  x.room.TableId=0
  x.manager.proxy={_events:{ClientTableinfoRep:[{caller:{TabbleSeatInfos:{},TableId:778}}]}}
  assert.equal(x.client.read().room,'778')
  x.feature.stop()
})
process.stdout.write(count+' linked wuxie checks passed\n')
