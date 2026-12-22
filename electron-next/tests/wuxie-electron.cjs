// Loaded by secondary-window-electron.cjs --wuxie in the isolated Electron 10 main.
const fs = require('fs'), path = require('path'), assert = require('assert').strict
function prepare(index) {
  const { laya, linkedWuxie } = window.__wuxieProbe
  document.body.innerHTML = ''
  Laya.init(900, 580, Laya.WebGL)
  Laya.stage.bgColor = '#211a17'
  Laya.stage.scaleMode = 'showall'
  Laya.stage.setScreenSize(innerWidth * devicePixelRatio, innerHeight * devicePixelRatio)
  const parent = new Laya.Sprite()
  Laya.stage.addChild(parent)
  const skins=['selfSeatOkBtn_normal','selfSeatOkBtn_over','selfSeatOkBtn_down','selfSeatOkBtn_disabled']
  class SpellButton extends Laya.Sprite {
    constructor(){
      super()
      this.enabled = true
      this.InitSkin(...skins)
      this.size(100,36)
      this.graphics.drawRect(0,0,100,36,'#8c5b24')
    }
    InitSkin(...values){this.skins=values}
  }
  class FlatButton extends Laya.EventDispatcher {
    constructor(){super();this.enabled=this.visible=true;this.size(100,36)}
    InitSkin(...values){this.skins=values}
    size(w,h){this.width=w;this.height=h}
    pos(x,y){this.x=x;this.y=y}
  }
  const flat=[]
  parent.addDrawChild = node => {flat.push(node);node.render=parent}
  parent.removeDrawChild = node => {flat.splice(flat.indexOf(node),1);node.render=null}
  parent.initBtnLabel = (node,label) => {node.label=label;node.labelSize=16;node.labelBold=true}
  const create = (x,name) => {
    const b = index ? new SpellButton() : new FlatButton()
    b.name=name
    b.InitSkin(...skins)
    b.pos(x,300)
    if(index) parent.addChild(b)
    else parent.addDrawChild(b)
    return b
  }
  const ok = create(150,'btnOK'), anchor = create(340, 'btnCancel'), ignore = create(460,'btnIgnoreWuxie')
  ok.enabled=false
  const seats = [101,202].map((ClientId,i) => ({Index:i,PlayerInfo:{ClientId},IsSelf:i===index}))
  const seat = seats[index], hand = { Seat:seat, selectCardContext:{SpecifySkillId:13} }
  const hits = []
  const bar = Object.assign(index ? {} : parent,{visible: !index, btns:[ok,anchor,ignore],btnIgnoreWuxie:ignore,resultFuncs:[()=>{}],
    Button_Click(node){assertAnchor(node);hits.push('bar');node.enabled=false}})
  function assertAnchor(node) { if (node !== anchor) throw Error('Wrong native target') }
  anchor.Data={sendData:255}
  const selector = Object.assign(index ? parent : {},{visible:!!index,seat,spell:{ID:13},btnList:[ok,anchor],btnIgnoreWuxie:ignore,
    btnClick(node){assertAnchor(node);hits.push('selector');node.enabled=false}})
  const ui = {seat,cardContainer:hand,getButtonBar:()=>bar,spellSelector:selector}
  const pool = {visible:true,parent:{},descText:{_innerHTML:'五谷丰登<font>正在询问无懈可击</font>'}}
  const room = {TableId: index ? 456 : 123}, windows = {
    CurrentGameWindow:pool,GetInstanceWindow:name=>name==='WuGuFengDengWindow'?pool:null
  }
  const scene = {SelfSeatUi:ui,SceneName:'TableGameScene',Manager:{Seats:seats,SelfSeat:seat,GameStartPlay:true}}
  Object.defineProperty(laya,'gamescene',{get:()=>scene})
  laya.class = key => ({RoomControler:room, WindowManager:windows})[key]
  function next() {
    anchor.enabled=true
    anchor.Data={sendData:255}
    hand.selectCardContext={SpecifySkillId:13}
    bar.resultFuncs=[()=>{}]
  }
  window.testWuxie = { room, ok, anchor, parent, bar, selector, ignore, hits, next, seat, windows, pool,
    get button(){return index ? parent.getChildByName('xcCancelAllWuxie') : flat.find(b=>b.name==='xcCancelAllWuxie')},
    valid(){
      const b=this.button
      return b.constructor===anchor.constructor && b.label==='全部取消' && b.skins.join()===anchor.skins.join() &&
        ok.x===150 && anchor.x===280 && b.x===410 && ignore.x===530 &&
        ok.width===100 && anchor.width===100 && b.width===100 && !ok.enabled
    },
    point(){
      const canvas = document.querySelector('#layaCanvas') || document.querySelector('canvas')
      const r = canvas.getBoundingClientRect(), b=this.button
      return {x:Math.round(r.x+(b.x+b.width/2)*r.width/Laya.stage.width),
        y:Math.round(r.y+(b.y+b.height/2)*r.height/Laya.stage.height)}
    }
  }
  linkedWuxie.start()
  linkedWuxie.start()
}
module.exports = async function ({primary, main, child, gamePage, left, run, pass, until, pause, results}) {
  // Windows are hidden for the entire test. Only the host focus check is substituted.
  let focus = main
  for (const w of [main, child]) {
    w.isVisible=()=>true
    w.isFocused=()=>w===focus
  }
  const engine = ['laya.core.min.js','laya.ani.min.js'].map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n;\n')
  for (const [index, exec] of [left,run].entries()) {
    assert(await exec('!!window.__wuxieProbe'), 'userscript did not reach linkedWuxie')
    await exec(engine + '\n;void 0')
    await exec('('+prepare.toString()+')('+index+')')
  }
  const visible = exec => exec('!!testWuxie.button')
  const both = async () => await visible(left) && await visible(run)
  const hidden = async () => !await visible(left) && !await visible(run)
  const hits = () => Promise.all([left('testWuxie.hits.join(",")'), run('testWuxie.hits.join(",")')])
  await new Promise(resolve=>setTimeout(resolve,650))
  assert(await hidden(),'unrelated tables')
  await run('testWuxie.room.TableId=123')
  await until('same-room Laya buttons', both)
  for (const exec of [left,run]) {
    assert(await exec('testWuxie.valid()'), 'native constructor, label, skin, order or 30px gaps')
    assert(await exec('window.dispatchEvent(new KeyboardEvent("keydown",{key:"q",code:"KeyQ",cancelable:true}))'), 'unwanted shortcut')
  }
  assert.deepEqual(await hits(),['',''])
  pass('Wugu window remains visible, 30px gaps, native skin interface, Ignore follows Cancel All, no shortcut')
  await left('testWuxie.button.event("click");void 0')
  await until('bar sends to selector', async()=> (await hits()).join('|')==='bar|selector')
  await until('both hidden', hidden)
  for (const exec of [left,run]) {
    assert(await exec('testWuxie.anchor.x===340 && testWuxie.ignore.x===460'), 'layout restored')
    await exec('testWuxie.pool.descText._innerHTML="五谷丰登请选一张牌";testWuxie.next()')
  }
  await new Promise(resolve=>setTimeout(resolve,240))
  assert(await hidden(),'do not cancel during card draft')
  for(const exec of [left,run]) await exec('testWuxie.windows.CurrentGameWindow=null')
  pass('Wugu draft excluded and original controls restored')
  await left('testWuxie.next()')
  await run('testWuxie.next()')
  await until('new prompts',both)
  focus=child
  const point=await until('hidden engine finished canvas layout', async () => {
    const value = await run('testWuxie.point()')
    return value.x > 0 && value.y > 0 && value
  })
  results.wuxiePoint = point
  for(const type of ['mouseDown','mouseUp']){
    gamePage().sendInputEvent({type,...point,button:'left',clickCount:1,modifiers:type==='mouseDown'?['leftButtonDown']:[]})
    await pause()
  }
  await until('selector mouse click sends to bar',async()=> (await hits()).join('|')==='bar,bar|selector,selector')
  pass('bidirectional pass via actual IPC and Laya mouse hit')
  await run('testWuxie.next()')
  await until('only eligible window shows', async()=>await visible(run)&&!await visible(left))
  await run('testWuxie.button.event("click");void 0')
  await until('single active prompt',async()=> (await hits()).join('|')==='bar,bar|selector,selector,selector')
  await left('testWuxie.next()')
  await run('testWuxie.next()')
  await until('both prompts restored',both)
  await run('window.__wuxieProbe.linkedWuxie.stop()')
  await until('peer exit removes button', hidden)
  await left('window.__wuxieProbe.linkedWuxie.stop()')
  pass('one eligible prompt only and peer cleanup')
}
