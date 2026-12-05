// Pure local rule model. Optimal within this model, not a claim about server rules.
module.exports = function createPeiXiuSolver() {
  const actions = [
    { dir: 1, suit: '红桃', mark: '♥', name: '左', diamond: 0 },
    { dir: 2, suit: '方片', mark: '♦', name: '上', diamond: 1 },
    { dir: 3, suit: '黑桃', mark: '♠', name: '右', diamond: 0 },
    { dir: 4, suit: '梅花', mark: '♣', name: '下', diamond: 0 },
  ];
  function next(pos, dir, cells) {
    const row = Math.floor((pos - 1) / 5), col = (pos - 1) % 5;
    const value = dir === 1 && col > 0 ? pos - 1 : dir === 2 && row > 0 ? pos - 5 :
      dir === 3 && col < 4 ? pos + 1 : dir === 4 && row < 4 ? pos + 5 : 0;
    return cells.has(value) ? value : 0;
  }
  function simulate(map, start, dir, drawn = []) {
    const cells = new Set(map.cells), consumed = new Set(drawn), path = [start];
    let pos = start, move = null;
    for (let n = 0; n < 25; n++) {
      const cell = next(pos, dir, cells);
      if (!cell) break;
      pos = cell; path.push(pos);
      const sp = map.specials.find(row => row[0] === pos);
      if (!move && sp?.[1] === 3 && !consumed.has(pos)) move = sp;
    }
    const slideEnd = pos, forcedAt = path.length;
    if (move) for (let n = 0; n < Math.min(25, move[3] || 0); n++) {
      const cell = next(pos, move[2], cells);
      if (!cell) break;
      pos = cell; path.push(pos);
    }
    return { from: start, to: pos, dir, path, slideEnd, forcedAt, move: move ? move.slice() : null };
  }
  function solve(map, { current = map.start, drawn = [] } = {}) {
    const targets = [...new Set(map.rewards.filter(([cell]) => cell >= 1 && cell <= 25 && map.cells.includes(cell)).map(row => row[0]))].sort((a,b) => a-b);
    if (!map.cells.includes(current) || targets.length > 12) return { status: 'unready', complete: false, actions: [], reason: '起点无效或目标数量不支持' };
    const index = new Map(targets.map((cell,i) => [cell,1 << i])), full = (1 << targets.length) - 1;
    const initialMask = drawn.reduce((mask,cell) => mask | (index.get(cell) || 0),0);
    const initial = { pos: current, mask: initialMask, steps: 0, diamonds: 0, actions: [] };
    const queue = [initial], best = new Map([[current + ':' + initialMask, initial]]);
    let partial = initial, sequence = 0;
    const count = mask => { let n=0; for (;mask;mask&=mask-1) n++; return n; };
    while (queue.length) {
      queue.sort((a,b) => a.steps-b.steps || a.diamonds-b.diamonds || a.sequence-b.sequence);
      const state = queue.shift();
      if (best.get(state.pos + ':' + state.mask) !== state) continue;
      if (count(state.mask) > count(partial.mask)) partial = state;
      if (state.mask === full) return result(state, state.steps ? 'full' : 'no-move');
      for (const action of actions) {
        const consumed = drawn.concat(targets.filter(cell => state.mask & index.get(cell)));
        const segment = simulate(map, state.pos, action.dir, consumed);
        if (segment.path.length <= 1) continue;
        let mask = state.mask;
        for (const cell of segment.path.slice(1)) mask |= index.get(cell) || 0;
        const candidate = { pos: segment.to, mask, steps: state.steps+1, diamonds: state.diamonds+action.diamond,
          actions: state.actions.concat({ ...action, ...segment, step: state.steps+1,
            collected: targets.filter(cell => (mask & index.get(cell)) && !(state.mask & index.get(cell))) }), sequence: ++sequence };
        const key = candidate.pos + ':' + mask, old = best.get(key);
        if (!old || candidate.steps < old.steps || (candidate.steps === old.steps && candidate.diamonds < old.diamonds)) {
          best.set(key, candidate); queue.push(candidate);
        }
      }
    }
    return result(partial, partial.mask !== initialMask ? 'partial' : 'unreachable');
    function result(state, status) {
      return { ...state, status, complete: state.mask === full, targets,
        collected: targets.filter(cell => state.mask & index.get(cell)), model: 'first-undrawn-deferred-v1' };
    }
  }
  function optimalDirections(map, options = {}, solution = solve(map, options)) {
    if (!solution.complete || !solution.steps) return [];
    const current=options.current ?? map.start, drawn=options.drawn || [];
    return actions.flatMap(action => {
      const segment=simulate(map,current,action.dir,drawn);
      if (segment.path.length<=1) return [];
      // Match the search model's consumed-city mask, without mutating official state.
      const collected=solution.targets.filter(cell=>segment.path.slice(1).includes(cell));
      const rest=solve(map,{current:segment.to,drawn:[...new Set(drawn.concat(collected))]});
      if (!rest.complete || rest.steps+1!==solution.steps || rest.diamonds+action.diamond!==solution.diamonds) return [];
      return [{...action,...segment}];
    });
  }
  return Object.freeze({ solve, simulate, optimalDirections, actions: () => actions.map(row => ({ ...row })) });
};
