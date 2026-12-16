// OL PingJianWindow adapter. Reads the live window; never constructs a game window.
module.exports = function createXuShaoClient({ getLaya, getEngine, document, getPage = () => document?.defaultView, getMerits = () => null, getSpellName = () => null }) {
  // Ordinary Config.sgs verified 2026-12-05; current + historical fallback for unloaded config.
  // Each tuple: XSPJ.id, name, spell, skill name. Live config replaces this entire fallback.
  const lexicon = [[110,"年轻的贤君",872,"制衡"],[760,"江表之力牧",921,"魄袭"],[190,"高贵的名门",102,"乱击"],[497,"街亭之殇",236,"散谣"],[284,"曹魏的谋主",423,"奇策"],[1023,"慨然永怀",3266,"观骨"],[720,"虎豹骑首",3691,"缮甲"],[682,"北地枪王",830,"雄乱"],[1014,"双剑化龙",3253,"剑合"],[1205,"乱世谋焚",3510,"焚城"],[862,"洞悉先机者",3190,"乱武"],[1192,"瀚海鲸波",3503,"平端"],[931,"勒格诗惹",3107,"蛮王"],[1382,"坚朴的忠相",3672,"募讨"],[1457,"火神的祝佑",4009,"刃掣"],[592,"螳臂当车",280,"鼓舌"],[1392,"利刃风骑",3804,"整兵"],[1375,"以时进讨",3772,"平讨"],[1364,"帷幄擎炬",3750,"迁附"],[1245,"一战天下定",3564,"西向"],[1098,"社稷之器",3352,"蓄发"],[961,"朗朗日月",3157,"清议"],[940,"鬼斧神工",11003,"神工"],[1149,"相机而动",3408,"离论"],[851,"花俏蛮娇",9010,"蛮嗣"],[1398,"天阶登志",3822,"移势"],[1468,"雅量之魁英",4025,"醉锋"],[1046,"中才之相",3328,"晏如"],[1246,"踌躇的孤雁",3566,"逐北"],[1229,"地载十六州",4023,"采风"],[1288,"万夫之勇",3622,"轮战"],[1252,"良平之奇",3574,"完策"],[1416,"伊侍佐佑",3854,"择行"],[1344,"狂才傲世",3707,"狂狷"],[620,"社稷的先驱",377,"筹策"],[90,"早终的先知",52,"遗计"],[412,"治世之能臣",717,"奸雄"],[235,"天下归心",310,"归心"],[354,"法不容情",445,"御策"],[1059,"机捷谈笑",3321,"惶汗"],[1225,"委蛇两端",3539,"恇守"],[204,"霸业继承者",106,"放逐"],[1256,"无愆垣下",3581,"临节"],[181,"驱虎吞狼",93,"节命"],[923,"慧眼识君",3098,"烈节"],[1177,"神通妙算",3492,"称象"],[557,"天资的明君",730,"恢拓"],[1378,"垂宪后叶",763,"殚心"],[1032,"魁立倾厦",3273,"谏旋"],[1233,"尔卜尔筮",3547,"蓍算"],[1156,"才惠双绝",3845,"理贤"],[783,"省身明德",946,"省身"],[1230,"红烛垂泪",3543,"思泣"],[841,"仰观太虚",988,"雅士"],[435,"恃才放旷",206,"鸡肋"],[420,"心吞三国",718,"反馈"],[1394,"环佩解君",3810,"妙心"],[120,"绝世的舞姬",67,"闭月"],[133,"固若金汤",370,"据守"],[298,"归汉的才女",265,"默识"],[296,"鬼神之勇",373,"励战"],[361,"狂直之士",453,"直言"],[674,"临难死义",818,"罪论"],[1181,"意前笔启",3483,"诫厉"],[1102,"炎志灼心",3395,"燃己"],[1332,"歧路也汤汤",3693,"苦渡"],[401,"大义不惜",472,"秘计"],[1363,"烛照官渡",3752,"焚巢"],[1477,"后后嘉荣",4039,"追忆"],[678,"扣弦的豪将",826,"镇骨"],[1325,"坚争抗壮",3684,"义叱"],[765,"小家碧玉",958,"飘零"],[1090,"遐雁归迩",3511,"联句"],[1011,"详阴阳之妙",3903,"天候"],[893,"制霸南中",3066,"再起"],[884,"武侯长史",3053,"狷狭"],[1003,"天行有常",3233,"星卜"],[965,"冠宇啸北",3165,"襄戍"],[539,"雄长百越",262,"避乱"],[109,"年轻有为",872,"制衡"],[307,"恃才傲物",236,"散谣"],[1206,"坼地摧天",3510,"焚城"],[861,"帷幄之至妙",3190,"乱武"],[812,"文明皇后",7017,"宴戏"],[962,"明皎月影",3157,"清议"],[939,"百炼成钢",11003,"神工"],[95,"纠结之心",699,"仁德"],[1063,"黄鹤于飞",3328,"晏如"],[1130,"雅量弘博",4023,"采风"],[1465,"涓流汇海",4016,"心幽"],[1033,"狂谋谬算",3275,"失路"],[91,"手眼通天",718,"反馈"],[274,"金璧之才",265,"默识"],[360,"微妙玄通",453,"直言"],[675,"魂壮绵竹",818,"罪论"],[1167,"衣褐鲜食",472,"秘计"],[822,"景献皇后",7026,"才媛"],[1004,"观星知命",3233,"星卜"],[538,"龙度亭侯",262,"避乱"]];
  // Visual leases are independent of the optional native drag observer.
  const highlights = new Map();
  // Weak keys retain stable assignments across toggles without retaining old windows.
  const boardColors = new WeakMap();
  const meritPalette = ["#60C5FF", "#D95AC7", "#258A61", "#E47735", "#7860C7", "#C44356", "#158EAD", "#7A8E29", "#925B37"];
  function meritColor(frame, arcId) {
    let scope = boardColors.get(frame.board);
    if (!scope || scope.words !== frame.wordsIdentity || scope.scene !== frame.scene) {
      scope = { words: frame.wordsIdentity, scene: frame.scene, colors: new Map() };
      boardColors.set(frame.board, scope);
    }
    if (!scope.colors.has(arcId)) {
      const index = scope.colors.size;
      // Current four/five-character merits fit nine disjoint groups in 36 cells.
      // Expand in hex (also supported by native Laya text) if future data exceeds that.
      let color = meritPalette[index];
      if (!color) {
        const hue = ((index - meritPalette.length) * 137.508) % 360;
        const channel = n => {
          const k = (n + hue / 30) % 12;
          return Math.round(255 * (0.48 - 0.32 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
        };
        color = "#" + channel(0) + channel(8) + channel(4);
      }
      scope.colors.set(arcId, color);
    }
    return scope.colors.get(arcId);
  }
  let eggScope = null;
  function liveScope(scope) {
    return scope.live && !scope.board.destroyed && scope.board.WordsStr === scope.words;
  }
  function suppressEggNodes(scope) {
    if (!liveScope(scope)) return;
    const board = scope.board;
    for (const index of board.hideIds || []) revealEggText(scope, index);
    const nodes = new Set((board.items || []).map(ui => ui?.hideTex).concat(board.eggHideSps || [], board.eggHideEffs || []));
    for (const index of board.helpIds || []) if (nativeType(board, index) === 3) nodes.add(board.items?.[index]?.spEff);
    for (const [node, alpha] of Array.from(scope.nodes)) if (!nodes.has(node)) {
      if (!node.destroyed && node.alpha === 0) node.alpha = alpha;
      scope.nodes.delete(node);
    }
    for (const node of nodes) {
      if (!node || node.destroyed) continue;
      if (!scope.nodes.has(node)) scope.nodes.set(node, node.alpha);
      node.alpha = 0;
    }
  }
  function clearEggs() {
    const scope = eggScope; eggScope = null;
    if (!scope) return;
    scope.live = false;
    for (const hook of scope.hooks) {
      if (hook.target[hook.name] !== hook.wrapper) continue;
      if (hook.descriptor) Object.defineProperty(hook.target, hook.name, hook.descriptor);
      else delete hook.target[hook.name];
    }
    for (const [ui, hook] of scope.hideHooks) {
      const current = Object.getOwnPropertyDescriptor(ui, "Hide");
      if (current?.set !== hook.setter || current?.get !== hook.getter) continue;
      if (hook.original) Object.defineProperty(ui, "Hide", hook.original);
      else delete ui.Hide;
    }
    if (!scope.board.destroyed && scope.board.WordsStr === scope.words) {
      for (const [ui, entry] of scope.revealed) {
        if (!ui.destroyed && scope.board.items?.[entry.index] === ui && ui.topTxt === entry.text &&
            ui.topTxt.visible === true && scope.board.hideIds?.includes(entry.index) &&
            nativeType(scope.board, entry.index) !== 1) ui.Hide = true;
      }
    }
    scope.hideHooks.clear(); scope.revealed.clear();
    if (!scope.board.destroyed && scope.board.WordsStr === scope.words && scope.board.preHideIds === scope.maskedPreHide) scope.board.preHideIds = scope.originalPreHide;
    for (const [node, alpha] of scope.nodes) if (!node.destroyed && node.alpha === 0) node.alpha = alpha;
    scope.nodes.clear();
    // UpdateUI(3) now returns early, so replay only gray loops we actually skipped.
    // Resolve the current method after uninstall so later wrappers remain in control.
    const current = read();
    if (current?.board === scope.board && current.scene === scope.scene && current.wordsIdentity === scope.words) {
      for (const [ui, entry] of scope.skippedHelp) {
        if (!ui.destroyed && scope.board.items?.[entry.index] === ui &&
            ui.spEff === entry.effect && !ui.spEff?.destroyed && ui.type === 3 &&
            nativeType(scope.board, entry.index) === 3) ui.playGrayEff();
      }
    }
    scope.skippedHelp.clear();
  }
  function installVisualHook(scope, target, name, intercept) {
    if (scope.hooks.some(hook => hook.target === target && hook.name === name)) return;
    const original = target[name];
    if (typeof original !== "function") return;
    const descriptor = Object.getOwnPropertyDescriptor(target, name);
    const wrapper = function (...args) {
      if (this !== target || !liveScope(scope)) return original.apply(this, args);
      return intercept(original, this, args);
    };
    Object.defineProperty(target, name, { configurable: true, writable: true, enumerable: descriptor?.enumerable || false, value: wrapper });
    scope.hooks.push({ target, name, descriptor, wrapper });
  }
  function installHelpHooks(scope) {
    for (const [index, ui] of (scope.board.items || []).entries()) if (ui) {
      installEggHideHook(scope, ui, index);
      installVisualHook(scope, ui, "playGrayEff", (original, target, args) => {
        if (scope.board.items[index] === target && nativeType(scope.board, index) === 3) {
          scope.skippedHelp.set(target, { index, effect: target.spEff });
          return;
        }
        scope.skippedHelp.delete(target);
        return original.apply(target, args);
      });
    }
  }
  function revealEggText(scope, index) {
    const board = scope.board, ui = board.items?.[index];
    if (!liveScope(scope) || currentWindow() !== board || getLaya()?.gamescene !== scope.scene ||
        !board.hideIds?.includes(index) || nativeType(board, index) === 1 ||
        !ui || ui.destroyed || !ui.topTxt || ui.topTxt.destroyed) return;
    scope.revealed.set(ui, { index, text: ui.topTxt });
    // Keep the real board text, not the underlying duplicate button label.
    ui.topTxt.visible = true;
    if (ui.textField) ui.textField.visible = false;
  }
  function installEggHideHook(scope, ui, index) {
    if (scope.hideHooks.has(ui)) return;
    const original = Object.getOwnPropertyDescriptor(ui, "Hide");
    let owner = ui, descriptor = original;
    while (!descriptor && (owner = Object.getPrototypeOf(owner))) descriptor = Object.getOwnPropertyDescriptor(owner, "Hide");
    if (typeof descriptor?.set !== "function" || original?.configurable === false) return;
    const nativeSet = descriptor.set, getter = descriptor.get;
    const setter = function (hidden) {
      nativeSet.call(this, hidden);
      if (this === ui && hidden && scope.board.items?.[index] === ui) revealEggText(scope, index);
    };
    Object.defineProperty(ui, "Hide", { configurable: true, enumerable: descriptor.enumerable, get: getter, set: setter });
    scope.hideHooks.set(ui, { original, setter, getter });
  }
  function finalizeHidden(scope, index) {
    if (Number.isInteger(index)) revealEggText(scope, index);
    suppressEggNodes(scope);
  }
  function hideEggs(frame) {
    if (currentWindow() !== frame.board || frame.board.destroyed || frame.board.WordsStr !== frame.wordsIdentity) { clearEggs(); return; }
    if (!eggScope || eggScope.board !== frame.board || eggScope.words !== frame.wordsIdentity) {
      clearEggs();
      const scope = eggScope = { board: frame.board, scene: frame.scene, words: frame.wordsIdentity,
        nodes: new Map(), skippedHelp: new Map(), hideHooks: new Map(), revealed: new Map(), hooks: [], live: true,
        originalPreHide: frame.board.preHideIds, maskedPreHide: null };
      const board = frame.board;
      // These are display-only, void native methods. Do not enqueue egg Tween/timers.
      for (const name of ["playEggEff", "onEggEffStoped"]) installVisualHook(scope, board, name, (original, target, args) => finalizeHidden(scope, args[0]));
      installVisualHook(scope, board, "playMultiGridEff", (original, target, args) => {
        const id = args[0], helped = board.helpDatas?.some(row => row.SpellId === id);
        if (helped && !board.matchedDatas?.some(row => row.SpellId === id)) return;
        return original.apply(target, args);
      });
      installVisualHook(scope, board, "updateItemUI", (original, target, args) => {
        installHelpHooks(scope);
        // preHideIds is the native rendering cache, not the received result/hideIds.
        // Mark eggs as already rendered to skip allocating/playing the interference branch.
        scope.maskedPreHide = (board.hideIds || []).slice(); board.preHideIds = scope.maskedPreHide;
        for (const index of board.hideIds || []) finalizeHidden(scope, index);
        try { return original.apply(target, args); }
        finally {
          suppressEggNodes(scope);
          const current = read();
          if (current?.board === board && current.wordsIdentity === scope.words) highlight(current, combinations(current));
        }
      });
    }
    installHelpHooks(eggScope);
    suppressEggNodes(eggScope);
  }
  const nativeFirstColor = "#60C5FF";
  function nativeType(board, index) {
    if (board.matchedIds?.includes(index)) return 1;
    if (board.selectIds?.includes(index)) return 2;
    if (board.helpIds?.includes(index)) return 3;
    return board.firstIds?.includes(index) ? 4 : 5;
  }
  function release(ui, entry) {
    highlights.delete(ui);
    const board = entry.board;
    if (board.destroyed || ui.destroyed || board.WordsStr !== entry.words || board.items?.[entry.index] !== ui) return;
    const type = nativeType(board, entry.index);
    const color = type === entry.type ? entry.color : ({ 1: "#8B701D", 2: "#8B701D", 3: "#5D5B60", 4: nativeFirstColor, 5: "#665973" })[type];
    if (ui.topTxt?.color === entry.appliedColor) ui.topTxt.color = color;
    if (ui.labelColors === entry.appliedLabels) ui.labelColors = type === entry.type ? entry.labels : new Array(5).fill(color).join(",");
  }
  function clearHighlights() {
    for (const [ui, entry] of Array.from(highlights)) release(ui, entry);
  }
  function highlight(frame, rows) {
    const board = frame.board;
    if (currentWindow() !== board || board.destroyed || board.WordsStr !== frame.wordsIdentity) { clearHighlights(); return; }
    const wanted = new Map();
    for (const row of rows) for (const index of row.indices) wanted.set(index, row.color);
    for (const [ui, entry] of Array.from(highlights)) {
      const type = nativeType(entry.board, entry.index);
      if (entry.board !== board || entry.words !== frame.wordsIdentity || board.items?.[entry.index] !== ui || !wanted.has(entry.index) || type === 1 || type === 2) release(ui, entry);
    }
    for (const [index, color] of wanted) {
      const ui = board.items?.[index], type = nativeType(board, index);
      if (!ui || ui.destroyed || !ui.topTxt || type === 1 || type === 2) continue;
      let entry = highlights.get(ui);
      if (!entry) { entry = { board, words: frame.wordsIdentity, index, type, color: ui.topTxt.color, labels: ui.labelColors }; highlights.set(ui, entry); }
      else {
        if (ui.topTxt.color !== entry.appliedColor) { entry.type = type; entry.color = ui.topTxt.color; }
        if (ui.labelColors !== entry.appliedLabels) entry.labels = ui.labelColors;
      }
      // Keep native ui.type/background/selection unchanged. UpdateUI(4) would restart effects.
      const labels = new Array(5).fill(color).join(",");
      if (ui.topTxt.color !== color) ui.topTxt.color = color;
      if (ui.labelColors !== labels) ui.labelColors = labels;
      entry.appliedColor = color; entry.appliedLabels = labels;
    }
  }
  function currentWindow() {
    const laya = getLaya();
    const manager = laya?.class?.("WindowManager");
    // Read existing windows only. GetWindowByName may construct them.
    const windows = manager?.WindowInstanceDict;
    return windows?.getStringKey?.("PingJianWindow") || windows?.get?.("PingJianWindow") || laya?.win?.("PingJianWindow") || null;
  }
  function read() {
    const board = currentWindow(), scene = getLaya()?.gamescene;
    if (!scene || !board || board.destroyed || !board.parent || board.visible === false ||
        !board.inited || Number(board.Skill?.ID) !== 3911 || !board.seat?.IsSelf ||
        !Array.isArray(board.WordsStr) || board.WordsStr.length !== 36 ||
        !Array.isArray(board.gridSkillIdArr) || board.gridSkillIdArr.length !== 36) return null;
    let context, source, blocked;
    for (const [key, resolve] of [
      ["facade", () => getLaya()?.class?.("GameContext")],
      ["engine", () => getEngine()?.Browser?.window?.GameContext],
      ["page", () => getPage()?.GameContext],
    ]) {
      let candidate;
      try { candidate = resolve(); } catch (_) { continue; }
      if (!candidate || candidate === context) continue;
      try {
        if (candidate.IsViewer || candidate.IsMatchOB || candidate.IsViewerOrReplay?.()) return null;
        if (candidate.IsPause || candidate.GameIsPausing) blocked = "对局暂停中";
        if (candidate.IsPokerDDZ) blocked = "扑克场景不支持连线";
        if (candidate.SelfSeat && candidate.SelfSeat !== board.seat) blocked = "上下文与棋盘座位不一致";
        if (!context && typeof candidate.CanOperationInGame === "function") {
          context = candidate; source = key;
        }
      } catch (_) { blocked = "无法读取客户端操作状态"; }
    }
    if (scene.IsViewer || scene.IsReplay || scene.SelfSeatUi?.viewer || scene.replayBar || board.viewMode) return null;
    return {
      board, scene, context, source, blocked, merits: getMerits(), wordsIdentity: board.WordsStr, seat: board.seat, skill: board.Skill,
      words: board.WordsStr.slice(), skills: board.gridSkillIdArr.slice(),
      matched: (board.matchedIds || []).slice(), helped: (board.helpIds || []).slice(),
      hidden: (board.hideIds || []).slice(),
    };
  }
  function charKey(text) { return Array.from(text).sort().join(""); }
  // The decoded official table is authoritative, including removals and an empty table.
  // Cache only by table identity; a late load/reload is picked up on the next read-only tick.
  let meritSource = null, meritIndex = null;
  function currentMerits(live) {
    const source = Array.isArray(live) ? live : lexicon;
    if (source !== meritSource) {
      meritSource = source;
      meritIndex = { unordered: new Map(), exact: new Map() };
      for (const row of source) {
        const [id, text, spell, name] = source === lexicon ? row : [row?.id, row?.name, row?.spell];
        if (!Number.isInteger(Number(id)) || Number(id) <= 0 || !Number.isInteger(Number(spell)) || Number(spell) <= 0 ||
            typeof text !== "string" || Array.from(text).length < 2 || Array.from(text).length > 6) continue;
        const entry = [Number(id), text, Number(spell), name];
        meritIndex.unordered.set(entry[2] + ":" + charKey(text), entry);
        if (source !== lexicon) meritIndex.exact.set(text, meritIndex.exact.has(text) ? null : entry);
      }
    }
    return meritIndex;
  }
  function declared(params, row) {
    if (params == null) return true;
    if (!Array.isArray(params) || !Number.isInteger(params[0]) || params[0] < 1 || params[0] > 36 ||
        params.length < 1 + params[0] * 4) return false;
    for (let i = 1; i <= params[0] * 4; i += 4) {
      if (params[i] === row.begin && params[i+1] === row.end && params[i+2] === row.arcId) return true;
    }
    return false;
  }
  function combinations(frame) {
    const output = [], mixed = [], matched = new Set(frame.matched);
    const merits = currentMerits(frame.merits), params = frame.board.args?.[1]?.params;
    for (let begin = 0; begin < 36; begin++) for (const step of [1, 6]) {
      for (let length = 2; length <= 6; length++) {
        const end = begin + (length - 1) * step;
        if (end >= 36 || (step === 1 && Math.floor(begin / 6) !== Math.floor(end / 6))) break;
        const indices = Array.from({ length }, (_, index) => begin + index * step);
        if (indices.some(index => matched.has(index))) break;
        const text = indices.map(index => frame.words[index]).join("");
        const first = Number(frame.skills[begin]), exact = merits.exact.get(text);
        const uniform = first && indices.every(index => Number(frame.skills[index]) === first);
        const entry = uniform ? merits.unordered.get(first + ":" + charKey(text)) : exact;
        if (!entry) continue;
        const [arcId, title, spell] = entry;
        const name = getSpellName(spell) || entry[3] || lexicon.find(row => row[2] === spell)?.[3] || "技能" + spell;
        const row = { key: spell + ":" + begin + ":" + end, arcId, color: meritColor(frame, arcId),
          spell, name, text: title, begin, end, indices, direction: step === 1 ? "横向" : "纵向",
          hidden: indices.some(index => frame.hidden.includes(index)), helped: indices.some(index => frame.helped.includes(index)) };
        const chars = Array.from(title);
        row.executable = chars.length === indices.length && entry === exact && declared(params, row) && indices.every((index, i) => {
          const ui = frame.board.items?.[index];
          return ui && !ui.destroyed && ui.type !== 1 && frame.words[index] === chars[i];
        });
        if (uniform) output.push(row);
        else {
          const mismatch = indices.filter(index => Number(frame.skills[index]) !== spell);
          if (mismatch.length === 1) mixed.push({ ...row, shared: mismatch[0] });
        }
      }
    }
    // Only a complete perpendicular word may account for a single overwritten cell.
    for (const row of mixed) {
      const owners = output.filter(other => other.shared == null && other.direction !== row.direction &&
        other.indices.includes(row.shared) && other.spell === Number(frame.skills[row.shared]));
      if (owners.length === 1 && owners[0].executable && row.executable) output.push(row);
      else for (const owner of owners) owner.executable = false;
    }
    // A declared crossing whose other word is incomplete must not silently become an automatic line.
    if (Array.isArray(params)) for (let i = 1; i <= Math.min(params[0], 36) * 4; i += 4) {
      const start = params[i], end = params[i+1], id = params[i+2];
      if (output.some(row => row.begin === start && row.end === end && row.arcId === id)) continue;
      const step = Math.floor(start / 6) === Math.floor(end / 6) ? 1 : 6;
      for (const row of output) if (row.indices.some(n => n >= start && n <= end && (n - start) % step === 0))
        row.executable = false;
    }
    for (const row of output) {
      const conflicts = output.filter(other => other !== row && other.indices.some(i => row.indices.includes(i)));
      if (!conflicts.length) continue;
      row.conflict = true;
      if (conflicts.length !== 1 || conflicts[0].direction === row.direction || !conflicts[0].executable)
        row.executable = false;
    }
    return output;
  }
  function sameWindow(a, b) {
    return !!b && a.board === b.board && a.scene === b.scene && a.wordsIdentity === b.wordsIdentity &&
      a.seat === b.seat && a.skill === b.skill;
  }
  // Some desktop builds never export GameContext. The native fight window binds
  // its timer to the acting seat, and its tween stops progressing during a pause.
  const samples = new WeakMap();
  function desktopBlock(frame, self) {
    const { board, scene, seat } = frame;
    const manager = scene.Manager, container = self.cardContainer;
    if (!manager || manager.SelfSeat !== seat || !container || container.destroyed || container.Seat !== seat)
      return "无法确认本人座位和手牌区";
    if (manager.IsViewer || manager.IsMatchOB || manager.IsPokerDDZ || manager.IsReplay ||
        scene.SceneName === "PokerTableGameScene" || scene.IsPokerDDZ || manager.IsViewerOrReplay?.())
      return "当前场景不支持连线";
    if (manager.IsPause || manager.GameIsPausing || scene.IsPause) return "对局暂停中";
    if (typeof manager.CanOperationInGame === "function" && manager.CanOperationInGame() !== true)
      return "场景暂不允许操作";
    if (board.IsSelf !== true || !board.confirm_btn?.visible || board.confirm_btn.enabled === false ||
        board.helpBtn?.visible || board.hinderBtn?.visible) return "等待本人评鉴操作";
    const timer = board.countdownTimer;
    if (!timer || timer.destroyed || timer.visible === false || timer.parent !== board || timer.seat !== seat ||
        !timer.countTween || timer.barEx?.visible) return "等待本人棋盘倒计时";
    const progress = timer.tweenPos, now = Date.now();
    if (!Number.isFinite(progress) || progress < 0 || progress >= 1) return "棋盘倒计时无效";
    const last = samples.get(frame.wordsIdentity);
    if (!last || last.timer !== timer || last.tween !== timer.countTween || progress < last.progress) {
      samples.set(frame.wordsIdentity, { timer, tween:timer.countTween, progress, movedAt:null });
      return "正在确认棋盘倒计时";
    }
    if (progress > last.progress) { last.progress = progress; last.movedAt = now; }
    if (last.movedAt == null || now - last.movedAt > 350) return "棋盘倒计时未运行";
    return "";
  }
  function operationBlock(frame) {
    const { board, scene, seat, context } = frame;
    const self = scene.SelfSeatUi;
    if (frame.blocked) return frame.blocked;
    if (!Array.isArray(frame.merits)) return "实时战功表未加载";
    if (!frame.merits.length) return "实时战功表为空";
    if (scene.destroyed || scene.isNormalOver || scene.Manager?.IsGameOver) return "对局已结束";
    if (!self || self.destroyed || self.visible === false || (self.seat ?? self.Seat) !== seat ||
        seat.IsSelf !== true || board.IsSelf === false) return "棋盘与本人座位不一致";
    if (seat.IsDead || seat.IsAiControl) return "阵亡或托管中";
    if (board.isClosing || board.closeing || board.loading || board.IsLoading || board.hasPicked)
      return "评鉴窗口未就绪";
    if (board.isTimerEnd || board.countDownEnd) return "棋盘计时已结束";
    if (board.mouseEnabled === false) return "棋盘未开放操作";
    if (board.row !== 6 || !Array.isArray(board.items) || board.items.length !== 36 ||
        !Array.isArray(board.selectIds) || !Array.isArray(board.matchedIds) ||
        !["onItemDragStart", "onItemMouseIn", "onItemDragEnd", "checkSelectIds"]
          .every(key => typeof board[key] === "function")) return "棋盘格或拖动接口未就绪";
    for (let node = board; node; node = node.parent) if (node.destroyed || node.visible === false) return "棋盘暂不可见";
    const manager = getLaya()?.class?.("WindowManager"), windows = manager?.WindowInstanceDict;
    const pause = windows?.getStringKey?.("OfflineMatchPauseWindow") || windows?.get?.("OfflineMatchPauseWindow");
    if (manager?.InHideAndPauseFightWindowState ||
        (pause && pause !== board && pause.parent && !pause.destroyed && pause.visible !== false)) return "对局暂停中";
    if (!context) return desktopBlock(frame, self);
    return context.CanOperationInGame() === true ? "" : "客户端暂不允许操作";
  }
  function operationStatus(frame) {
    const source = frame.source || (frame.scene.Manager ? "scene.Manager" : "none");
    try { return { source, reason: operationBlock(frame) }; }
    catch (_) { return { source, reason: "读取棋盘操作权限异常" }; }
  }
  function canOperate(frame) { return !operationStatus(frame).reason; }
  function lastSecond(frame) {
    const timer = frame.board.countdownTimer;
    if (!timer?.countTween || timer.destroyed || timer.visible === false || timer.parent === null ||
        timer.barEx?.visible || (!timer.onReserveTime && timer.reserveTime > 0)) return false;
    const total = timer.TotalTime ?? timer.maxValue, progress = timer.tweenPos;
    let left = timer.RemainValue;
    if (total != null) {
      if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(progress) || progress < 0 || progress > 1)
        return false;
      left = total - total * progress;
    }
    return Number.isFinite(left) && left > 0 && left <= 1;
  }
  // The observer is local to one window generation and never changes a player's selection.
  let observer = null;
  function stopObserving() {
    const previous = observer;
    observer = null;
    if (previous && previous.board.checkSelectIds === previous.wrapper) {
      if (previous.original) Object.defineProperty(previous.board, "checkSelectIds", previous.original);
      else delete previous.board.checkSelectIds;
    }
  }
  function observe(frame, onManual) {
    if (observer && sameWindow(observer.frame, frame)) return;
    stopObserving();
    const board = frame.board, native = board.checkSelectIds;
    const scope = { frame, board, original: Object.getOwnPropertyDescriptor(board, "checkSelectIds") };
    scope.wrapper = function (...args) {
      if (observer !== scope || this !== board || board.WordsStr !== frame.wordsIdentity)
        return native.apply(this, args);
      const selected = board.selectIds.slice(), line = scope.dragging;
      if (!line) onManual(null);
      const ids = board.gridSkillIdArr;
      // The native check requires a uniform spell for the exact selection. Limit the
      // temporary view to this one check, even when the native handler throws.
      let temporary;
      if (line?.shared != null && selected.length === line.indices.length &&
          line.indices.every((cell, i) => selected[i] === cell)) {
        temporary = ids.slice();
        temporary[line.shared] = line.spell;
        board.gridSkillIdArr = temporary;
      }
      try {
        const result = native.apply(this, args);
        if (!line && selected.length && !board.selectIds.length && observer === scope) onManual(selected);
        return result;
      } finally {
        if (temporary && board.gridSkillIdArr === temporary) board.gridSkillIdArr = ids;
      }
    };
    Object.defineProperty(board, "checkSelectIds", { configurable: true, writable: true,
      enumerable: scope.original?.enumerable || false, value: scope.wrapper });
    observer = scope;
  }
  function connect(frame, candidate) {
    const live = read(), scope = observer;
    if (!scope || scope.dragging || !sameWindow(frame, live) || !sameWindow(scope.frame, live) ||
        live.merits !== frame.merits || !canOperate(live) || live.board.isDraging || live.board.selectIds.length)
      return false;
    const row = combinations(live).find(item => item.key === candidate.key && item.arcId === candidate.arcId &&
      item.executable && item.conflict === candidate.conflict && item.shared === candidate.shared);
    if (!row) return false;
    const board = live.board;
    scope.dragging = row;
    try {
      board.onItemDragStart(row.begin);
      for (const index of row.indices.slice(1)) {
        if (scope !== observer || board.destroyed || board.WordsStr !== live.wordsIdentity || !board.isDraging) break;
        board.onItemMouseIn(index);
      }
      if (scope === observer && !board.destroyed && board.WordsStr === live.wordsIdentity) board.onItemDragEnd(row.end);
      return true; // Attempt only. matchedIds is the acknowledgement.
    } finally { scope.dragging = null; }
  }
  function bounds(frame) {
    const engine = getEngine(), board = frame.board, canvas = document.querySelector("canvas");
    if (!engine?.Point || !engine.stage?.width || !canvas || typeof board.localToGlobal !== "function") return null;
    const rect = canvas.getBoundingClientRect(), stage = engine.stage;
    const first = board.localToGlobal(new engine.Point(0, 0));
    const last = board.localToGlobal(new engine.Point(board.width, board.height));
    return { left: rect.left + first.x * rect.width / stage.width,
      right: rect.left + last.x * rect.width / stage.width,
      top: rect.top + first.y * rect.height / stage.height,
      bottom: rect.top + last.y * rect.height / stage.height };
  }
  return Object.freeze({ read, combinations, bounds, highlight, clearHighlights, hideEggs, clearEggs,
    canOperate, operationStatus, lastSecond, observe, stopObserving, connect });
};
