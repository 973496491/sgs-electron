// Waiting-room controls only. The match queue and the host's Start button have different semantics.
module.exports = function createRoomReadyClient({ getLaya }) {
  const id = value => /^[1-9]\d{0,19}$/.test(String(value)) ? String(value) : "";
  const parent = node => node.parentContainer ?? node.parent ??
    (typeof node.render === "object" ? node.render : null);
  function visible(node) {
    if (!node || !parent(node)) return false;
    for (let n = node, depth = 0; n && depth < 32; n = parent(n), depth++) {
      if (n.destroyed || n.visible === false || n.renderVisible === false) return false;
    }
    return true;
  }
  function read() {
    const laya = getLaya(), scene = laya?.scene, ui = scene?.startUI;
    if (!ui?.readyBtn || !ui.cancelBtn || !ui.startBtn || !visible(ui) || scene.destroyed ||
        ui.startBtn.visible || scene.IsViewer || scene.IsMatchOB || scene.replayBar) return null;
    if (laya.class("SceneManager")?.IsTableScene === false) return null;
    const rc = ui.rc;
    if (!rc || rc.IsGameStart !== false || rc.MasterIsSelf || rc.isReconnected || rc.SearchRoomStatus) return null;
    const account = id(laya.class("Self", true)?.ClientId);
    const master = id(rc.TableSimpleInfo?.MasterUserId);
    const room = id(rc.TableId) || id(rc.TableSimpleInfo?.TableID) || id(rc.TableSetting?.TableID);
    if (!account || !master || master === account || !room) return null;
    const mine = rc.GetTableSeatInfoByUserId(Number(account));
    if (!mine || mine.IsViewer || mine.IsMaster || id(mine.ClientId) !== account ||
        typeof mine.IsReady !== "boolean" || !Number.isInteger(mine.SeatID)) return null;
    const roster = Array(32).fill("");
    if (typeof rc.TabbleSeatInfos?.forEach !== "function") return null;
    rc.TabbleSeatInfos.forEach((_, seat) => {
      const i = seat?.SeatID;
      if (Number.isInteger(i) && i >= 0 && i < roster.length && !seat.IsViewer) roster[i] = id(seat.ClientId);
    });
    if (roster[mine.SeatID] !== account) return null;
    const ready = mine.IsReady;
    const status = ready ? (ui.constructor.BTN_TYPE_CANCLE ?? 3) : (ui.constructor.BTN_TYPE_READY ?? 2);
    const button = ready ? ui.cancelBtn : ui.readyBtn;
    const other = ready ? ui.readyBtn : ui.cancelBtn;
    const popup = laya.class("WindowManager")?.CurrentGameWindow;
    const blocked = popup && popup !== ui && popup.modal !== false && visible(popup);
    const available = !blocked && ui.currentBtnStatue === status && !other.visible &&
      button.visible === true && visible(button) && (button.enabled ?? button._enabled) === true &&
      !button.disabled && !button.gray && !button.Gray;
    return { scene, ui, rc, mine, account, master, room, seat: mine.SeatID, roster, ready,
      button: available ? button : null };
  }
  function press(frame, ready) {
    const button = frame.button;
    if (!button || frame.ready === ready || button !== (ready ? frame.ui.readyBtn : frame.ui.cancelBtn)) return false;
    // Let the original handlers perform their own mode, confirmation and eligibility checks.
    if (button.IsFlatButton && typeof button.onClick === "function") { button.onClick(); return true; }
    return typeof button.event === "function" && button.event("click", button) !== false;
  }
  return { read, press };
};
