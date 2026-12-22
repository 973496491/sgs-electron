// Native OL response controls. Own only the extra button and the geometry we change.
module.exports = function createWuxieButtons({ getEngine, onPress, onError }) {
  let current = null;
  const owner = node => node?.parent || node?.render;
  const ready = (node, parent) => node && !node.destroyed && node.visible !== false &&
    owner(node) === parent && node.width > 0 && node.height > 0;
  const gap = 30;
  function restore(item) {
    for (const [node, move] of item.moved) {
      if (!node.destroyed && owner(node) === item.parent && node.x === move.placed) node.x = move.original;
    }
    item.moved.clear();
  }
  function remove() {
    const item = current;
    if (!item) return;
    current = null;
    for (const undo of item.undo) undo();
    restore(item);
    const { parent, extra, flat } = item;
    if (!extra || extra.destroyed) return;
    extra.off(item.click, item, item.handler);
    if (flat) {
      if (!parent.destroyed && extra.render === parent) parent.removeDrawChild(extra);
    } else {
      extra.removeSelf();
      extra.destroy(true);
    }
  }
  function fit(item) {
    const { anchor, before, parent, extra, moved, flat } = item;
    if (!ready(anchor, parent) || parent.destroyed || parent.visible === false ||
        anchor.enabled === false || extra.destroyed) return remove();
    const next = new Map();
    const base = node => {
      const move = moved.get(node);
      return move && node.x === move.placed ? move.original : node.x;
    };
    const original = base(anchor);
    // Leave OK and all widths untouched. Any other choices before Cancel keep their own spacing.
    const x = ready(before, parent) ? before.x + before.width + gap : original;
    const extraX = x + anchor.width + gap;
    next.set(anchor, { original, placed: x });
    // Ignore is a different native action. It always follows the new control,
    // even when its old coordinate lies under Cancel or the row just relaid out.
    const controls = flat ? parent.btns : parent.btnList;
    const ignore = parent.btnIgnoreWuxie || controls.find(node => node?.name === "btnIgnoreWuxie");
    let right = extraX + anchor.width;
    if (ready(ignore, parent)) {
      next.set(ignore, { original: base(ignore), placed: right + 20 });
      right += 20 + ignore.width;
    }
    for (const node of controls) {
      if (!ready(node, parent) || node === anchor || node === before || node === ignore ||
          base(node) <= original || node.y >= anchor.y + anchor.height || node.y + node.height <= anchor.y) continue;
      const placed = Math.max(base(node), right + 20);
      next.set(node, { original: base(node), placed });
      right = placed + node.width;
    }
    for (const [node, move] of moved) {
      if (!next.has(node) && !node.destroyed && owner(node) === parent && node.x === move.placed) node.x = move.original;
    }
    item.moved = next;
    for (const [node, move] of next) if (node.x !== move.placed) node.x = move.placed;
    if (extra.width !== anchor.width || extra.height !== anchor.height) extra.size(anchor.width, anchor.height);
    if (extra.x !== extraX || extra.y !== anchor.y) extra.pos(extraX, anchor.y);
  }
  // Give native layout its original coordinates. Reapply only after the new row is ready.
  function watch(item, name, relayout) {
    const parent = item.parent, fn = parent[name];
    if (typeof fn !== "function") return;
    const descriptor = Object.getOwnPropertyDescriptor(parent, name);
    function wrapper(...args) {
      if (current !== item || this !== parent) return fn.apply(this, args);
      if (relayout) restore(item);
      else remove();
      const result = fn.apply(this, args);
      if (relayout && current === item) {
        try { fit(item); } catch (error) { onError(error); }
      }
      return result;
    }
    Object.defineProperty(parent, name, { configurable: true, writable: true, value: wrapper });
    item.undo.push(() => {
      if (parent[name] !== wrapper) return;
      if (descriptor) Object.defineProperty(parent, name, descriptor);
      else delete parent[name];
    });
  }
  function show(prompt, key) {
    const { anchor, before, kind } = prompt;
    const parent = owner(anchor);
    if (current && (current.key !== key || current.anchor !== anchor || current.before !== before ||
        current.parent !== parent || current.extra.destroyed)) remove();
    if (current) return fit(current);
    if (!parent || !ready(anchor, parent)) return;
    const flat = kind === "bar";
    const extra = new anchor.constructor();
    const click = getEngine().Event.CLICK;
    const item = current = { anchor, before, key, parent, flat, extra, click, moved: new Map(), undo: [] };
    item.handler = event => {
      event?.stopPropagation?.();
      if (current === item) onPress(item);
    };
    extra.name = "xcCancelAllWuxie";
    if (flat) {
      const skins = anchor.skins?.length ? anchor.skins :
        ["selfSeatOkBtn_normal", "selfSeatOkBtn_over", "selfSeatOkBtn_down", "selfSeatOkBtn_disabled"];
      extra.InitSkin(...skins);
      parent.initBtnLabel(extra, "全部取消");
    } else {
      // SpellOptSelectButton initializes its native skin and filter in the constructor.
      // Never copy its Data: the selector would then execute a second native command.
      if (anchor.skins?.length && anchor.skins[0] !== extra.skins?.[0]) extra.InitSkin(...anchor.skins);
      extra.label = "全部取消";
    }
    extra.labelSize = Math.min(anchor.labelSize || anchor.textField?.fontSize || 16,
      Math.max(10, Math.floor((anchor.width - 6) / 4)));
    extra.enabled = extra.visible = true;
    extra.on(click, item, item.handler);
    if (flat) parent.addDrawChild(extra, 1);
    else parent.addChild(extra);
    watch(item, "layout", true);
    watch(item, flat ? "Reset" : "clearBtns", false);
    if (!flat) watch(item, "Hide", false);
    watch(item, "destroy", false);
    fit(item);
  }
  return { show, remove, visible: () => !!current };
};
