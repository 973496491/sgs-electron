// Read-only OL map/config/coordinate boundary. No protocol parsing or game requests.
module.exports = function createPeiXiuClient({ getEngine, getScene, getTables, document }) {
  function supports(bg) {
    return !!(bg && (bg.name === 'PeiXiuMapBackground' || bg.resName === 'peixiuSpBg') &&
      bg.mapState && Array.isArray(bg.boardCellSlots) && bg.boardEffectRoot &&
      typeof bg.getMarkerPos === 'function' &&
      ((typeof bg.getBoardPixelWidth === 'function' && typeof bg.getBoardPixelHeight === 'function') ||
        typeof bg.getBoardPixelSize === 'function'));
  }
  const numbers = value => (Array.isArray(value) ? value : String(value || '').split(','))
    .map(Number).filter(Number.isFinite);
  function entries(value, keys) {
    return (Array.isArray(value) ? value : String(value || '').split('|').filter(Boolean)).map(row => {
      if (row && !Array.isArray(row) && typeof row === 'object') return keys.map(([upper, lower]) => Number(row[upper] ?? row[lower]) || 0);
      return numbers(row);
    });
  }
  function parse(raw) {
    if (!raw) return null;
    return { id: Number(raw.CellID ?? raw.cellID ?? raw.id) || 0, name: String(raw.name || ''),
      cells: numbers(raw.Cells ?? raw.cell), start: Number(raw.PreCell ?? raw.precell) || 0,
      specials: entries(raw.SpecialCells ?? raw.spcell, [['CellID','cell'],['EffectID','effect'],['Param1','param1'],['Param2','param2']]),
      rewards: entries(raw.RewardCells ?? raw.Rewards ?? raw.reward, [['CellID','cell'],['RewardID','rewardId']]) };
  }
  function tableRow(table, id) {
    return Array.isArray(table) ? table.find(row => Number(row.ID ?? row.id ?? row.cellID ?? row.CellID) === id) :
      table && (table[id] || Object.values(table).find(row => Number(row?.ID ?? row?.id ?? row?.cellID) === id));
  }
  function read(bg, scene) {
    if (!supports(bg)) return { ok: false, reason: '能力不支持：地图状态、格中心或宽高接口缺失' };
    if (bg.destroyed || scene !== getScene() || !bg.parent || !bg.visible || bg.isScrollDisappearPlaying ||
        bg.isShowingBigMap || bg.boardEffectLayer?.visible === false ||
        (typeof bg.canRenderSmallMap === 'function' && !bg.canRenderSmallMap()))
      return { ok: false, reason: '正常隐藏：原生小地图未显示或正在退出' };
    for (let node = bg; node; node = node.parent) if (node.visible === false || node.alpha === 0)
      return { ok: false, reason: '正常隐藏：父层不可见' };
    const state = bg.mapState, tables = getTables() || {};
    // Prefer the native parsed map, never remove protocol tails or use displayCurrentPos.
    const raw = state.mapConfig || tableRow(tables.cells, Number(state.mapId)), map = parse(raw);
    if (!map || !map.cells.length || !map.cells.includes(Number(state.currentPos)) || !Array.isArray(state.drawnCells))
      return { ok: false, reason: '数据缺失：地图配置或原生位置/已绘制状态未就绪' };
    if (map.id && Number(state.mapId) !== map.id) return { ok: false, reason: '数据缺失：地图身份与配置不符' };
    const drawn = [...new Set(state.drawnCells.map(Number))].sort((a,b) => a-b);
    const digest = JSON.stringify(map);
    return { ok: true, bg, scene, map, mapId: Number(state.mapId), digest,
      current: Number(state.currentPos), drawn,
      // Native final state is already atomic; animation position is display-only.
      animating: !!(bg.isPlayingMoveTween || bg.pendingMapState || bg.movePath?.length || bg.manualMarkerPos),
      key: [state.mapId, digest, state.currentPos, drawn.join(',')].join('#'),
      width: typeof bg.getBoardPixelWidth === 'function' ? bg.getBoardPixelWidth() : bg.getBoardPixelSize(),
      height: typeof bg.getBoardPixelHeight === 'function' ? bg.getBoardPixelHeight() : bg.getBoardPixelSize(),
      reward: id => tableRow((getTables() || {}).rewards, Number(id)) || null,
      center: cell => bg.getMarkerPos(cell) };
  }
  function screen(frame, cell, cellCenter = false) {
    const engine = getEngine(), candidate = cellCenter ? frame.bg.boardCellSlots[cell-1] : null;
    const slot = candidate && !candidate.destroyed && candidate.width>0 && candidate.height>0 &&
      typeof candidate.localToGlobal==='function' ? candidate : null;
    const root = slot || frame.bg.boardEffectRoot;
    const canvas = document.querySelector('#layaCanvas') || document.querySelector('canvas');
    if (!engine?.Point || !engine.stage?.width || !canvas || typeof root.localToGlobal !== 'function') return null;
    const local = slot ? {x:slot.width/2,y:slot.height/2} : frame.center(cell);
    const global = root.localToGlobal(new engine.Point(local.x, local.y));
    const rect = canvas.getBoundingClientRect();
    // localToGlobal includes board scaling/skew; canvas bounds supply CSS scaling/offset.
    return { x: rect.left + global.x / engine.stage.width * rect.width,
      y: rect.top + global.y / engine.stage.height * rect.height };
  }
  function hit(frame, x, y) {
    const engine = getEngine(), root = frame.bg.boardEffectRoot;
    if (!engine?.Point || typeof root.globalToLocal !== 'function') return 0;
    const point = root.globalToLocal(new engine.Point(x, y));
    const w = frame.width / 5, h = frame.height / 5;
    // Invert native skew using transformed row centers; no webpage pixel constants.
    const row = Math.floor(point.y / h);
    if (row < 0 || row >= 5) return 0;
    const first = frame.center(row * 5 + 1), skew = (frame.center(6).x - frame.center(1).x) / h;
    const col = Math.floor((point.x - (first.x - w / 2) - skew * (point.y - first.y)) / w);
    return col >= 0 && col < 5 ? row * 5 + col + 1 : 0;
  }
  function pointerCell(frame, event) {
    const canvas=document.querySelector('#layaCanvas') || document.querySelector('canvas'), engine=getEngine();
    if (!canvas || event.target !== canvas || !engine?.stage) return 0;
    const rect=canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return 0;
    return hit(frame,(event.clientX-rect.left)/rect.width*engine.stage.width,(event.clientY-rect.top)/rect.height*engine.stage.height);
  }
  function routePlacement(frame, fullRoute) {
    const source=frame.bg.boardEffectRoot, engine=getEngine();
    // Native selfLayer follows boardEffectLayer, so a short upward hint in the board
    // layer is hidden by the character. Keep full paths on the board, short hints above it.
    const foreground=frame.bg.selfLayer || frame.bg.selfRoot?.parent;
    if (fullRoute || !foreground || foreground.destroyed || foreground.visible===false ||
        !engine?.Point || !engine.Matrix || typeof source.localToGlobal!=='function' ||
        typeof foreground.globalToLocal!=='function') return {parent:source,matrix:null};
    const points=[[0,0],[1,0],[0,1]].map(([x,y])=>foreground.globalToLocal(source.localToGlobal(new engine.Point(x,y))));
    const [origin,x,y]=points;
    return {parent:foreground,matrix:[x.x-origin.x,x.y-origin.y,y.x-origin.x,y.y-origin.y,origin.x,origin.y]};
  }
  function findBackground() {
    const scene=getScene();
    if (!scene || scene.destroyed) return null;
    const self=scene.SelfSeatUi;
    for (const item of Array.isArray(self?.skillItems)?self.skillItems:[]) if (supports(item?.Skill?.SpecialBackground)) return item.Skill.SpecialBackground;
    // GetSkill reads existing general/equipment/virtual skills; never call the
    // shared-background factory or GetSkillInstance, which may create objects.
    if (typeof self?.Seat?.GetSkill==='function') for (const id of [4021,4022]) {
      try {const bg=self.Seat.GetSkill(id)?.SpecialBackground;if (supports(bg)) return bg;} catch (_) {}
    }
    // A visible shared background lives in the global background layer, outside
    // the game scene. Recover it from the existing display tree after reconnect.
    const queue=[scene,getEngine()?.stage].filter(Boolean),seen=new Set();
    for (let i=0;i<queue.length&&i<4096;i++) {
      const node=queue[i];if (!node || node.destroyed || seen.has(node)) continue;seen.add(node);
      if (supports(node)) return node;
      if (Array.isArray(node._children)) {for (const child of node._children) {if (queue.length>=4096) break;queue.push(child);}}
      else if (typeof node.getChildAt==='function') for (let j=0;j<Number(node.numChildren||0)&&queue.length<4096;j++) queue.push(node.getChildAt(j));
    }
    return null;
  }
  return Object.freeze({ supports, parse, read, screen, cellCenterScreen:(frame,cell)=>screen(frame,cell,true), hit, pointerCell, routePlacement, findBackground, getScene, getEngine });
};
