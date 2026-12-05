const assert = require('node:assert/strict');
const fixture = require('./fixtures/peixiu-20261205.json');
const client = require('../src/adapters/peixiu-client')({});
const solver = require('../src/features/peixiu-solver')();
const costs = [[5,2],[4,2],[6,2],[5,1],[5,0],[5,2],[6,1],[5,1],[6,0],[6,1],[5,2],[6,2],[7,2],[4,1],[7,2],[5,1]];
// Independent breadth-first oracle: enumerate one-card transitions via row/column lists.
function oracle(map, {current=map.start,drawn=[],firstDir=null} = {}) {
  const cities = map.rewards.filter(r => r[0] <= 25).map(r => r[0]);
  const bit = cell => cities.includes(cell) ? 1 << cities.indexOf(cell) : 0;
  let layer = [{ pos: current, mask: drawn.reduce((mask,cell)=>mask|bit(cell),0), diamonds: 0 }], depth = 0;
  const seen = new Map();
  while (layer.length) {
    layer.sort((a,b) => a.diamonds-b.diamonds);
    const future = [];
    for (const state of layer) {
      const key = state.pos + ':' + state.mask;
      if (seen.has(key)) continue;
      seen.set(key,true);
      if (state.mask === (1 << cities.length)-1) return [depth,state.diamonds];
      for (const dir of [1,2,3,4]) {
        if (depth===0 && firstDir!==null && dir!==firstDir) continue;
        let pos = state.pos, mask = state.mask, move;
        const advance = direction => {
          const [r,c] = [Math.floor((pos-1)/5),(pos-1)%5];
          const [dr,dc] = ({1:[0,-1],2:[-1,0],3:[0,1],4:[1,0]})[direction] || [99,99];
          if (r+dr<0 || r+dr>=5 || c+dc<0 || c+dc>=5) return false;
          const value = (r+dr)*5+c+dc+1;
          if (!map.cells.includes(value)) return false;
          pos=value; mask |= bit(pos); return true;
        };
        let moved = false;
        while (advance(dir)) {
          moved=true;
          const special = map.specials.find(r => r[0] === pos && r[1] === 3);
          if (!move && special && !drawn.includes(pos) && !(state.mask & bit(pos))) move=special;
        }
        if (!moved) continue;
        if (move) for (let n=0;n<move[3];n++) if (!advance(move[2])) break;
        future.push({pos,mask,diamonds:state.diamonds+(dir===2?1:0)});
      }
    }
    layer=future; depth++;
  }
  return null;
}
function assertDirections(map, options={}) {
  const best=oracle(map,options), solution=solver.solve(map,options);
  const expected=best&&best[0] ? [1,2,3,4].filter(dir=>{
    const cost=oracle(map,{...options,firstDir:dir});return cost&&cost[0]===best[0]&&cost[1]===best[1];
  }) : [];
  assert.deepEqual(solver.optimalDirections(map,options,solution).map(action=>action.dir),expected,map.name+' all optimal first directions');
}
for (const [i,raw] of fixture.maps.entries()) {
  const map = client.parse(raw), before = JSON.stringify(map), result = solver.solve(map);
  assert(result.complete, raw.name); assert.equal(result.status,'full');
  assert.deepEqual([result.steps,result.diamonds],costs[i],raw.name);
  assert.deepEqual(oracle(map),costs[i],raw.name+' independent optimum');
  assert.deepEqual(result,solver.solve(map),'stable tie order');
  assertDirections(map);
  let pos=map.start, drawn=[];
  for (const action of result.actions) {
    const segment=solver.simulate(map,pos,action.dir,drawn);
    assert.deepEqual(segment.path,action.path); assert.equal(segment.to,action.to);
    for (const cell of action.collected) assert(segment.path.includes(cell));
    drawn.push(...action.collected); pos=segment.to;
    assertDirections(map,{current:pos,drawn});
  }
  assert.equal(JSON.stringify(map),before,'read only');
  assert.equal(solver.solve(map,{drawn:result.targets}).status,'no-move');
}
const ning = client.parse(fixture.maps[15]);
assert.equal(solver.solve(ning).collected.length,4);
assert.deepEqual(solver.solve(ning).actions.map(a=>a.to),[16,18,13,23,22]);
const yi = solver.solve(client.parse(fixture.maps[9]));
assert.equal(yi.actions.at(-1).to,13,'益州末段不能套旧落点');
const synthetic = {id:99,name:'规则边界',cells:[1,2,3,6,8,11,13],start:1,specials:[[2,3,4,2],[3,3,1,1]],rewards:[[2,1],[3,2],[13,3]]};
assert.deepEqual(solver.simulate(synthetic,1,3).path,[1,2,3,8,13],'经过的首个移动格延迟结算，额外不递归');
assert.deepEqual(solver.simulate(synthetic,1,3,[2]).path,[1,2,3,2],'已绘制移动格不再触发，取下一个');
assert.deepEqual(solver.simulate(synthetic,1,3,[2,3]).path,[1,2,3]);
assert.equal(solver.solve({...synthetic,cells:[1,2,3,25],specials:[],rewards:[[2,1],[25,2]]}).status,'partial');
assert.equal(solver.solve({...synthetic,cells:[1,25],rewards:[[25,2]]}).status,'unreachable');
assert.equal(solver.solve({...synthetic,start:25}).status,'unready');
assert.equal(solver.solve({...synthetic,rewards:[]}).status,'no-move');
const tied={id:98,name:'同成本两方向',cells:[1,2,6,7],start:1,specials:[],rewards:[[7,1]]};
assert.deepEqual(solver.optimalDirections(tied).map(action=>action.dir),[3,4]);
assertDirections(tied);
assert.deepEqual(solver.optimalDirections({...synthetic,cells:[1,2,3,25],specials:[],rewards:[[2,1],[25,2]]}),[],'部分收集不伪称最优方向');
assert.deepEqual(solver.optimalDirections({...synthetic,cells:[1,25],rewards:[[25,2]]}),[]);
assert.deepEqual(solver.optimalDirections({...synthetic,start:25}),[]);
assert.deepEqual(solver.optimalDirections(tied,{drawn:[7]}),[]);
let reachableStates=0,unfinishedCompleteStates=0;
for(const raw of fixture.maps){
  const map=client.parse(raw),targets=solver.solve(map).targets,index=new Map(targets.map((cell,i)=>[cell,1<<i]));
  const queue=[{current:map.start,mask:0}],seen=new Set([map.start+':0']);
  for(let cursor=0;cursor<queue.length;cursor++){
    const state=queue[cursor],options={current:state.current,drawn:targets.filter(cell=>state.mask&index.get(cell))};
    const result=solver.solve(map,options),directions=solver.optimalDirections(map,options,result);reachableStates++;
    if(result.complete&&result.steps>0){unfinishedCompleteStates++;assert(directions.length>0,map.name+'可达未完成状态不能漏首方向');}
    for(const action of solver.actions()){
      const segment=solver.simulate(map,state.current,action.dir,options.drawn);if(segment.path.length<=1)continue;
      const mask=segment.path.reduce((value,cell)=>value|(index.get(cell)||0),state.mask),key=segment.to+':'+mask;
      if(!seen.has(key)){seen.add(key);queue.push({current:segment.to,mask});}
    }
  }
}
process.stdout.write('PASS '+reachableStates+'个模型可达状态，其中'+unfinishedCompleteStates+'个可全收集的未完成状态均有首方向。\n');
process.stdout.write('裴秀16州最优成本、独立BFS、逐段回放、全部同成本首方向、宁州/益州与特殊格边界通过。\n');
