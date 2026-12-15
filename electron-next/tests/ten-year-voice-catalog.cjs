const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { project, sourceFrom } = require('../scripts/build-ten-year-voice-catalog.cjs');
const create = require('../src/features/ten-year-voice-library');
const getData = require('../src/features/ten-year-voice-catalog');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');

function fixture() {
  const one = { SkinID: 1, GeneralID: [2, 3], SkillPath: 'a', SkillID: 11 };
  return { version:'a:b', versions:{}, textures:{}, resources:{resources:[]},
    GameItemConfig:{ ItemConf:[{ItemID:1,SkinID:1,RelationSkinItemID:2},{ItemID:2,SkinID:2}] },
    GeneralCards:{Character:[{CharacterId:2,Name:'甲',Spell:[11]},{CharacterId:3,Name:'乙'}]},
    GameGeneralConfig:{GeneralConf:[{GeneralID:2},{GeneralID:3}]},
    Skills:{SpellDesc:[{SpellId:11,Name:'甲技',DeriveSkill:[12]},{SpellId:12,Name:'乙技',DeriveSkill:[11]}]},
    GeneralSkinInfoConfig:{
      SkinConf:[1,2].map(SkinID=>({SkinID,ItemName:'皮肤',RelationGeneralID:[2,3]})),
      ClientAwakeSkin:[], DialogConf:[
        {...one,ConfID:1,Effect1:['first'],Effect2:['left','right'],Dialog2:'第二句'},
        {...one,ConfID:2,Effect1:['left'],Dialog1:'同路径不同文本',AwakeType:6},
        {...one,ConfID:3,Effect1:['../bad'],Dialog1:'静默',AwakeType:7},
        {...one,ConfID:4,GeneralID:[4],Effect1:['ignored']},
        {...one,ConfID:5,SkinID:2,Effect1:['only'],Dialog1:'动态'},
      ]} };
}
const run = source => project(source, [[1,0,'皮肤']], [['dynamic:2',0,'动态·皮肤',0,0,0,0,0,0,{id:2,staticId:1}]]);
async function main() {
  const sample = fixture();
  const { catalog, report } = run(sample);
  assert.equal(report.counts.outside,1);
  assert.deepEqual(report.issues.unsafe, [[3,1]]);
  assert.equal(report.issues.conflicts.length,1);
  assert.deepEqual(catalog, run(fixture()).catalog);
  assert.throws(()=>run({...sample,Skills:{}}));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'xc-voice-'));
  const json = path.join(temp,'test.json');
  fs.writeFileSync(json,JSON.stringify(sample));
  assert.throws(()=>sourceFrom(json,'other',{}),/版本/);
  fs.writeFileSync(json,'{');
  assert.throws(()=>sourceFrom(json,'a:b',{}));
  fs.unlinkSync(json);
  fs.rmdirSync(temp);
  let calls=0;
  const small = create({window:globalThis,getData:()=>{calls++;return gzipSync(JSON.stringify(catalog)).toString('base64')}});
  const [alpha,beta] = await Promise.all([small.query('1','甲'),small.query('1','乙')]);
  assert.equal(calls,1);
  assert.deepEqual(alpha.lines.map(l=>[l.slot,l.form,l.text,l.clips.length]),[
    [1,0,'',1],[2,0,'第二句',2],[1,6,'同路径不同文本',1],[1,7,'静默',0]]);
  assert.equal(beta.lines[0].owner,3);
  assert.ok(alpha.unresolved);
  assert.deepEqual((await small.query('dynamic:2','甲')).lines.map(l=>[l.text,l.fallback]),[['动态',false],['同路径不同文本',true],['静默',true]]);
  await assert.rejects(small.query('dynamic:../2','甲'));
  const broken = create({window:globalThis,getData:()=>gzipSync('{}').toString('base64')});
  await assert.rejects(broken.query('1','甲'),/格式/);
  await assert.rejects(create({window:globalThis,getData:()=>''}).query('1','甲'));

  const lib = create({window:globalThis,getData});
  const start=performance.now();
  const {lines} = await lib.query('500201','关羽');
  const cold=performance.now()-start;
  assert.deepEqual(lines.map(l=>[l.skill,l.slot,l.text]),[
    [33,1,'关某在此，来者报上名来！'],[33,2,'以忠守心，以义规行！'],[-1,1,'汉室未兴，死而有憾。']]);
  assert.equal(lines[0].clips[0][0],'guanyu04/GuanYu_WuSheng_01.mp3');
  const next=performance.now();
  const variant = (await lib.query('dynamic:700201','界关羽')).lines;
  const warm=performance.now()-next;
  assert.deepEqual([...new Set(variant.map(l=>l.skill))],[685,701,-1]);
  assert.ok(variant.every(l=>!l.fallback));
  for(const [id,label,target] of [[704302,'徐晃',504302],[709701,'卢植',509701],[752601,'皇甫嵩',552601]]){
    const {lines} = await lib.query('dynamic:'+id,label);
    assert.ok(lines.length && lines.every(l=>l.source===target && l.fallback));
  }
  const cao = (await lib.query('652001','曹纯')).lines;
  assert.deepEqual([...new Set(cao.map(l=>l.form))],[0,6]);
  assert.deepEqual(cao.filter(l=>l.skill===-1).map(l=>l.conf),[10642,10646]);
  const first = (await lib.query('1830101','郭汜')).lines.find(l=>l.conf===493&&l.slot===1);
  const second = (await lib.query('560101','郭汜')).lines.find(l=>l.conf===7181&&l.slot===1);
  assert.deepEqual(first.clips,second.clips);
  assert.notEqual(first.text,second.text);
  const unknown=await lib.query('1503101','督邮');
  assert.ok(unknown.unresolved && !unknown.lines.some(l=>l.conf===53));
  assert.equal((await lib.query('191801','孙休')).lines.find(l=>l.conf===11266&&l.slot===2).text,'');
  assert.equal((await lib.query('1830001','李傕')).lines.find(l=>l.conf===492).text,'兵败军散，无再战之力。');
  assert.equal((await lib.query('121502','神张飞')).lines.length,0);
  process.stdout.write('PASS catalog fixtures, M01–M09, cold/warm ms '+cold.toFixed(2)+' / '+warm.toFixed(2)+'\n');
}
main().catch(e=>{process.stderr.write(e.stack);process.exitCode=1});
