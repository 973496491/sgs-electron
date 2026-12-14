// Read-only view of the current native seat/skill; never constructs skills or selects cards.
module.exports = function createShiXiClient({ getLaya, getEngine, getPage, isEnabled, getSkillInfo, isMatchActive = () => true }) {
  function resolveContext(laya, scene, seat, container) {
    let allowManager = true;
    // The facade can be unavailable or refer to a different game window.
    for (const get of [() => laya?.class?.('GameContext'),
      () => getEngine?.()?.Browser?.window?.GameContext, () => getPage?.()?.GameContext]) {
      try {
        const context = get();
        const self = context?.SelfSeat;
        if (seat && self === seat) return context;
        if (self || context?.IsViewer || context?.IsMatchOB || context?.IsPokerDDZ || context?.IsViewerOrReplay?.())
          allowManager = false;
      } catch (_) {}
    }
    // On the desktop client all three exports can be missing. TableGameScene's own
    // manager and hand container both point to the live seat even in that case.
    const manager = scene?.Manager;
    if (allowManager && seat && manager?.SelfSeat === seat && container?.Seat === seat &&
        scene.SceneName === 'TableGameScene' && scene.gameToolbar && !scene.gameToolbar.destroyed)
      return manager;
    return null;
  }
  function currentScene(laya) {
    // gamescene additionally depends on SceneManager.IsGameScene, which can lag a scene change.
    for (const key of ['gamescene', 'scene']) {
      try {
        const scene = laya?.[key];
        if (scene && !scene.destroyed && scene.SelfSeatUi && scene.Manager?.IsGameOver !== true)
          return scene;
      } catch (_) {}
    }
    return null;
  }
  function read() {
    try {
      const laya = getLaya(), scene = currentScene(laya), self = scene?.SelfSeatUi;
      const container = self?.cardContainer, seat = self?.seat ?? self?.Seat ?? container?.Seat;
      const context = resolveContext(laya, scene, seat, container);
      const contextSource = !context ? 'none' : context === scene.Manager ? 'scene.Manager' : 'GameContext';
      const frame = { scene, context, contextSource, seat, container, gameId: context?.LastGameID,
        skill: seat?.GetGeneralSkill?.(3872), uis: Array.isArray(container?.cardUis) ? container.cardUis : [] };
      if (!scene || scene.destroyed || !seat || !container || container.destroyed)
        return { ...frame, reason: 'not-ready', detail: '等待本人座位或手牌容器' };
      if (!context || seat.IsSelf !== true || (container.Seat && container.Seat !== seat))
        return { ...frame, reason: 'not-ready', detail: '本人座位与上下文未对齐' };
      if (!isMatchActive(scene, seat)) return { ...frame, reason: 'unsupported-scene', detail: '对局未开始或已结束' };
      // Native viewer badge and replay toolbar are created by the scene even without GameContext.
      if (self.viewer || scene.replayBar || context.IsPokerDDZ || context.IsViewer || context.IsMatchOB ||
          context.IsViewerOrReplay?.() || frame.uis.some(ui => ui?.isPokerCardFace || ui?.IsPokerCardFace))
        return { ...frame, reason: 'unsupported-scene', detail: '扑克、观战或回放' };
      if (!isEnabled()) return { ...frame, reason: 'disabled' };
      // GetGeneralSkill resolves only this seat. A late SkillCard.Seat must not hide its Map.
      const owner = frame.skill?.Seat;
      if (!frame.skill || (owner && owner !== seat))
        return { ...frame, reason: 'no-skill', detail: owner ? '技能归属不符' : '本人未取得3872实例' };
      const map = frame.skill.flowerSkillMap;
      if (!map || typeof map.get !== 'function' || typeof map.forEach !== 'function')
        return { ...frame, reason: 'map-not-ready' };
      // The native base keeps the last Datas. A zero snapshot received before our
      // hooks were installed also leaves ShiXi's old Map intact; never revive it.
      const last = frame.skill.roleDataResponseDatas;
      if (Array.isArray(last) && last.length >= 3 && last[2] === 0)
        return { ...frame, map, reason: 'no-record' };
      return { ...frame, map, reason: map.size ? 'ready' : 'no-record' };
    } catch (error) { return { reason: 'not-ready', detail: '读取异常 ' + String(error?.message || error).slice(0, 140), uis: [] }; }
  }
  function label(frame, ui) {
    const card = ui?.Card;
    const cardId = Number(card?.CardId);
    if (!frame.map || !frame.uis.includes(ui) || ui.destroyed || !card || card.IsVirtualCard ||
        card.IsEmpty || !Number.isInteger(cardId) || cardId <= 0) return { text: '', reason: '非实体牌' };
    // Native GetHandCard searches HandCards only. UI reconstruction can replace the model reference.
    const hand = typeof frame.seat.GetHandCard === 'function'
      ? frame.seat.GetHandCard(cardId)
      : frame.seat.HandCards?.find(item => Number(item?.CardId) === cardId);
    if (!hand?.IsInHand || hand.IsVirtualCard || hand.IsEmpty ||
        (card.Seat && card.Seat !== frame.seat) || (hand.Seat && hand.Seat !== frame.seat))
      return { text: '', reason: '未匹配本人手牌' };
    const flower = Number(hand.CardFlower);
    if (!Number.isInteger(flower) || flower < 1 || flower > 4) return { text: '', reason: '花色无效' };
    const id = frame.map.get(flower);
    if (!Number.isInteger(id) || id <= 0) return { text: '', reason: '花色未记录' };
    let info;
    try { info = getSkillInfo(id); } catch (_) {}
    const name = typeof info?.name === 'string' ? info.name.trim() : '';
    if (!name) return { text: '', reason: 'missing-name', id };
    const chars = Array.from(name);
    const labelName = chars.length === 4 ? chars.slice(0, 2).join('') : name;
    return { text: '[拾昔]' + labelName };
  }
  return Object.freeze({ read, label, getSkillType: () => getLaya()?.class?.('ShiXi') });
};
