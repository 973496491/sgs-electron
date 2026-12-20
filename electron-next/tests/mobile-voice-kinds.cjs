// V03/V04: voice kind projection, query metadata, offline gaps, kind-aware binding rules and v2 storage.
const assert=require('node:assert/strict');
const catalog=require('../src/features/mobile-skin-catalog')();
const make=require('../src/features/mobile-skins');
const createLibrary=require('../src/features/ten-year-voice-library');
const createBindings=require('../src/features/ten-year-voice-bindings');
const assets={url:id=>catalog.assets[id][0],image:async()=>({width:138,height:253}),read:async()=>new ArrayBuffer(4),clear(){}};
const prefs=new Map();
const win={localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)},setInterval,clearInterval,setTimeout,clearTimeout,AbortController};
const mobile=make({window:win,catalog,assets,log:()=>{}});
const row=id=>mobile.byId.get(id);
const labelOf=id=>row(id)[8][0][1];
const count=ny=>Object.fromEntries(Object.entries(ny).sort(([a],[b])=>a.localeCompare(b)));

// Projection counts: 24 recovered skill voices, all other kinds kept with explicit kind.
const totals={};
for(const r of mobile.rows) for(const [, , kind] of r[10].voices) totals[kind]=(totals[kind]||0)+1;
assert.deepEqual(count(totals),{card:341,death:1976,skill:4952,unidentified:177,victory:325});
const recovered=mobile.query('cloud-61902',labelOf('cloud-61902')).lines.filter(l=>l.title==='骜肆');
assert.equal(recovered.length,3);
assert.ok(recovered.every(l=>l.kind==='skill'));
const recoveredSkill=recovered.find(l=>l.skill===9571992438);
assert.ok(recoveredSkill&&recoveredSkill.kind==='skill'&&recoveredSkill.clips.length===1);
const zhao=mobile.query('cloud-505',labelOf('cloud-505')).lines;
assert.equal(zhao.length,18);
assert.ok(zhao.every(l=>l.kind==='skill'||l.kind==='death'));
assert.equal(zhao[0].source,'cloud-505');
assert.equal(zhao[0].conf,zhao[0].skill);
assert.equal(zhao[0].text,'金鳞难掩碧血，银铠照我丹心。');
assert.equal(zhao[1].text,'此情可鉴牛女，何惧别如参商。');
assert.ok(zhao.every(l=>l.text));
assert.equal(zhao[0].fallback,false);
assert.deepEqual(zhao[0].refs,[['cloud-505',zhao[0].skill]]);
const cao=mobile.query('cloud-3000408',labelOf('cloud-3000408')).lines;
assert.deepEqual(count(cao.reduce((a,l)=>(a[l.kind]=(a[l.kind]||0)+1,a),{})),{card:36,death:1,skill:2,victory:1});
assert.ok(cao.filter(l=>l.kind==='card').every(l=>l.clips.length===1&&l.clips[0][0].startsWith('mobile/audio/skill/')));
assert.equal(cao.find(l=>l.kind==='card'&&l.title==='杀'&&l.slot===1).text,'释卷纵马，小试吾锋！');
assert.equal(cao.find(l=>l.kind==='victory').text,'天下兵锋在曹氏，曹氏兵锋虎豹骑！');
const pei=mobile.query('cloud-3001903',labelOf('cloud-3001903')).lines;
assert.equal(pei.filter(l=>l.kind==='victory').length,1);
assert.ok(pei.find(l=>l.kind==='victory').clips[0][0].startsWith('mobile/audio/victory/'));
assert.equal(pei.find(l=>l.kind==='victory').text,'持规尺以定方圆，绘舆图以伏恶势！');
assert.equal(pei.find(l=>l.kind==='death').text,'崇山峻险，恶水难行……');
const kong=mobile.query('cloud-205501',labelOf('cloud-205501')).lines;
assert.equal(kong.filter(l=>l.kind==='unidentified').length,4);
assert.equal(kong.find(l=>l.kind==='death').skill,-1);

// Offline import gap is explicit: line stays visible with no clips and missingAudio marker.
const offlineMobile=make({window:win,catalog,assets,log:()=>{},offline:{has:()=>false,url(){throw Error('offline');},bytes(){throw Error('offline');}}});
const offline=offlineMobile.query('cloud-505',labelOf('cloud-505'));
assert.equal(offline.lines.length,18);
assert.ok(offline.lines.every(l=>l.missingAudio===true&&l.clips.length===0&&l.kind));
assert.equal(offline.lines[0].text,'金鳞难掩碧血，银铠照我丹心。');
assert.throws(()=>offlineMobile.audioUrl(zhao[0].clips[0][0]),/配音来源无效/);

// Bindings: kind-aware pools, targets, allowed matrix, v2 storage compatibility.
const library=createLibrary({window:win,mobile});
const labels={5:'赵云',3000408:'曹纯',3001903:'裴秀',205501:'孔融',92901:'魔曹植'};
const context={account:'u1',scene:{},selfSeat:{IsSelf:true,Index:2,General:{CardId:5}}};
const client={attach:()=>()=>{},load:async f=>f};
const choices=new Map();
const config=gid=>createBindings({window:win,library,skins:{label:id=>labels[id]||'武将 '+id,choice:id=>choices.get(id)},
  client,getContext:()=>context,manager:()=>({}),getSkills:()=>[{id:11,name:'龙胆'},{id:12,name:'缮甲'}],log:()=>{},random:()=>0});
const b=config(3000408);b.attach();
const caoEditor=b.editor(3000408,'cloud-3000408','曹纯',{lines:cao,version:catalog.version});
const cardKill=cao.find(l=>l.kind==='card'&&l.title==='杀');
const cardDodge=cao.find(l=>l.kind==='card'&&l.title==='闪');
const skillLine=cao.find(l=>l.kind==='skill');
const victoryLine=cao.find(l=>l.kind==='victory');
const killTarget=caoEditor.options.find(o=>o.id==='card:杀');
assert.ok(killTarget&&killTarget.name==='卡牌 杀');
assert.ok(caoEditor.options.some(o=>o.id==='victory'));
assert.equal(caoEditor.match(cardKill).id,'card:杀');
assert.equal(caoEditor.match(victoryLine).id,'victory');
assert.equal(caoEditor.allowed(cardKill,killTarget),true);
assert.equal(caoEditor.allowed(cardKill,caoEditor.options.find(o=>o.id==='card:闪')),false);
assert.equal(caoEditor.allowed(cardKill,skillLine&&caoEditor.options[0]),false);
assert.equal(caoEditor.allowed(skillLine,killTarget),false);
assert.equal(caoEditor.allowed(victoryLine,killTarget),false);
assert.equal(caoEditor.allowed(skillLine,caoEditor.options[0]),true);
assert.equal(caoEditor.allowed(cardKill,caoEditor.options.find(o=>o.id==='dead')),false);
// Re-enabling matching counts only skill/death lines, not card/victory lines.
const freshB=config(3000408);freshB.attach();
const fresh=freshB.editor(3000408,'cloud-3000408','曹纯',{lines:cao,version:catalog.version});
assert.equal(fresh.current().auto.sameName,true);
fresh.setAuto({sameName:false});
const matched=fresh.bindMatching();
freshB.detach();
prefs.delete('xcTenYearVoiceBindings.v2');
assert.ok(matched>=1);
assert.ok(matched<cao.length);
// Card/victory never enter automatic pools, even when all auto toggles are on.
caoEditor.setAuto({sameName:true,randomUnmatched:true,randomTargets:['skill:11','card:杀','victory']});
const plans=caoEditor.plans();
assert.equal(plans.get('card:杀').files.length,0);
assert.equal(plans.get('card:杀').mode,'');
assert.equal(plans.get('victory').files.length,0);
assert.equal(plans.get('card:杀').eligible,false);
const skillPool=plans.get('skill:11').files;
assert.ok(skillPool.length>0);
const cardFiles=new Set(cao.filter(l=>l.kind==='card').flatMap(l=>l.clips.map(c=>c[0])));
assert.ok(skillPool.every(f=>!cardFiles.has(f)));
assert.equal(plans.get('dead').mode,'阵亡');
assert.ok(plans.get('dead').files.length>0);
const beforeCount=caoEditor.bindMatching(); // already sameName true -> 0
assert.equal(beforeCount,0);
// Manual card binding persists with unchanged clipId formula and v2 schema.
caoEditor.toggle(cardKill,cardKill.clips[0],killTarget);
const profileKey=JSON.stringify(['u1',3000408,'cloud-3000408']);
const stored=()=>JSON.parse(prefs.get('xcTenYearVoiceBindings.v2'))[profileKey];
const ref=stored().manual['card:杀'].clips[0];
assert.equal(stored().manual['card:杀'].name,'卡牌 杀');
assert.equal(ref.clip,JSON.stringify([cardKill.source,cardKill.conf,cardKill.skill,cardKill.form,cardKill.slot,cardKill.clips[0][0]]));
assert.equal(ref.label,'曹纯');
assert.equal(ref.version,catalog.version);
assert.equal(stored().enabled,true);
const reloaded=config(3000408);reloaded.attach();
const reloadedEditor=reloaded.editor(3000408,'cloud-3000408','曹纯',{lines:cao,version:catalog.version});
assert.equal(reloadedEditor.bound(cardKill,cardKill.clips[0],killTarget),true);
assert.equal(reloadedEditor.plans().get('card:杀').invalid,0);
assert.equal(reloadedEditor.plans().get('card:杀').binding.clips.length,1);
reloadedEditor.setEnabled(false);
assert.equal(stored().enabled,false);
assert.equal(stored().manual['card:杀'].clips.length,1);
reloadedEditor.setEnabled(true);
reloadedEditor.clearManual('card:杀');
assert.equal(stored().manual['card:杀'],undefined);
reloadedEditor.toggle(cardKill,cardKill.clips[0],killTarget);
reloadedEditor.clear();
assert.equal(stored().enabled,false);
assert.deepEqual(stored().manual,{});
// Cross account/gid/skin isolation.
reloadedEditor.toggle(cardKill,cardKill.clips[0],killTarget);
assert.ok(stored().manual['card:杀']);
assert.equal(stored().enabled,false);
context.account='u2';
const otherUser=config(3000408).editor(3000408,'cloud-3000408','曹纯',{lines:cao,version:catalog.version});
assert.equal(otherUser.current().manual['card:杀'],undefined);
context.account='u1';
const otherSkin=config(3000408).editor(3000408,'cloud-3000410','曹纯',{lines:cao,version:catalog.version});
assert.equal(otherSkin.current().manual['card:杀'],undefined);
reloadedEditor.clear();
// Old v2 profile keeps skill clipId and reads without migration.
const oldClip=JSON.stringify([zhao[0].source,zhao[0].conf,zhao[0].skill,zhao[0].form,zhao[0].slot,zhao[0].clips[0][0]]);
const legacy={enabled:true,manual:{'skill:11':{name:'龙胆',clips:[{label:'赵云',clip:oldClip,version:catalog.version}]}},auto:{sameName:false,randomUnmatched:false,randomTargets:[]}};
prefs.set('xcTenYearVoiceBindings.v2',JSON.stringify({[JSON.stringify(['u1',5,'cloud-505'])]:legacy}));
const zhaoBindings=config(5);zhaoBindings.attach();
const zhaoEditor=zhaoBindings.editor(5,'cloud-505','赵云',{lines:zhao,version:catalog.version});
assert.equal(zhaoEditor.current().manual['skill:11'].clips[0].clip,oldClip);
assert.equal(zhaoEditor.bound(zhao[0],zhao[0].clips[0],zhaoEditor.options[0]),true);
assert.equal(zhaoEditor.plans().get('skill:11').invalid,0);
// Victory target + unidentified no target.
const peiBindings=config(3001903);peiBindings.attach();
const peiEditor=peiBindings.editor(3001903,'cloud-3001903','裴秀',{lines:pei,version:catalog.version});
const vic=pei.find(l=>l.kind==='victory');
assert.equal(peiEditor.options.some(o=>o.id==='victory'),true);
assert.equal(peiEditor.match(vic).id,'victory');
const vicTarget=peiEditor.options.find(o=>o.id==='victory');
peiEditor.toggle(vic,vic.clips[0],vicTarget);
const pvKey=JSON.stringify(['u1',3001903,'cloud-3001903']);
assert.equal(JSON.parse(prefs.get('xcTenYearVoiceBindings.v2'))[pvKey].manual.victory.name,'胜利');
assert.equal(peiEditor.plans().get('victory').invalid,0);
const kongBindings=config(205501);kongBindings.attach();
const kongEditor=kongBindings.editor(205501,'cloud-205501','孔融',{lines:kong,version:catalog.version});
const unid=kong.find(l=>l.kind==='unidentified');
assert.equal(kongEditor.match(unid),undefined);
assert.equal(kongEditor.options.some(o=>o.id==='unidentified'||String(o.id).startsWith('unidentified:')),false);
assert.equal(kongEditor.allowed(unid,kongEditor.options.find(o=>o.id==='dead')),false);
assert.throws(()=>kongEditor.toggle(unid,unid.clips[0],kongEditor.options.find(o=>o.id==='dead')));
kongEditor.setAuto({sameName:true,randomUnmatched:true});
const kongDeath=kong.find(l=>l.kind==='death');
const kongDeathFiles=new Set(kongDeath.clips.map(c=>c[0]));
assert.deepEqual(kongEditor.plans().get('dead').files,[...kongDeathFiles]);
const kongUnidentified=new Set(kong.filter(l=>l.kind==='unidentified').flatMap(l=>l.clips.map(c=>c[0])));
assert.ok([...kongUnidentified].every(f=>!kongEditor.plans().get('dead').files.includes(f)));
assert.equal(kongEditor.plans().get('skill:11').files.length,0);
b.detach();reloaded.detach();zhaoBindings.detach();peiBindings.detach();kongBindings.detach();

// Every projected voice file keeps a unique clipId (same card multiple lines, shared files, # forms).
const clipIds=new Set();let clipTotal=0;
for(const entry of catalog.entries){
  for(const [vid,,,files] of entry[8]){
    files.forEach((index,slot)=>{
      clipTotal++;
      clipIds.add(JSON.stringify([entry[0],vid,vid,0,slot+1,catalog.assets[index][0]]));
    });
  }
}
assert.equal(clipTotal,13748);
assert.equal(clipIds.size,clipTotal);

// Multi-page label: panel tab.label ('界赵云') differs from skins.label(gid) ('赵云'); manual ref
// resolves by stored ref.label at runtime.
(async()=>{
  const loaded=[];
  const pageClient={attach:()=>()=>{},load:async file=>{loaded.push(file);return {loaded:true,audioBuffer:{},url:file};}};
  const pageChoices=new Map([[5,['cloud-505']]]);
  const pageContext={account:'u9',scene:{},selfSeat:{IsSelf:true,Index:4,General:{CardId:5}}};
  const pageBindings=createBindings({window:win,library,skins:{label:()=> '赵云',choice:id=>pageChoices.get(id)},
    client:pageClient,getContext:()=>pageContext,manager:()=>({}),getSkills:()=>[{id:11,name:'龙胆'}],log:()=>{}});
  pageBindings.attach();
  const pageResult=await library.query('cloud-505','界赵云');
  const pageEditor=pageBindings.editor(5,'cloud-505','界赵云',pageResult);
  pageEditor.toggle(pageResult.lines[0],pageResult.lines[0].clips[0],pageEditor.options[0]);
  pageBindings.sync();
  for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));
  assert.ok(loaded.includes(pageResult.lines[0].clips[0][0]));
  pageBindings.detach();
  process.stdout.write('PASS mobile voice kind projection, offline gaps, kind bindings, v2 compatibility, clipId uniqueness and page labels\n');
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
