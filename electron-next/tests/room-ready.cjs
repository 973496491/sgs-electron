'use strict'
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { connectRoomReady } = require('../src/electron/room-ready-coordinator')
const createRoomReady = require('../src/features/room-ready')
const createClient = require('../src/adapters/room-ready-client')
const channel = 'xc:room-ready:v1'
let passed=0
function check(label, fn) {
  const f = pair()
  try { fn(f); passed++; process.stdout.write('PASS '+label+'\n') }
  finally { f.close() }
}
function native(fields) {
  const listeners=new Map()
  return Object.assign({
    on(type, owner, fn) { if(!listeners.has(type)) listeners.set(type,new Map()); listeners.get(type).set(owner,fn) },
    off(type,owner){listeners.get(type)?.delete(owner)},
    event(type){for(const [owner,fn] of Array.from(listeners.get(type)||[])) fn.call(owner,this)},
    count(type){return listeners.get(type)?.size||0}
  },fields)
}
function pair() {
  let now=100, focus=0, muted=false, hold=false, unbind
  const bus=new EventEmitter(), first={}, profile={}, queue=[]
  const shell={session:first}
  const origin='https://web.sanguosha.com',pathname='/220/h5_2/index.php'
  function make(side) {
    const window=new EventEmitter(),intervals=new Set(),timeouts=new Set(),log=[],clicks=[],sent=[]
    const sender=Object.assign(new EventEmitter(),{
      hostWebContents:side?null:shell,session:side?profile:first,url:origin+pathname,
      isDestroyed:()=>false,getType:()=>side?'window':'webview',getURL(){return this.url},
      send(key,type,data) {
        assert.equal(key,channel);assert(['follow','reset'].includes(type))
        const deliver=()=>listener?.(type,data)
        if(hold&&type==='follow')queue.push(deliver);else deliver()
      }
    })
    const win={webContents:side?sender:shell,isFocused:()=>focus===side,isDestroyed:()=>false,isMinimized:()=>muted,isVisible:()=>true}
    const roster=[11,22,33].map((ClientId,SeatID)=>({SeatID,ClientId,IsReady:false,IsMaster:SeatID===2}))
    const mine=roster[side], user={ClientId:mine.ClientId}
    const rc=native({TableId:999,TableSimpleInfo:{MasterUserId:33},IsGameStart:false,
      GetTableSeatInfoByUserId:id=>roster.find(s=>s.ClientId===id),
      TabbleSeatInfos:{forEach:fn=>roster.forEach((s,i)=>fn(i,s))}})
    const scene={SceneName:'TableScene'}
    const ui=scene.startUI={parent:scene,visible:true,rc,currentBtnStatue:2,startBtn:{visible:false}}
    const button=visible=>native({enabled:true,visible,render:ui,IsFlatButton:true,onClick(){this.event('click')}})
    ui.readyBtn=button(true);ui.cancelBtn=button(false)
    ui.readyBtn.on('click',ui,()=>clicks.push(true))
    ui.cancelBtn.on('click',ui,()=>clicks.push(false))
    const sceneManager={IsTableScene:true},windows={}
    const api={scene,class:n=>({Self:user,SceneManager:sceneManager,WindowManager:windows})[n]}
    const client=createClient({getLaya:()=>api})
    let listener
    function send(type,data) {sent.push({type,data});bus.emit(channel,{sender},type,data)}
    Object.assign(window,{location:{origin,pathname},crypto:globalThis.crypto,
      addEventListener:window.on.bind(window),removeEventListener:window.off.bind(window),
      setInterval:f=>intervals.add(f)&&f,clearInterval:f=>intervals.delete(f),
      setTimeout:f=>timeouts.add(f)&&f,clearTimeout:f=>timeouts.delete(f),
      xcRoomReady:{subscribe(fn){listener=fn},state:data=>send('state',data),manual:data=>send('manual',data)}})
    const controller=createRoomReady({client,window,now:()=>now,log:msg=>log.push(msg)})
    const step=()=>{for(const fn of [...intervals])fn();for(const fn of [...timeouts])fn()}
    const active=()=>mine.IsReady?ui.cancelBtn:ui.readyBtn
    function manual(options={}) {
      const ev={type:'mouseup',button:0,target:{tagName:'CANVAS'},isTrusted:true,eventPhase:1,...options}
      window.emit(ev.type,ev)
      if(options.late)ev.eventPhase=0
      active().onClick()
      ev.eventPhase=0
      step()
    }
    function ack(value) {
      mine.IsReady=value
      ui.currentBtnStatue=value?3:2
      ui.readyBtn.visible=!value;ui.cancelBtn.visible=value
      rc.event('TABLE_INFO_CHANGE_EVENT')
    }
    controller.start();controller.start()
    return {sender,win,rc,mine,roster,ui,api,sceneManager,windows,window,step,manual,ack,controller,clicks,log,intervals,
      intents:()=>sent.filter(s=>s.type==='manual').length}
  }
  const a=make(0),b=make(1)
  function connect(){unbind=connectRoomReady({ipcMain:bus,owner:a.win,win:b.win,profile,now:()=>now});advance(601)}
  function advance(ms){now+=ms;a.step();b.step()}
  function close(){a.controller.stop();b.controller.stop();unbind()}
  connect()
  return {a,b,focus:i=>{focus=i},blur:()=>{muted=true},hold:()=>{hold=true},queue,advance,expire:ms=>{now+=ms},bus,
    reconnect(){unbind();connect()},close}
}
for (const side of [0,1]) for(const goal of [true,false]) {
  check('manual '+side+' → '+goal+' waits for confirmation and does not echo',({a,b,focus})=>{
    const [x,y]=side?[b,a]:[a,b]
    focus(side);x.ack(!goal);y.ack(!goal)
    x.manual()
    assert.deepEqual(y.clicks,[])
    focus(1-side)
    x.ack(goal);x.ack(goal);y.ack(goal)
    assert.deepEqual(x.clicks,[goal]);assert.deepEqual(y.clicks,[goal])
    assert.equal(y.intents(),0)
  })
}
check('same desired state never toggles the peer',({a,b})=>{
  b.ack(true);a.manual();a.ack(true);assert.deepEqual(b.clicks,[])
})
check('only changes in local seat can confirm a manual intent',({a,b})=>{
  a.manual();a.roster[1].IsReady=true;a.ack(false)
  assert.deepEqual(b.clicks,[])
})
check('programmatic autoS and unsolicited table notifications are ignored',({a,b})=>{
  a.ui.readyBtn.onClick();a.ack(true);a.ack(false);assert.equal(a.intents(),0);assert.deepEqual(b.clicks,[])
})
for(const [name,opts] of Object.entries({synthetic:{isTrusted:false},outside:{target:{tagName:'INPUT'}},late:{late:true},right:{button:2}}))
  check('ignore '+name+' click',({a,b})=>{a.manual(opts);a.ack(true);assert.equal(a.intents(),0);assert.deepEqual(b.clicks,[])})
check('trusted touch release also follows',({a,b})=>{
  a.manual({type:'touchend'});a.ack(true);assert.deepEqual(b.clicks,[true])
})
for(const [name,change] of Object.entries({
  'different room':b=>{b.rc.TableId=567},'nonmatching master':b=>{b.rc.TableSimpleInfo.MasterUserId=456},
  'stale master flag':b=>{b.mine.IsMaster=true},'self master':b=>{b.rc.MasterIsSelf=true},
  'start button despite old state':b=>{b.ui.startBtn.visible=true},
  'already in game':b=>{b.rc.IsGameStart=true},'queue':b=>{b.rc.SearchRoomStatus=true},
  'viewer':b=>{b.mine.IsViewer=true},'foreign seat':b=>{b.roster[0].ClientId=555},
  'identity changed':b=>{b.mine.ClientId=555},'scene left':b=>{b.sceneManager.IsTableScene=false},
  'invisible button':b=>{b.ui.readyBtn.visible=false},'disabled button':b=>{b.ui.readyBtn.enabled=false},
  'covered by dialog':b=>{b.windows.CurrentGameWindow={visible:true,parent:{}}},
  'wrong button state':b=>{b.ui.currentBtnStatue=3},'hidden panel':b=>{b.ui.visible=false},
  'detached button':b=>{b.ui.readyBtn.render=null},'reconnecting':b=>{b.rc.isReconnected=true}
})) check('ignore '+name+' at destination',({a,b})=>{
  a.manual();change(b);a.ack(true);assert.deepEqual(b.clicks,[])
})
check('source becoming master blocks both actions',({a,b})=>{
  a.manual();a.ui.startBtn.visible=true;a.ack(true);assert.deepEqual(b.clicks,[])
})
check('unfocused or minimized cannot originate',({a,b,focus,blur})=>{
  focus(1);a.manual();a.ack(true);a.ack(false);focus(0);blur();a.manual();a.ack(true);assert.deepEqual(b.clicks,[])
})
check('expired peer or intent never revives',({a,b,advance,expire})=>{
  a.manual();expire(1900);a.ack(true);advance(600);a.ack(false)
  a.manual();for(let i=0;i<11;i++)advance(600)
  a.ack(true);assert.deepEqual(b.clicks,[])
})
check('refused response clears the old intent',({a,b})=>{
  a.manual();a.controller.message('GsCReadyResp',{Protocol:{Result:4}});a.ack(true);a.step()
  assert.deepEqual(b.clicks,[])
})
check('no replay after navigation or replacement',({a,b,advance})=>{
  a.manual();b.sender.emit('did-start-navigation',{},'',false,true);advance(610);a.ack(true)
  assert.deepEqual(b.clicks,[])
})
check('a repeated command has at most one effect',({a,b,hold,queue})=>{
  hold();a.manual();a.ack(true);queue[0]();queue[0]();assert.deepEqual(b.clicks,[true])
})
check('an old delivery cannot affect a new room lifetime',({a,b,hold,queue})=>{
  hold();a.manual();a.ack(true);b.controller.message('ClientLeavetableRep');b.step();queue[0]()
  assert.deepEqual(b.clicks,[])
})
check('rapid cancel is applied after pending ready acknowledgment',({a,b})=>{
  a.manual();a.ack(true);a.manual();a.ack(false)
  assert.deepEqual(b.clicks,[true]);b.ack(true);b.ack(false)
  assert.deepEqual(b.clicks,[true,false])
})
check('timed-out follower does not replay a queued opposite intent',({a,b,advance})=>{
  a.manual();a.ack(true);a.manual();a.ack(false);advance(7000);b.ack(true);assert.deepEqual(b.clicks,[true])
})
check('peer navigation discards a queued cancel',({a,b})=>{
  a.manual();a.ack(true);a.manual();a.ack(false)
  a.sender.emit('did-start-navigation',{},'',false,true)
  b.ack(true);assert.deepEqual(b.clicks,[true])
})
check('dropping the source invalidates a late in-flight follow',({a,b,hold,queue})=>{
  hold();a.manual();a.ack(true);a.controller.stop();queue[0]();assert.deepEqual(b.clicks,[])
})
check('reopening secondary does not reset command order on primary',({a,b,focus,reconnect})=>{
  focus(1);b.manual();b.ack(true);a.ack(true);reconnect();b.manual();b.ack(false)
  assert.deepEqual(a.clicks,[true,false])
})
check('no leaked listener or timer after pagehide',({a,b,bus,close})=>{
  a.window.emit('pagehide')
  assert.equal(a.window.listenerCount('mouseup'),0);assert.equal(a.intervals.size,0)
  assert.equal(a.rc.count('TABLE_INFO_CHANGE_EVENT'),0);assert.equal(a.ui.readyBtn.count('click'),1)
  close();assert.equal(bus.listenerCount(channel),0);assert.equal(b.intervals.size,0)
})
process.stdout.write(passed+' room-ready checks passed\n')
