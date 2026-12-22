// Offline only: native Laya dispatch on a canvas, simulated room seats and server responses.
const fs = require('fs'), path = require('path'), assert = require('assert').strict
function prepare(index) {
  const { laya, linkedRoomReady } = window.__wuxieProbe
  if (!Laya.stage) {
    document.body.innerHTML = ''
    Laya.init(900,580,Laya.WebGL)
    Laya.stage.scaleMode = 'showall'
    Laya.stage.setScreenSize(innerWidth * devicePixelRatio,innerHeight * devicePixelRatio)
  }
  const seats = [101,202,303].map((ClientId,SeatID)=>({ClientId,SeatID,IsReady:false,IsMaster:SeatID===2}))
  const mine=seats[index], clicks=[]
  const rc=Object.assign(new Laya.EventDispatcher(),{
    TableId:88011, IsGameStart:false, TableSimpleInfo:{MasterUserId:303},
    GetTableSeatInfoByUserId:id=>seats.find(s=>s.ClientId===id),
    TabbleSeatInfos:{forEach(fn){seats.forEach((s,i)=>fn(i,s))}}
  })
  const ui=new Laya.Sprite()
  ui.pos(0,0)
  ui.rc=rc
  ui.size(900,580)
  ui.mouseEnabled=true
  Laya.stage.addChild(ui)
  function button(value) {
    const node=new Laya.EventDispatcher()
    node.IsFlatButton=node.enabled=true
    node.render=ui
    node.onClick=()=>node.event('click',node)
    node.on('click',ui,()=>clicks.push(value))
    return node
  }
  ui.readyBtn=button(true)
  ui.cancelBtn=button(false)
  ui.startBtn=button('start')
  const paint=()=>{
    ui.currentBtnStatue = mine.IsReady ? 3 : 2
    ui.startBtn.visible=mine.IsMaster
    ui.readyBtn.visible=!mine.IsMaster && !mine.IsReady
    ui.cancelBtn.visible=!mine.IsMaster && mine.IsReady
  }
  paint()
  const active=()=>ui.startBtn.visible?ui.startBtn:ui.readyBtn.visible?ui.readyBtn:ui.cancelBtn
  ui.graphics.drawRect(350,145,200,70,'#855431')
  ui.on('click',ui,()=>active().onClick())
  const scene={SceneName:'TableScene',startUI:ui}
  Object.defineProperty(laya,'scene',{get:()=>scene})
  laya.class=name=>({Self:mine,RoomControler:rc,WindowManager:{}})[name]
  window.roomProbe={clicks,mine,ui,rc,
    program(){active().onClick()},
    ack(ready){mine.IsReady=ready;paint();rc.event('TABLE_INFO_CHANGE_EVENT')},
    point(){
      const canvas=document.querySelector('#layaCanvas')||document.querySelector('canvas')
      const r=canvas.getBoundingClientRect()
      return {x:Math.round(r.x+450*r.width/Laya.stage.width),y:Math.round(r.y+180*r.height/Laya.stage.height)}
    }
  }
  linkedRoomReady.start()
  linkedRoomReady.start()
}
module.exports = async function ({primary,main,child,gamePage,left,run,pass,until,pause}) {
  let focus=main
  for (const win of [main,child]) {
    win.isVisible=()=>true
    win.isFocused=()=>win===focus
  }
  const engine=['laya.core.min.js','laya.ani.min.js'].map(name=>fs.readFileSync(path.join(__dirname,name),'utf8')).join('\n;\n')
  const pages=[left,run]
  for (const [index,exec] of pages.entries()) {
    if (!await exec('!!window.Laya?.stage')) await exec(engine+'\n;void 0')
    await exec('('+prepare.toString()+')('+index+')')
  }
  const clicks=async()=>Promise.all(pages.map(exec=>exec('roomProbe.clicks.join(",")')))
  async function press(index) {
    focus=index?child:main
    const page=index?gamePage():primary
    const point=await until('layout', async()=>{
      const p=await pages[index]('roomProbe.point()')
      return p.x>0 && p.y>0 && p
    })
    for (const type of ['mouseDown','mouseUp']) {
      page.sendInputEvent({type,...point,button:'left',clickCount:1,modifiers:type==='mouseDown'?['leftButtonDown']:[]})
      await pause()
    }
  }
  const wait=()=>new Promise(resolve=>setTimeout(resolve,310))
  await wait()
  const expected=[]
  for (const [i,goal] of [[0,true],[1,false],[1,true],[0,false]]) {
    await press(i)
    const before=await clicks()
    assert.equal(before[1-i],expected.join(','),'must wait for source acknowledgment')
    expected.push(goal)
    assert.equal(before[i],expected.join(','),'source native click')
    await pages[i]('roomProbe.ack('+goal+')')
    await until('synchronized '+goal+' from '+i,async()=>(await clicks())[1-i]===expected.join(','))
    await pages[1-i]('roomProbe.ack('+goal+')')
    await wait()
    assert.deepEqual(await clicks(),[expected.join(','),expected.join(',')])
    pass((i?'secondary':'primary')+' manual '+(goal?'ready':'cancel')+' follows once after acknowledgment')
  }
  await left('roomProbe.program();roomProbe.ack(true)')
  await wait()
  assert.equal((await clicks())[1],expected.join(','))
  pass('programmatic ready and table broadcast cannot initiate a mirror')
  await left('roomProbe.ack(false)')
  await press(0)
  await run('roomProbe.rc.TableId=997')
  await left('roomProbe.ack(true)')
  await wait()
  assert.equal((await clicks())[1],expected.join(','))
  pass('destination rereads room even if the coordinator has older state')
  for(const exec of pages)await exec('window.__wuxieProbe.linkedRoomReady.stop()')
}
