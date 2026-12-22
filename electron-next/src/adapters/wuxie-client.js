// Read the live OL controls. Keep native objects in this renderer; only plain match state crosses IPC.
module.exports = function createWuxieClient({ getLaya, getPage, isActive }) {
  const list = value => Array.isArray(value) ? value : [];
  const id = value => /^[1-9]\d{0,19}$/.test(String(value)) ? String(value) : "";
  const visible = node => node && !node.destroyed && node.visible !== false;
  const enabled = node => visible(node) && !node.disabled && (node.enabled ?? node._enabled) === true;
  const skill = value => Number(value?.SkillId ?? value?.ID);
  function lookup(api, name) {
    try { return api.class?.(name); } catch (_) { return null; }
  }
  function tableId(model) {
    return id(model?.TableId) || id(model?.TableSetting?.TableID) ||
      id(model?.TableSimpleInfo?.TableID) || id(model?.TableSimpleInfo?.TableId);
  }
  function roomOf(api, manager) {
    const direct = tableId(lookup(api, "RoomControler"));
    if (direct) return direct;
    // The desktop facade sometimes misses the room listener after a reconnect.
    const events = manager.proxy?._events;
    for (const name of ["ClientSitdownRep", "ClientTableinfoRep", "GsCModifyUserseatNtf"]) {
      const handlers = events?.[name];
      for (const handler of Array.isArray(handlers) ? handlers : [handlers]) {
        const owner = handler?.caller;
        if (owner?.TabbleSeatInfos && tableId(owner)) return tableId(owner);
      }
    }
    return "";
  }
  function blocksResponse(windows) {
    const popup = windows?.CurrentGameWindow;
    if (!visible(popup) || !popup.parent) return false;
    const instance = name => windows.GetInstanceWindow?.(name) ?? windows.WindowInstanceDict?.get?.(name);
    // The pool remains visible for the whole trick. UpdateWindow(2) changes the
    // title to the Wuxie question, while UpdateWindow(5) starts card selection.
    const mushroom = instance("WuGuMushroomWindow") === popup;
    if (!mushroom && instance("WuGuFengDengWindow") !== popup) return true;
    if (mushroom && popup._myCurrentSeat) return true;
    const title = popup.descText?._innerHTML ?? popup.descText?.innerHTML ?? popup.DescText;
    if (typeof title === "string" && title.trim()) {
      const text = title.replace(/<[^>]*>|\s/g, "");
      return !text.endsWith("询问无懈可击");
    }
    // Some builds expose a write-only HTML label. The live native response
    // controls must still prove skill 13. Never turn a draft selection into a pass.
    return !!popup.currentSeat;
  }
  function promptOf(ui, seat, hand, scene) {
    const selector = ui.spellSelector;
    if (visible(selector) && selector.visible === true) {
      if ((selector.seat && selector.seat !== seat) || typeof selector.btnClick !== "function") return null;
      const buttons = list(selector.btnList).filter(enabled);
      const data = node => node.Data ?? node.data;
      const choices = buttons.map(button => {
        const trigger = data(button)?.callBackParams?.[0];
        return Number(trigger?.Spell?.ID ?? trigger?.SpellId ?? trigger?.FirstTriggerParam?.SpellId);
      }).filter(value => value > 0);
      if (skill(selector.spell) !== 13 && (!choices.length || choices.some(value => value !== 13))) return null;
      const cancel = buttons.find(button => {
        const item = data(button);
        return item?.sendData === 255 || (item?.label === "取消" && item.callBackParams?.[0] === null);
      });
      if (!cancel || !cancel.parent || cancel.parent !== selector) return null;
      const before = selector.btnList.slice(0, selector.btnList.indexOf(cancel)).reverse()
        .find(node => visible(node) && node !== selector.btnIgnoreWuxie && node.name !== "btnIgnoreWuxie" &&
          node.parent === selector && node.y === cancel.y);
      return { anchor: cancel, before, kind: "selector",
        refs: [selector, selector.spell, cancel, ...buttons.map(data)],
        invoke: () => selector.btnClick(cancel) };
    }
    const bar = ui.getButtonBar?.() ?? ui.Ai ?? ui.buttonBar;
    const context = hand.SelectContext ?? hand.selectCardContext;
    if (!context || !visible(bar) || bar.visible !== true || typeof bar.Button_Click !== "function" ||
        (bar.seat && bar.seat !== seat) || context.Purpose === "pindian") return null;
    if (Number(context.SpecifySkillId) !== 13 && skill(context.Skill) !== 13 &&
        skill(context.CardSelector?.AttackSkill) !== 13) return null;
    const cancel = list(bar.btns).find(button => button.name === "btnCancel" && enabled(button));
    // OL flat buttons keep their drawing owner in render, not parent.
    if (!cancel || (cancel.parent || cancel.render) !== bar ||
        !list(bar.resultFuncs).some(fn => typeof fn === "function")) return null;
    const before = list(bar.btns).find(node => visible(node) && node.name === "btnOK");
    return { anchor: cancel, before, kind: "bar",
      refs: [bar, cancel, bar.resultFuncs, ...bar.resultFuncs, context, context.CardSelector,
        context.Skill, context.CardSelector?.AttackSkill, scene.seatContainer?.selectContext],
      invoke: () => bar.Button_Click(cancel) };
  }
  function read() {
    const api = getLaya(), scene = api.gamescene || api.scene;
    const ui = scene?.SelfSeatUi ?? scene?.selfSeatUI;
    const hand = ui?.cardContainer ?? ui?.CardContainer, seat = ui?.Seat ?? ui?.seat;
    const manager = scene?.Manager;
    if (!visible(scene) || !visible(ui) || !manager || !hand || hand.destroyed || seat?.IsSelf !== true ||
        (hand.Seat && hand.Seat !== seat) || (manager.SelfSeat && manager.SelfSeat !== seat) ||
        (manager.GameControler?.GameScene && manager.GameControler.GameScene !== scene) ||
        !isActive(scene) || scene.IsPause || scene.replayBar || scene.gameOverMsg || scene.isNormalOver ||
        scene.SceneName === "PokerTableGameScene" || seat.IsDead || seat.IsAiControl || ui.viewer) return null;
    const context = lookup(api, "GameContext") ?? getPage()?.GameContext;
    if (context?.SelfSeat && context.SelfSeat !== seat) return null;
    for (const value of [scene, manager, context]) {
      if (value && (value.IsGameOver || value.IsViewer || value.IsMatchOB || value.IsPokerDDZ ||
          value.IsReplay === true || value.IsViewerOrReplay?.() || value.CanOperationInGame?.() === false)) return null;
    }
    const room = roomOf(api, manager);
    const index = Number(seat.Index ?? seat.index);
    const clientId = model => id((model?.PlayerInfo ?? model?.playerInfo)?.ClientId);
    const account = clientId(seat);
    if (!room || !account || !Number.isInteger(index) || index < 0 || index >= 32) return null;
    const self = id(context?.CurrentPlayer?.ClientId ?? lookup(api, "Self")?.ClientId);
    if (self && self !== account) return null;
    const roster = Array(32).fill("");
    function record(model) {
      const pos = Number(model?.Index ?? model?.index);
      if (Number.isInteger(pos) && pos >= 0 && pos < 32) roster[pos] = clientId(model) || roster[pos];
    }
    list(manager.Seats ?? context?.Seats).forEach(record);
    for (const other of list(scene.seatContainer?.seatUIs)) record(other?.Seat ?? other?.seat);
    if (roster[index] !== account) return null;
    const prompt = blocksResponse(lookup(api, "WindowManager")) ? null : promptOf(ui, seat, hand, scene);
    return { scene, seat, room, index, account, roster, prompt };
  }
  return { read };
};
