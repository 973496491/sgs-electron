// Run: node electron-next/tests/hand-sort-panel.cjs [--preview]
// Uses installed Chromium with the independent feature and client adapter.
// Shared DOM helpers come from the userscript; game services are simulated.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../resources/daxiaochao.user.js"), "utf8");
const createHandCardsModule = require("../src/features/hand-cards.js");
const createHandCardsClient = require("../src/adapters/hand-cards-client.js");
const panelSource = "const createHandCardsModule=" + createHandCardsModule.toString() + ";\nconst createHandCardsClient=" + createHandCardsClient.toString() + ";";
// Use the actual native caption/dialog CSS, including the margin:0/inset:auto rule.
const tableStart = source.indexOf("  function D() {"), tableEnd = source.indexOf("    ];", tableStart);
const templateStrings = vm.runInNewContext(source.slice(source.indexOf("[", tableStart), tableEnd + 5));
function decodeTemplate(text) {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=";
  let bytes = "", value = 0, count = 0;
  for (const char of text) {
    const n = alphabet.indexOf(char);
    if (n < 0) continue;
    value = count % 4 ? 64 * value + n : n;
    if (count++ % 4) bytes += String.fromCharCode(255 & (value >> ((-2 * count) & 6)));
  }
  return decodeURIComponent(Array.from(bytes, c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
}
const nativeTemplate = templateStrings.filter(text => text.length > 3000).map(decodeTemplate).find(text => text.includes('id="wallpaperContainer"'));
assert(nativeTemplate, "native settings template exists");
const nativeSettingsCss = [...nativeTemplate.matchAll(/([^{}<>]+)\{([^{}]*)\}/g)]
  .filter(match => /(^|,)\s*dialog(?:\b|[.:#])/.test(match[1]) || /\.expandable-switch|\.explanation|\.switch-container/.test(match[1]))
  .map(match => match[0]).join("\n");
const browserPath = [
  process.env.HAND_SORT_TEST_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((candidate) => candidate && fs.existsSync(candidate));
assert(browserPath, "Set HAND_SORT_TEST_BROWSER to an installed Chromium executable");

function browserFixture() {
  window.sortLogs = [];
  window.XC = { isDebug: true };
  window.__xcAppendLocalSkinDebugLine = (line) => sortLogs.push(line);
  window.testFeatureEnabled = { value: true };
  window.makeHand = () => {
    const hand = { layouts: 0, invalidateLayoutHandCard() { this.layouts++; } };
    hand.cardUis = [["a", 13, 3], ["b", 2, 1], ["c", 7, 1], ["d", "2", 2]].map(([id, number, suit]) => ({
      id, Card: { CardNumber: number, FlowerOnSeat: suit }, selected: true, draws: 0,
      clear(flag) { if (flag !== false) throw Error("clear(false) required"); this.selected = false; },
      Draw(target) { if (target !== hand) throw Error("wrong container"); this.draws++; },
    }));
    return hand;
  };
  window.hand = makeHand();
  window.gameContext = { CanOperationInGame: () => true, IsPokerDDZ: false };
  window.laya = {
    class(name) { if (name !== "GameContext") throw Error("unexpected class"); return gameContext; },
    gamescene: { SelfSeatUi: { cardContainer: hand } },
    find(scene, seat, container) {
      if (scene !== this.gamescene || seat !== "SelfSeatUi" || container !== "cardContainer")
        throw Error("lookup escaped current self seat");
      return scene.fallbackHand || null;
    },
  };
  window.makeSelectableHand = () => {
    const h = { cardUis: [], areChoosingCard: true, operations: [], externalSelected: 0 };
    const selector = { SelectCountMax: 20, get SelectedCount() {
      return h.externalSelected + h.cardUis.filter(ui => ui.Card.Selected).length;
    } };
    h.selectCardContext = { CardSelector: selector };
    h.cardUis = [3, 1, 4, 2, 1].map((suit, index) => {
      const card = { FlowerOnSeat: suit, CardFlower: suit, IsInHand: true, IsVirtualCard: false, Selected: false };
      return { id: String(index), Card: card, Activated: true, CardUI_Click() {
        if (!gameContext.CanOperationInGame() || !h.areChoosingCard || !this.Activated) return;
        if (!card.Selected && selector.SelectedCount >= selector.SelectCountMax) throw Error("must never evict an existing selection");
        card.Selected = !card.Selected;
        h.operations.push([index, card.Selected]);
        if (h.afterClick) h.afterClick(this);
      } };
    });
    return h;
  };
}


// Test views read DOM/public interfaces only; feature-private state is never exported.
function moduleHarness() {
  window.activeIntervals = new Set();
  const nativeSet = window.setInterval.bind(window), nativeClear = window.clearInterval.bind(window);
  window.setInterval = (...args) => { const id = nativeSet(...args); activeIntervals.add(id); return id; };
  window.clearInterval = id => { activeIntervals.delete(id); nativeClear(id); };
  window.activeTimeouts = new Set();
  const nativeTimeout = window.setTimeout.bind(window), nativeClearTimeout = window.clearTimeout.bind(window);
  window.setTimeout = (callback, delay, ...args) => {
    const id = nativeTimeout(() => { activeTimeouts.delete(id); callback(...args); }, delay);
    activeTimeouts.add(id); return id;
  };
  window.clearTimeout = id => { activeTimeouts.delete(id); nativeClearTimeout(id); };
  window.activeObservers = new Set();
  for (const name of ["ResizeObserver", "MutationObserver"]) {
    const NativeObserver = window[name];
    window[name] = class extends NativeObserver {
      constructor(callback) { super(callback); activeObservers.add(this); }
      disconnect() { super.disconnect(); activeObservers.delete(this); }
    };
  }
  window.handCardsClient = createHandCardsClient({ getLaya: () => laya, isEnabled: () => testFeatureEnabled.value });
  const pluginControls = document.createElement("div");
  pluginControls.style.cssText = "position:absolute;top:0;left:0";
  document.getElementById("createIframe")?.appendChild(pluginControls);
  window.recreateHandCards = () => {
    window.handCards?.dispose();
    window.handCards = createHandCardsModule({ window, document, client: handCardsClient, storage: localStorage,
      handHost: { connect: () => () => {}, replay(api) { api.setMatchActive(true); } },
      log: (event, data) => sortLogs.push("[整理手牌] " + event + " " + JSON.stringify(data)) });
    handCards.start();
    if (pluginControls.isConnected) handCards.mountControls(pluginControls);
  };
  window.panelView = {
    get panel() { return document.getElementById("xcHandSortPanel"); },
    get body() { return this.panel?.firstElementChild; },
    get buttons() { return [...this.panel.querySelectorAll("[data-hand-sort-mode]")]; },
    get suitInputs() { return [...this.panel.querySelectorAll("[data-hand-select-suit]")]; },
    get selectionButtons() { return [...this.panel.querySelectorAll("[data-hand-select-action]")]; },
    get hidden() { return !handCards.isVisible(); },
    get timer() { return activeIntervals.size ? true : null; },
    get left() { return this.panel?.getBoundingClientRect().left || 0; },
    get top() { return this.panel?.getBoundingClientRect().top || 0; },
    get orientation() { return handCards.getOptions().orientation; },
    get suitSelection() { return handCards.getOptions().suitSelection; },
  };
  recreateHandCards();
}

async function browserChecks() {
  const checks = [];
  function check(value, label) { if (!value) throw Error(label); checks.push(label); }
  const order = (container = hand) => container.cardUis.map((card) => card.id).join("");
  const byMode = (mode) => document.querySelector('[data-hand-sort-mode="' + mode + '"]');
  const oldControls = document.getElementById("exchangeRow").outerHTML + document.getElementById("debugRow").outerHTML;
  try {
    const panel = handCards.mount();
    check(panel.parentElement === document.body, "panel mounts independently in body");
    check(handCards.mount() === panel, "initialization is idempotent");
    check(panel.style.display === "none" && panelView.timer === null, "panel initially waits for its settings switch");
    check(panel.querySelectorAll("button").length === 5 && panel.querySelectorAll('input[type="checkbox"]').length === 4 && !panel.textContent.includes("手牌"), "three sorting buttons, two selection buttons and four suits replace the count");
    check(!document.getElementById("xcHandSortLauncher"), "standalone launcher is removed");
    const padding = getComputedStyle(panelView.body);
    check(["paddingLeft","paddingTop","paddingRight","paddingBottom"].every(key=>padding[key]==="5px") && padding.gap==="8px",
      "floating panel uses 5px padding on all sides without shrinking the 8px action gap");
    check(!document.querySelector("#handSortPanelSwitch,#xcHandSortSwitchRow,#xcHandSortSettingsButton,#handSortPanelLabel"),
      "no legacy hand switch, caption or gear is added to all features");
    const gear = document.getElementById("xcHandSortPluginSettingsButton");
    gear.click();
    const toggle = document.getElementById("xcHandSortVisibleToggle");
    check(!toggle.checked && toggle.labels[0].textContent==="显示整理手牌浮层", "initially hidden panel can be enabled from plugin settings");
    toggle.click();
    check(toggle.checked && panel.style.display === "block", "settings switch opens the compact panel");
    handCards.closeSettings();
    handCards.setMatchActive(false);
    check(panel.style.display === "none" && toggle.checked && handCards.isVisible(), "match end hides panel and preserves enabled preference");
    handCards.setVisible(true);
    check(panel.style.display === "none", "enabling in lobby cannot show panel");
    await new Promise(resolve => setTimeout(resolve, 850));
    check(panel.style.display === "none", "status polling after match end cannot reopen panel");
    handCards.setMatchActive(true);
    check(panel.style.display === "block", "next match restores enabled panel immediately");
    const matchHand = laya.gamescene.SelfSeatUi.cardContainer;
    laya.gamescene.SelfSeatUi.cardContainer = { cardUis: [] };
    handCards.mount();
    check(panel.style.display === "block", "empty hand during a match does not hide panel");
    laya.gamescene.SelfSeatUi.cardContainer = matchHand;
    handCards.mount();
    const allButtons = [...panelView.buttons, ...panelView.selectionButtons];
    const buttonRects = allButtons.map(button => button.getBoundingClientRect());
    const buttonRect = buttonRects[0];
    const suitRects = panelView.suitInputs.map(input => input.parentElement.getBoundingClientRect());
    check(buttonRects.every(rect => rect.width < 72 && rect.height < 32) && buttonRects.every(rect => Math.abs(rect.width - buttonRects[0].width) < 0.1) && buttonRects.slice(0, 4).every((rect, index) => Math.abs(rect.height - suitRects[index].height) < 0.1 && Math.abs(rect.left - suitRects[index].left) < 0.1) && allButtons.map(button => button.textContent).join(",") === "按花色,按点数,按颜色,全选,反选" && panelView.suitInputs.map(input => input.parentElement.textContent).join(",") === "黑桃,红桃,梅花,方块" && panelView.suitInputs.every(input => input.getAttribute("aria-label") === input.parentElement.textContent), "equal-sized aligned rows use text-only suits and restored sort labels");
    check(suitRects.every(rect => rect.top === suitRects[0].top && rect.bottom < buttonRect.top) && buttonRects.every(rect => rect.top === buttonRect.top), "four suits above five buttons form exactly two rows");
    check(Math.abs(suitRects[0].left - buttonRect.left) < 0.1 && Math.abs(suitRects[3].right - buttonRects[3].right) < 0.1 && Math.abs(buttonRect.top - suitRects[0].bottom - 8) < 0.1 && suitRects.slice(1).every((rect,index) => Math.abs(rect.left - suitRects[index].right - 8) < 0.1) && buttonRects.slice(1).every((rect,index) => Math.abs(rect.left - buttonRects[index].right - 8) < 0.1), "both rows align at the edges with equal eight-pixel horizontal and vertical gaps");
    check(panelView.suitInputs.every(input => Math.abs(input.getBoundingClientRect().width - 14.4 * 0.9) < 0.1 && Math.abs(parseFloat(getComputedStyle(input.parentElement).fontSize) - 13.2 * 0.9) < 0.1), "checkboxes and text shrink ten percent together");
    check(panelView.suitInputs.every(input => {
      const range = document.createRange();
      range.selectNodeContents(input.parentElement.lastChild);
      return input.parentElement.getBoundingClientRect().right - range.getBoundingClientRect().right < 6.6;
    }), "suit labels hug the text without stretched trailing blank space");
    check(gear.getAttribute("aria-haspopup")==="dialog", "plugin settings remain available while floating gear is off");
    gear.click();
    const settingsDialog = document.getElementById("xcHandSortSettingsDialog");
    check(settingsDialog.querySelectorAll('input[type="checkbox"]').length === 7 && !settingsDialog.textContent.includes("顶部卡牌"), "hand settings contain seven independent switches");
    const floatingToggle = document.getElementById("xcHandFloatingSettingsToggle");
    const floatingGear = () => document.getElementById("xcHandSortFloatingSettingsButton");
    check(!floatingToggle.checked && !floatingGear() && !handCards.getOptions().floatingSettingsButton &&
      floatingToggle.labels[0].textContent === "打开浮层设置按钮", "floating gear defaults off for old preferences");
    const suitToggle = document.getElementById("xcHandSuitSelectionToggle");
    const autoClearToggle = document.getElementById("xcHandAutoClearSuitSelectionToggle");
    const suitRow = suitToggle.closest(".switch").parentElement;
    const autoClearRow = autoClearToggle.closest(".switch").parentElement;
    const sortToggles = [...settingsDialog.querySelectorAll("[data-hand-sort-visibility]")];
    check(sortToggles.length === 3 && sortToggles.every(input => input.checked) &&
      sortToggles.map(input => input.closest(".switch").parentElement.querySelector("label").textContent).join(",") === "显示按花色,显示按点数,显示按颜色" &&
      sortToggles[2].closest(".switch").parentElement.nextElementSibling === suitRow,
      "three sort visibility switches sit above suit selection and default on");
    check(!autoClearToggle.checked && !handCards.getOptions().autoClearSuitSelection &&
      suitRow.nextElementSibling === autoClearRow && autoClearRow.textContent.includes("选牌后自动取消反选"),
      "automatic checkbox reset defaults off directly below the suit selection row");
    sortToggles[1].click();
    check(byMode("CardNumber").style.display === "none" && handCards.getOptions().sortVisibility.CardNumber === false &&
      handCards.getOptions().sortVisibility.CardColor === true &&
      JSON.parse(localStorage.getItem("xcHandSortFloatingPanel")).sortVisibility.CardNumber === false &&
      hand.layouts === 0, "hiding a sort button persists its preference without sorting or selecting cards");
    sortToggles[1].click();
    check(byMode("CardNumber").style.display === "" && handCards.getOptions().sortVisibility.CardNumber === true,
      "re-enabling a sort button restores it immediately");
    const horizontal = settingsDialog.querySelector('input[value="horizontal"]');
    const vertical = settingsDialog.querySelector('input[value="vertical"]');
    check(settingsDialog.open && toggle.checked && panel.style.display === "block", "gear opens configuration without toggling the floating panel");
    const switchAnchor = gear.getBoundingClientRect();
    const dialogRect = settingsDialog.getBoundingClientRect();
    check(Math.abs(dialogRect.left - switchAnchor.left) < 1 && Math.abs(dialogRect.top - switchAnchor.bottom - 8) < 1, "settings dialog opens beside the plugin button under the native dialog CSS");
    const settingsRoot = document.getElementById("createIframe");
    settingsRoot.style.transform = "scale(0.75)";
    window.dispatchEvent(new Event("resize"));
    let anchored = gear.getBoundingClientRect(), positioned = settingsDialog.getBoundingClientRect();
    check(Math.abs(positioned.left - anchored.left) < 1 && Math.abs(positioned.top - anchored.bottom - 8) < 1, "scaled main-panel coordinates anchor the unscaled dialog correctly");
    settingsRoot.style.transform = "";
    settingsRoot.style.left = innerWidth - 260 + "px";
    settingsRoot.style.top = innerHeight - 70 + "px";
    window.dispatchEvent(new Event("resize"));
    positioned = settingsDialog.getBoundingClientRect(); anchored = gear.getBoundingClientRect();
    check(positioned.left >= 8 && positioned.right <= innerWidth - 7 && positioned.top >= 8 && positioned.bottom <= anchored.top - 7, "dialog flips above the plugin button and stays inside the viewport near the bottom-right edge");
    settingsRoot.style.left = "55px"; settingsRoot.style.top = "70px";
    window.dispatchEvent(new Event("scroll"));
    positioned = settingsDialog.getBoundingClientRect(); anchored = gear.getBoundingClientRect();
    check(Math.abs(positioned.left - anchored.left) < 1 && Math.abs(positioned.top - anchored.bottom - 8) < 1, "open settings follow their anchor on scroll");
    settingsRoot.style.left = "25px"; settingsRoot.style.top = "30px";
    window.dispatchEvent(new Event("resize"));
    check(settingsDialog.textContent.includes("·打开花色选中·") && settingsDialog.textContent.includes("切换面板UI样式") && suitToggle.checked && horizontal.checked && !vertical.checked, "settings show the requested switch and default horizontal radio group");
    gear.click();
    check(document.querySelectorAll("#xcHandSortSettingsDialog").length === 1, "reopening settings does not duplicate the dialog");
    const gearAtEnd = verticalLayout => {
      const rect = floatingGear().getBoundingClientRect(), bounds = panel.getBoundingClientRect();
      const others = [...panel.querySelectorAll('[data-hand-sort-mode],[data-hand-select-action],label')]
        .map(node=>node.getBoundingClientRect()).filter(box=>box.width);
      return rect.width>20 && rect.height>20 && rect.right<=bounds.right && rect.bottom<=bounds.bottom &&
        others.every(box=>verticalLayout ? rect.top>box.bottom : rect.left>box.right);
    };
    floatingToggle.click();
    check(gearAtEnd(false) && floatingGear().querySelector("svg") &&
      JSON.parse(localStorage.getItem("xcHandSortFloatingPanel")).floatingSettingsButton === true, "horizontal gear persists in its own right column");
    handCards.closeSettings();
    const icon = floatingGear(), position = panel.getBoundingClientRect();
    icon.querySelector("path").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true, button:0}));
    icon.click();
    check(settingsDialog.open && icon.getAttribute("aria-expanded")==="true" && toggle.checked && hand.layouts===0 &&
      panel.getBoundingClientRect().left===position.left && document.querySelectorAll("#xcHandSortSettingsDialog").length===1,
      "floating gear opens the same dialog without dragging, hiding or sorting");
    vertical.click();
    check(gearAtEnd(true), "vertical gear is below all suit and action rows");
    handCards.setOptions({sortVisibility:{CardNumber:false,CardColor:false}});
    check(gearAtEnd(true), "vertical gear stays below four suits when actions shrink");
    horizontal.click();
    check(gearAtEnd(false), "horizontal gear stays beyond the fourth suit when actions shrink");
    suitToggle.click();
    check(gearAtEnd(false), "basic single row puts gear to the right");
    handCards.setOptions({sortVisibility:{CardFlower:false}});
    check(gearAtEnd(false), "gear remains usable with all sort buttons hidden");
    handCards.setOptions({suitSelection:true,sortVisibility:{CardFlower:true,CardNumber:true,CardColor:true}});
    floatingToggle.click();
    check(settingsDialog.open && !floatingGear() && !handCards.getOptions().floatingSettingsButton,
      "turning off the gear immediately removes it without closing settings");
    handCards.closeSettings();icon.click();
    check(!settingsDialog.open, "detached gear cannot reopen settings");
    gear.click();
    suitToggle.click();
    check([...panel.querySelectorAll("button")].filter(button => button.getBoundingClientRect().width > 0).map(button => button.textContent).join(",") === "按花色,按点数,按颜色" && panelView.suitInputs.every(input => input.getBoundingClientRect().width === 0), "disabling suit selection restores the three-button basic panel");
    vertical.parentElement.click();
    check(vertical.checked && !horizontal.checked && panelView.orientation === "vertical" && byMode("CardFlower").getBoundingClientRect().top === byMode("CardNumber").getBoundingClientRect().top && byMode("CardNumber").getBoundingClientRect().top === byMode("CardColor").getBoundingClientRect().top, "vertical preference is exclusive and basic mode retains one sorting row");
    const optionsSaved = JSON.parse(localStorage.getItem("xcHandSortFloatingPanel"));
    check(optionsSaved.suitSelection === false && optionsSaved.orientation === "vertical", "switch and orientation changes persist immediately");
    suitToggle.click();
    const verticalSuits = panelView.suitInputs.map(input => input.parentElement.getBoundingClientRect());
    const verticalButtons = allButtons.map(button => button.getBoundingClientRect());
    check(verticalSuits.every((rect,index) => rect.left === verticalSuits[0].left && (index === 0 || rect.top > verticalSuits[index - 1].bottom)) && verticalButtons.slice(0, 4).every((rect,index) => rect.left > verticalSuits[index].right && Math.abs(rect.top - verticalSuits[index].top) < 0.1) && verticalButtons[4].left > verticalSuits[0].right && verticalButtons[4].top > verticalButtons[3].bottom, "vertical layout uses four suit rows with the matching action to the right and a fifth action row");
    check(verticalButtons.slice(0, 4).every((rect,index) => Math.abs(rect.width - verticalSuits[index].width) < 0.1 && Math.abs(rect.height - verticalSuits[index].height) < 0.1) && Math.abs(verticalButtons[4].width - verticalButtons[0].width) < 0.1 && Math.abs(verticalButtons[4].left - verticalButtons[0].left) < 0.1, "vertical rows retain equal suit and button sizes");
    horizontal.parentElement.click();
    horizontal.parentElement.click();
    check(horizontal.checked && !vertical.checked && settingsDialog.querySelectorAll('input[type="radio"]:checked').length === 1, "layout radio group always has exactly one selected option");
    check(panelView.suitInputs.every(input => input.parentElement.getBoundingClientRect().top === suitRects[0].top) && hand.layouts === 0, "horizontal layout restores without sorting or selecting cards");
    handCards.setOptions({ sortVisibility: { CardColor: false } });
    check(byMode("CardColor").style.display === "none" &&
      [...panel.querySelectorAll("button")].filter(button => button.getBoundingClientRect().width > 0).map(button => button.textContent).join(",") === "按花色,按点数,全选,反选" &&
      hand.layouts === 0, "hiding one sort button compacts the remaining extended actions");
    handCards.setOptions({ sortVisibility: { CardColor: true } });
    check(byMode("CardColor").style.display === "" && panel.querySelectorAll("button").length === 5, "restoring a hidden sort button returns all five actions");
    settingsDialog.querySelector(".dialog-close-btn").click();
    check(!settingsDialog.open && gear.getAttribute("aria-expanded") === "false", "settings close button closes the dialog and updates the entry state");
    gear.click();
    check(settingsDialog.open && gear.getAttribute("aria-expanded") === "true", "plugin button reopens settings");
    handCards.closeSettings();

    check(!byMode("CardFlower").disabled, "own hand enables controls");
    byMode("CardFlower").click();
    check(order() === "bcda", "suit sorting is ascending and stable for ties");
    byMode("CardNumber").click();
    check(order() === "bdca", "number sorting supports numeric strings and keeps ties stable");
    check(hand.layouts === 2 && hand.cardUis.every((card) => !card.selected && card.draws === 2), "both actions clear selection, redraw and relayout once");
    check(sortLogs.filter((line) => line.includes("sort:done")).length === 2, "one operation and one debug-window log per click");
    check(!panel.querySelector('[role="status"]'), "count display and count output are removed");
    check(!handCards.sort("unsupported") && hand.layouts === 2, "invalid mode does not mutate the hand");
    const colorContainer = { layouts: 0, invalidateLayoutHandCard() { this.layouts++; } };
    colorContainer.cardUis = [["k1", 3], ["r1", 1], ["k2", 4], ["r2", 2]].map(([id, suit]) => ({
      id, Card: { FlowerOnSeat: suit }, cleared: 0, draws: 0, selected: true,
      clear(flag) { if (flag !== false) throw Error("clear(false) required"); this.cleared++; this.selected = false; },
      Draw(target) { if (target !== colorContainer) throw Error("wrong container"); this.draws++; },
    }));
    const previousContainer = laya.gamescene.SelfSeatUi.cardContainer;
    laya.gamescene.SelfSeatUi.cardContainer = colorContainer;
    check(handCards.sort("CardColor") && colorContainer.cardUis.map((card) => card.id).join("") === "r1r2k1k2" && colorContainer.cardUis.every((card) => card.cleared === 1 && card.draws === 1 && !card.selected) && colorContainer.layouts === 1, "color sorting groups red before black stably and keeps clear/redraw/layout semantics");
    laya.gamescene.SelfSeatUi.cardContainer = previousContainer;
    const originalDraw = hand.cardUis[0].Draw;
    hand.cardUis[0].Draw = null;
    check(!handCards.sort("CardFlower") && order() === "bdca", "invalid UI data is rejected before sorting");
    hand.cardUis[0].Draw = originalDraw;

    let leakedKeys = 0;
    const onKey = () => leakedKeys++;
    document.addEventListener("keydown", onKey);
    byMode("CardNumber").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    document.removeEventListener("keydown", onKey);
    check(leakedKeys === 0, "panel keyboard events do not bubble to game handlers");
    const state = panelView;
    toggle.click();
    check(state.hidden && state.panel.style.display === "none" && state.timer === null, "settings switch hides the panel and stops polling");
    toggle.click();
    check(!state.hidden && state.timer !== null && state.panel === panel, "switch reopens the same panel with polling");
    const settings = document.getElementById("createIframe");
    settings.style.transform = "scale(0.75)";
    check(!document.getElementById("handSortPanelSwitch"), "scaling does not restore the old switch");
    settings.style.display = "none";
    check(panel.getBoundingClientRect().width > 0, "collapsed settings do not hide the independent sorting panel");
    settings.style.display = "block";
    settings.style.transform = "";
    check(!document.getElementById("handSortPanelSwitch"), "expanding does not restore the old switch");

    testFeatureEnabled.value = false;
    handCards.mount();
    byMode("CardNumber").dispatchEvent(new Event("click"));
    check(byMode("CardNumber").disabled && hand.layouts === 2, "availability is rechecked even for synthetic clicks");
    testFeatureEnabled.value = true;
    laya.gamescene = null;
    handCards.mount();
    check(panel.style.display === "none" && byMode("CardFlower").disabled && !handCards.sort(), "lobby hides panel and never sorts a stale hand");
    const nextHand = makeHand();
    laya.gamescene = { fallbackHand: nextHand };
    handCards.mount();
    byMode("CardNumber").click();
    check(order(nextHand) === "bdca" && hand.layouts === 2, "scene change resolves the new self hand via the scoped fallback");
    nextHand.cardUis.reverse();
    const beforePolling = order(nextHand);
    await new Promise((resolve) => setTimeout(resolve, 900));
    check(order(nextHand) === beforePolling && nextHand.layouts === 1, "status polling never automatically sorts");

    // Synthetic pointer events do not create a native active pointer. Stub only
    // capture; exercise dragging only on the empty panel padding.
    panel.setPointerCapture = () => {};
    const initialLeft = state.left;
    const initialTop = state.top;
    state.body.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, button: 0, clientX: initialLeft + 8, clientY: initialTop + 8, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: 78, clientY: 98, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, bubbles: true }));
    check(Math.abs(state.left - 70) < 1 && Math.abs(state.top - 90) < 1, "empty-padding dragging moves the compact panel");
    state.suitInputs[0].parentElement.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 2, button: 0, clientX: 75, clientY: 95, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointermove", { pointerId: 2, clientX: 200, clientY: 200, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointerup", { pointerId: 2, bubbles: true }));
    check(Math.abs(state.left - 70) < 1 && Math.abs(state.top - 90) < 1, "checkbox label gestures do not start dragging");
    const noSelectionBefore = state.suitInputs[0].checked;
    const beforeIdleLogs = sortLogs.length;
    state.suitInputs[0].parentElement.click();
    check(state.suitInputs[0].checked !== noSelectionBefore && !handCardsClient.getSelectionContext(), "whole checkbox label remains clickable without a selection context");
    check(sortLogs.length === beforeIdleLogs, "idle filter changes trigger no selection attempt or selection log");
    handCards.mount();
    check(state.suitInputs[0].checked !== noSelectionBefore, "unavailable selection does not revert the user checkbox");
    const saved = JSON.parse(localStorage.getItem("xcHandSortFloatingPanel"));
    check(Math.abs(saved.left - 70) < 1 && Math.abs(saved.top - 90) < 1, "drag position is persisted");
    state.body.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 3, button: 0, clientX: state.left + 8, clientY: state.top + 8, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointermove", { pointerId: 3, clientX: 99999, clientY: 99999, bubbles: true }));
    panel.dispatchEvent(new PointerEvent("pointerup", { pointerId: 3, bubbles: true }));
    window.dispatchEvent(new Event("resize"));
    const rect = panel.getBoundingClientRect();
    check(rect.right <= innerWidth && rect.bottom <= innerHeight, "resize keeps panel within viewport");
    check(document.getElementById("exchangeRow").outerHTML + document.getElementById("debugRow").outerHTML === oldControls, "original exchange and debug controls are unchanged");

    const suitInput = suit => state.suitInputs.find(input => Number(input.value) === suit);
    const chosen = h => h.cardUis.filter(ui => ui.Card.Selected).map(ui => ui.id).join("");
    const configureSuits = suits => {
      state.suitInputs.forEach(input => { input.checked = suits.includes(Number(input.value)); });
      state.suitInputs[0].dispatchEvent(new Event("change", { bubbles: true }));
    };
    const setSuits = (suits, inverse = false) => {
      configureSuits(suits);
      state.selectionButtons[inverse ? 1 : 0].click();
    };
    const h = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: h } };
    handCards.mount();
    check(suitInput(3).checked && state.suitInputs.every(input => !input.disabled) && chosen(h) === "", "new hand retains configured filters without selecting cards");
    configureSuits([1]);
    check(chosen(h) === "" && h.operations.length === 0, "changing suits during selection does not select cards");
    state.selectionButtons[0].click();
    check(chosen(h) === "14", "all button selects configured active hearts");
    state.selectionButtons[1].click();
    check(chosen(h) === "023", "hearts plus inverse selects only non-hearts");
    const beforeOptions = h.operations.length;
    handCards.setOptions({ suitSelection: false, orientation: "vertical" });
    state.selectionButtons[0].dispatchEvent(new Event("click"));
    check(h.operations.length === beforeOptions && chosen(h) === "023", "basic mode blocks hidden selection actions without clearing existing cards");
    handCards.setOptions({ suitSelection: true, orientation: "horizontal" });
    check(h.operations.length === beforeOptions && suitInput(1).checked, "restoring enhanced mode retains filters without replaying selection");
    setSuits([1, 2]);
    check(chosen(h) === "134", "multiple suits select their union");
    setSuits([1, 2], true);
    check(chosen(h) === "02", "multiple suits plus inverse select their complement");
    setSuits([]);
    check(chosen(h) === "", "no suits in normal mode clears hand selection");
    setSuits([], true);
    check(chosen(h) === "01234", "no suits plus inverse selects all eligible hand cards");
    setSuits([1, 2, 3, 4], true);
    check(chosen(h) === "", "all four suits plus inverse selects none");
    h.cardUis[4].Activated = false;
    setSuits([1]);
    check(chosen(h) === "1", "disabled matching cards are skipped");
    h.cardUis[4].Activated = true;
    setSuits([]);
    h.cardUis[0].Card.FlowerOnSeat = 1;
    setSuits([1]);
    check(chosen(h) === "014", "effective suit includes transformed spades as hearts");
    setSuits([]);
    h.cardUis[0].Card.FlowerOnSeat = 3;
    h.externalSelected = 1;
    h.selectCardContext.CardSelector.SelectCountMax = 2;
    setSuits([1]);
    check(chosen(h) === "1" && h.externalSelected === 1, "total selector count reserves external selection and never overflows");
    h.externalSelected = 0;
    h.selectCardContext.CardSelector.SelectCountMax = 20;
    setSuits([]);
    h.cardUis[2].Card.IsInHand = false;
    h.cardUis[3].Card.IsVirtualCard = true;
    setSuits([], true);
    check(chosen(h) === "014", "equipment-area and virtual cards are excluded");
    setSuits([]);
    h.cardUis[2].Card.IsInHand = true;
    h.cardUis[3].Card.IsVirtualCard = false;
    h.afterClick = ui => { if (ui.id === "1") h.cardUis[4].Activated = false; };
    setSuits([1]);
    check(chosen(h) === "1", "activation changes are rechecked after each native click");
    h.afterClick = null;
    h.cardUis[4].Activated = true;
    setSuits([]);
    h.afterClick = () => { h.selectCardContext = { CardSelector: { SelectCountMax: 20, SelectedCount: 0 } }; };
    setSuits([1]);
    check(chosen(h) === "1", "selector replacement stops the remaining batch");
    h.afterClick = null;
    const beforeBlocked = h.operations.length;
    gameContext.CanOperationInGame = () => false;
    setSuits([3]);
    check(h.operations.length === beforeBlocked && !suitInput(3).disabled && suitInput(3).checked, "native operation gate blocks selection while checkbox input remains usable");
    gameContext.CanOperationInGame = () => true;
    gameContext.IsPokerDDZ = true;
    handCards.mount();
    const beforePoker = h.operations.length;
    state.selectionButtons[1].click();
    check(!suitInput(3).disabled && h.operations.length === beforePoker, "poker mode skips selection without disabling filters");
    gameContext.IsPokerDDZ = false;
    handCards.mount();
    const beforeRefresh = h.operations.length;
    handCards.mount();
    await new Promise(resolve => setTimeout(resolve, 900));
    check(h.operations.length === beforeRefresh, "refresh polling never automatically selects cards");
    const newHand = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: newHand } };
    handCards.mount();
    check(suitInput(3).checked && chosen(newHand) === "", "scene change retains filters without operating the new hand");
    configureSuits([4]);
    check(chosen(newHand) === "", "new scene filter waits for the selection button");
    state.selectionButtons[0].click();
    check(chosen(newHand) === "2" && h.operations.length === beforeRefresh, "new scene selection button uses only the new hand");
    const originalClass = laya.class;
    laya.class = () => undefined;
    setSuits([1]);
    check(chosen(newHand) === "14" && suitInput(1).checked, "missing public GameContext does not block native suit selection");
    laya.class = () => { throw Error("class not registered"); };
    setSuits([1], true);
    check(chosen(newHand) === "023", "class lookup failure still uses native card click");
    gameContext.CanOperationInGame = () => false;
    const hiddenGateBefore = newHand.operations.length;
    setSuits([1]);
    check(newHand.operations.length === hiddenGateBefore && chosen(newHand) === "023", "native click still blocks selection when public GameContext is absent");
    gameContext.CanOperationInGame = () => true;
    laya.class = originalClass;
    check(sortLogs.some(line => line.includes("suit:select")) && !sortLogs.some(line => line.includes("suit:error")), "selection diagnostics use the existing debug window bridge");

    const autoClearHand = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: autoClearHand } };
    handCards.mount();
    handCards.openSettings();
    const autoClearOption = document.getElementById("xcHandAutoClearSuitSelectionToggle");
    const beforeAutoClearOption = autoClearHand.operations.length;
    autoClearOption.click();
    check(handCards.getOptions().autoClearSuitSelection &&
      JSON.parse(localStorage.getItem("xcHandSortFloatingPanel")).autoClearSuitSelection === true &&
      autoClearHand.operations.length === beforeAutoClearOption,
      "automatic reset switch persists without changing the native card selection");
    handCards.closeSettings();
    setSuits([1]);
    check(chosen(autoClearHand) === "14" && state.suitInputs.every(input => !input.checked),
      "all selects the requested cards then clears only the suit checkboxes");
    setSuits([1], true);
    check(chosen(autoClearHand) === "023" && state.suitInputs.every(input => !input.checked),
      "inverse selects the complement then clears only the suit checkboxes");
    state.selectionButtons[1].click();
    check(chosen(autoClearHand) === "01234", "next inverse uses the cleared filter state rather than the old suits");
    autoClearHand.areChoosingCard = false;
    configureSuits([1]);
    state.selectionButtons[0].dispatchEvent(new Event("click"));
    check(suitInput(1).checked && chosen(autoClearHand) === "01234", "unavailable selection retains checked filters for the next valid action");
    autoClearHand.areChoosingCard = true;
    autoClearHand.afterClick = () => { laya.gamescene = { SelfSeatUi: { cardContainer: makeSelectableHand() } }; };
    state.selectionButtons[0].click();
    check(suitInput(1).checked, "scene replacement interrupts selection without clearing the configured filters");
    delete autoClearHand.afterClick;
    laya.gamescene = { SelfSeatUi: { cardContainer: autoClearHand } };
    handCards.setOptions({ autoClearSuitSelection: false });
    setSuits([1]);
    check(suitInput(1).checked && chosen(autoClearHand) === "14", "turning reset off restores retained filter behavior");
    handCards.setOptions({ autoClearSuitSelection: true });
    const latestPanelPreferences = JSON.parse(localStorage.getItem("xcHandSortFloatingPanel"));
    state.panel.remove();
    handCards.mount();
    check(document.querySelectorAll("#xcHandSortPanel").length === 1 && !document.getElementById("xcHandSortLauncher"), "detached panel is rebuilt without a launcher");
    recreateHandCards();
    handCards.mount();
    check(Math.abs(panelView.left - latestPanelPreferences.left) < 1 && Math.abs(panelView.top - latestPanelPreferences.top) < 1 && !panelView.hidden, "fresh panel restores the latest saved position and switch state");
    handCards.setOptions({ suitSelection: false, orientation: "vertical" });
    recreateHandCards();
    handCards.mount();
    check(!panelView.suitSelection && panelView.orientation === "vertical" && handCards.getOptions().autoClearSuitSelection,
      "rebuilt panel restores feature, orientation and automatic reset preferences");
    handCards.setOptions({ suitSelection: true });
    check(panelView.orientation === "vertical", "enabling the feature preserves the chosen orientation");
    handCards.setOptions({ sortVisibility: { CardNumber: false }, floatingSettingsButton:true });
    const oldFloatingGear = floatingGear();
    recreateHandCards();
    handCards.mount();
    oldFloatingGear.click();
    check(floatingGear() && floatingGear()!==oldFloatingGear && !document.getElementById("xcHandSortSettingsDialog"),
      "rebuilding restores the floating gear and invalidates the old handler");
    floatingGear().click();
    check(document.getElementById("xcHandFloatingSettingsToggle").checked, "settings reflect saved floating gear visibility");
    handCards.closeSettings();
    check(byMode("CardNumber").style.display === "none" && handCards.getOptions().sortVisibility.CardNumber === false &&
      handCards.getOptions().sortVisibility.CardFlower === true,
      "rebuilt panel restores hidden sort button preference without affecting other modes");
    handCards.setOptions({ sortVisibility: { CardNumber: true } });
    localStorage.setItem("xcHandSortFloatingPanel", "malformed-json");
    recreateHandCards();
    handCards.mount();
    check(!!panelView.panel.isConnected && panelView.hidden, "invalid preferences default to a hidden panel");
    check(panelView.suitSelection && panelView.orientation === "horizontal" && !handCards.getOptions().autoClearSuitSelection,
      "missing or invalid options retain enhanced horizontal defaults with automatic reset off");
    handCards.setVisible(true);
    handCards.openSettings();
    check(document.getElementById("xcHandSortVisibleToggle").checked, "core visibility bridge synchronizes the settings switch");
    handCards.setOptions({suitSelection:false,sortVisibility:{CardFlower:false,CardColor:false,CardNumber:false}});
    check(state.buttons.every(b=>b.style.display==="none") && state.panel.isConnected, "all sort buttons can be hidden in basic mode");
    handCards.setOptions({suitSelection:true,sortVisibility:{CardFlower:true,CardColor:true,CardNumber:true}});
    check(!document.getElementById("handSortPanelSwitch"), "plugin rebuild omits the old settings switch");
    const staleSettingsToggle = document.getElementById("xcHandSuitSelectionToggle");
    const staleCaption = document.getElementById("xcHandSortPluginSettingsButton");
    const storedBeforeDispose = localStorage.getItem("xcHandSortFloatingPanel");
    window.dispatchEvent(new Event("resize"));
    check(activeObservers.size === 0 && activeTimeouts.size === 0, "removed switch schedules no observers or retries");
    handCards.dispose();
    check(!document.getElementById("xcHandSortPanel") && !document.getElementById("xcHandSortSettingsDialog") && !document.getElementById("xcHandSortSwitchRow") && !document.getElementById("xcHandSortPluginSettingsButton"), "dispose removes floating panel, dialog and plugin controls together");
    check(activeIntervals.size === 0 && activeTimeouts.size === 0 && activeObservers.size === 0, "dispose releases polling, bootstrap/retry timers and all observers");
    check(localStorage.getItem("xcHandSortFloatingPanel") === storedBeforeDispose, "dispose preserves persisted preferences");
    const queriedOptions = handCards.getOptions();
    queriedOptions.orientation = "modified outside";
    check(!handCards.isVisible() && handCards.getOptions().orientation !== "modified outside" && !document.getElementById("xcHandSortPanel"), "read-only queries neither recreate UI nor expose mutable state");
    check(!handCards.setVisible(true) && !handCards.setOptions({ orientation: "vertical" }) && !handCards.mount() && !handCards.openSettings() && !handCards.requestMainPanel(), "disposed entry points do not silently restart the module");
    staleSettingsToggle.click(); staleCaption.click();
    check(!document.getElementById("xcHandSortPanel") && activeTimeouts.size === 0 && localStorage.getItem("xcHandSortFloatingPanel") === storedBeforeDispose, "detached dialog and plugin button callbacks stay inert after disposal");
    handCards.start(); handCards.start(); handCards.mount();
    const restarted = document.getElementById("xcHandSortPanel");
    staleSettingsToggle.click(); staleCaption.click();
    check(restarted && document.getElementById("xcHandSortPanel") === restarted && !document.getElementById("xcHandSortSwitchRow") && activeIntervals.size === 1 && activeObservers.size === 0, "explicit restart is idempotent and old callbacks cannot mutate the new mount");
    check(!document.getElementById("xcHandSortSettingsDialog") && localStorage.getItem("xcHandSortFloatingPanel") === storedBeforeDispose, "detached settings and caption listeners cannot reopen or change a restarted module");
    handCards.dispose();
    Object.defineProperty(document, "readyState", { configurable: true, value: "loading" });
    handCards.start(); handCards.dispose();
    document.dispatchEvent(new Event("DOMContentLoaded"));
    delete document.readyState;
    check(!document.getElementById("xcHandSortPanel") && activeTimeouts.size === 0, "dispose also cancels a pending DOM-ready bootstrap");
    handCards.start(); handCards.mount();
    const interrupted = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: interrupted } };
    configureSuits([1]);
    interrupted.afterClick = () => handCards.setMatchActive(false);
    check(!handCards.selectBySuit() && chosen(interrupted) === "1", "match end cancels the batch even while the old selector is still present");
    handCards.setMatchActive(true);
    const staleButton = state.selectionButtons[1], beforeStop = localStorage.getItem("xcHandSortFloatingPanel");
    const disabledMidSelection = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: disabledMidSelection } };
    disabledMidSelection.afterClick = () => handCards.setEnabled(false);
    handCards.openSettings();
    check(!handCards.selectBySuit() && chosen(disabledMidSelection) === "1", "plugin disable cancels remaining native clicks");
    handCards.start(); staleButton.click();
    check(handCards.status()==="disabled" && !handCards.isEnabled() && !state.panel &&
      !document.getElementById("xcHandSortSettingsDialog") && !document.getElementById("handSortPanelSwitch") &&
      activeIntervals.size===0 && activeTimeouts.size===0 && activeObservers.size===0,
      "disabled plugin releases every resource and repeat start stays disabled");
    check(localStorage.getItem("xcHandSortFloatingPanel") === beforeStop && localStorage.getItem("xcHandCardsEnabled")==="false",
      "plugin disable writes only the independent preference");
    handCards.setEnabled(true); handCards.start(); staleButton.click();
    check(handCards.status()==="running" && state.panel.style.display==="block" && activeIntervals.size===1 &&
      activeObservers.size===0 && disabledMidSelection.operations.length===1,
      "midmatch enable replays both inputs and stale controls remain inert");
    const disposedMidSelection = makeSelectableHand();
    laya.gamescene = { SelfSeatUi: { cardContainer: disposedMidSelection } };
    handCards.mount();
    configureSuits([1]);
    disposedMidSelection.afterClick = () => handCards.dispose();
    handCards.selectBySuit(false);
    check(chosen(disposedMidSelection) === "1" && !document.getElementById("xcHandSortPanel"), "disposal during a native selection stops the rest of the batch");
    await browserPositionChecks(check);
    document.getElementById("result").textContent = "PASS " + checks.length + " checks: " + checks.join("; ");
  } catch (error) {
    document.getElementById("result").textContent = "FAIL " + error.stack;
  } finally {
    handCards.dispose();
  }
}

// A same-origin iframe supplies an actual, independently resizable viewport.
// Resize notifications are explicit; dimensions and percentage layout are real DOM.
async function browserPositionChecks(check) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:0;top:0;width:1000px;height:700px;border:0";
  document.body.appendChild(frame);
  const view = frame.contentWindow, doc = frame.contentDocument;
  doc.open(); doc.write("<!doctype html><html><head></head><body></body></html>"); doc.close();
  const key = "xcHandSortFloatingPanel";
  let saved = JSON.stringify({ left: 600, top: 400, visible: true,
    suitSelection: true, orientation: "horizontal", autoClearSuitSelection: true });
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  let feature;
  const rect = () => doc.getElementById("xcHandSortPanel").getBoundingClientRect();
  const near = (actual, expected) => Math.abs(actual - expected) < 1;
  const at = (x, y) => near(rect().left, x) && near(rect().top, y);
  function mount() {
    feature?.dispose();
    feature = createHandCardsModule({ window: view, document: doc, storage, client: handCardsClient,
      handHost: { connect: () => () => {}, replay: api => api.setMatchActive(true) } });
    feature.start(); feature.setMatchActive(true); feature.mount();
  }
  async function resize(width, height) {
    frame.style.width = width + "px"; frame.style.height = height + "px";
    check(view.innerWidth === width && view.innerHeight === height, "native viewport resized to " + width + "x" + height);
    view.dispatchEvent(new view.Event("resize"));
  }
  try {
    mount();
    check(at(600, 400), "legacy pixel preference opens at its existing position");
    feature.setVisible(true);
    check(doc.getElementById("xcHandSortPanel").style.left.endsWith("%") &&
      Math.abs(JSON.parse(saved).leftRatio - 0.6) < 1e-10 && Math.abs(JSON.parse(saved).topRatio - 400 / 700) < 1e-10,
      "legacy position migrates to stored ratios and percentage CSS");
    const original = saved;
    await resize(800, 560);
    check(at(Math.min(480, 800 - rect().width - 8), Math.min(320, 560 - rect().height - 8)),
      "shrinking the viewport preserves both position percentages and clamps wide five-button panel inside edges");
    await resize(1000, 700);
    check(at(600, 400) && saved === original, "enlarging restores the original position without rewriting preferences");
    await resize(300, 140);
    check(rect().left >= 0 && rect().top >= 0 && rect().right <= 300 && rect().bottom <= 140,
      "small viewport temporarily clamps the panel inside its edges");
    feature.setOptions({ orientation: "vertical" }); feature.setVisible(false);
    check(JSON.parse(saved).leftRatio === 0.6 && JSON.parse(saved).topRatio === 400 / 700 &&
      JSON.parse(saved).autoClearSuitSelection, "settings and visibility saves while clamped retain the preferred ratios and other options");
    await resize(1000, 700);
    feature.setVisible(true);
    check(at(600, 400), "hidden resize and orientation change preserve the preferred position");
    await resize(400, 280);
    mount();
    check(at(Math.min(240, 400 - rect().width - 8), Math.min(160, 280 - rect().height - 8)),
      "new instance restores percentages with edge clamping at its current viewport size");
    await resize(1000, 700);
    check(at(600, 400), "new instance returns to the original position on enlargement");
    feature.setMatchActive(false);
    await resize(800, 560);
    feature.setMatchActive(true);
    check(at(Math.min(480, 800 - rect().width - 8), Math.min(320, 560 - rect().height - 8)),
      "next match positions the hidden panel using the latest viewport and edge clamp");
    feature.setOptions({ suitSelection: false });
    check(at(480, 320), "basic panel layout keeps the same position percentages");
    await resize(300, 140);
    const panel = doc.getElementById("xcHandSortPanel"), beforeDrag = rect();
    panel.setPointerCapture = () => {};
    panel.firstElementChild.dispatchEvent(new view.PointerEvent("pointerdown", {
      pointerId: 1, button: 0, clientX: beforeDrag.left + 5, clientY: beforeDrag.top + 5, bubbles: true }));
    panel.dispatchEvent(new view.PointerEvent("pointermove", {
      pointerId: 1, clientX: beforeDrag.left - 25, clientY: beforeDrag.top - 15, bubbles: true }));
    panel.dispatchEvent(new view.PointerEvent("pointerup", { pointerId: 1, bubbles: true }));
    check(at(beforeDrag.left - 30, beforeDrag.top - 20), "dragging a clamped panel starts from its rendered position without jumping");
    const moved = JSON.parse(saved);
    await resize(1000, 700);
    check(at(moved.leftRatio * 1000, moved.topRatio * 700), "dragging replaces the preferred percentages for future resizes");
    saved = JSON.stringify({ leftRatio: "0.5", topRatio: 2, left: 123, top: 87, visible: true });
    mount();
    check(at(123, 87), "invalid ratio fields fall back to legacy coordinates");
    feature.setVisible(true);
    check(Math.abs(JSON.parse(saved).leftRatio - 0.123) < 1e-10 &&
      Math.abs(JSON.parse(saved).topRatio - 87 / 700) < 1e-10, "fallback position saves valid normalized ratios");
    doc.documentElement.style.cssText = "overflow:scroll;scrollbar-gutter:stable";
    const scrollbarStyle = doc.createElement("style");
    scrollbarStyle.textContent = "::-webkit-scrollbar{width:24px;height:20px}";
    doc.head.appendChild(scrollbarStyle);
    doc.body.style.cssText = "margin:0;width:2000px;height:2000px";
    check(view.innerWidth > doc.documentElement.clientWidth && view.innerHeight > doc.documentElement.clientHeight,
      "real scrollbars reduce both dimensions used by percentage positioning");
    for (const zoom of [1, 1.25]) {
      doc.body.style.zoom = String(zoom);
      feature.mount();
      const before = rect(), panel = doc.getElementById("xcHandSortPanel");
      panel.setPointerCapture = () => {};
      panel.firstElementChild.dispatchEvent(new view.PointerEvent("pointerdown", {
        pointerId: 2, button: 0, clientX: before.left + 4, clientY: before.top + 4, bubbles: true }));
      for (const [dx, dy] of [[50, 30], [80, 45], [-20, -15]]) {
        panel.dispatchEvent(new view.PointerEvent("pointermove", {
          pointerId: 2, clientX: before.left + 4 + dx, clientY: before.top + 4 + dy, bubbles: true }));
        check(at(before.left + dx, before.top + dy), "hand panel keeps its mouse grab point with scrollbars at zoom " + zoom + " delta " + dx);
      }
      panel.dispatchEvent(new view.PointerEvent("pointerup", { pointerId: 2, bubbles: true }));
    }
    saved = JSON.stringify({ left: 123, top: 87, visible: true });
    mount();
    check(at(123, 87), "legacy pixel preferences retain their visible position with scrollbars");
    feature.setVisible(true);
    check(Math.abs(JSON.parse(saved).leftRatio - 123 / doc.documentElement.clientWidth) < 1e-10 &&
      Math.abs(JSON.parse(saved).left - 123) < 1e-10,
      "legacy migration and compatible pixel saves use the same usable viewport");
    const beforeDispose = saved;
    feature.dispose();
    await resize(800, 560);
    check(!doc.getElementById("xcHandSortPanel") && saved === beforeDispose,
      "disposed viewport listener cannot recreate the panel or modify preferences");
  } finally {
    feature?.dispose(); frame.remove();
  }
}

const settingsFixture = '<style>' + nativeSettingsCss + '.switch{position:relative;display:block;width:56px;height:26px}.switch input{opacity:0;width:0;height:0}.slider{position:absolute;top:0;left:0;right:0;bottom:0;border:1px solid #f2de9c;border-radius:34px;background:#23201d}.slider:before{position:absolute;content:"";height:20px;width:20px;left:2px;bottom:2px;background:#f2de9c;border-radius:50%}.status{position:absolute;top:50%;left:5px;transform:translateY(-50%)}input:checked+.slider{background:#ff7b54}input:checked+.slider:before{transform:translateX(30px)}input+.slider+.status:before{content:"关"}input:checked+.slider+.status:before{content:"开"}</style>' +
  '<div id="createIframe" style="position:fixed;left:25px;top:30px;width:230px;height:200px;transform-origin:top left"><div id="nativeControls">' +
  '<label id="exchangeRow" class="switch" style="position:absolute;left:78px;top:25px"><input id="CDKNotificationSwitch" type="checkbox"><span class="slider"></span><span class="status"></span></label>' +
  '<label id="debugRow" class="switch" style="position:absolute;left:150px;top:90px"><input id="localSkinDebugSwitch" type="checkbox"><span class="slider"></span><span class="status"></span></label>' +
  '<div id="wallpaperContainer" class="switch-container expandable-switch" style="position:absolute;left:0;top:145px;width:72px;font:14px/16px Arial;color:#f2de9c"><span class="explanation">壁纸设置</span><label class="switch"><input id="skinPaperSwitch" type="checkbox"><span class="slider"></span></label></div>' +
  '<div id="blockEffectContainer" class="switch-container expandable-switch" style="position:absolute;left:90px;top:145px;width:72px;font:14px/16px Arial;color:#f2de9c"><span class="explanation">屏蔽设置</span><label class="switch"><input id="effectBlockSwitch" type="checkbox"><span class="slider"></span></label></div></div></div>';
const html = '<!doctype html><meta charset="utf-8">' + settingsFixture + '<pre id="result">PENDING</pre><script>(' + browserFixture + ')();</script><script>' + panelSource + '</script><script>' + '(' + moduleHarness + ')();</script><script>' + browserPositionChecks + ';window.addEventListener("load", ' + browserChecks + ');</script>';
const previewArgument = process.argv.find(arg => arg.startsWith("--preview="));
const preview = process.argv.includes("--preview") || !!previewArgument;
const previewMode = previewArgument?.split("=")[1] || "horizontal";
const previewOptions = { suitSelection: previewMode !== "basic", orientation: previewMode === "vertical" ? "vertical" : "horizontal" };
const previewHtml = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#171922}</style>' + (previewMode === "settings" ? settingsFixture : '') + '<script>(' + browserFixture + ')();laya.gamescene={SelfSeatUi:{cardContainer:makeSelectableHand()}};localStorage.setItem("xcHandSortFloatingPanel",JSON.stringify({left:24,top:24,visible:true}));</script><script>' + panelSource + '</script><script>' + '(' + moduleHarness + ')();</script><script>window.addEventListener("load",()=>{handCards.mount();handCards.setVisible(true);handCards.setOptions(' + JSON.stringify(previewOptions) + ');' + (previewMode === "settings" ? 'handCards.openSettings();' : previewMode === "basic" ? '' : 'panelView.suitInputs.find(x=>x.value==="1").click();panelView.selectionButtons[1].click();') + '});</script>';

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "xc-hand-sort-test-"));
const screenshotPath = path.join(profile, "hand-sort-panel-" + previewMode + ".png");
if (preview) fs.writeFileSync(path.join(profile, "preview.html"), previewHtml);
const server = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(preview ? previewHtml : html);
});
server.listen(0, "127.0.0.1", () => {
  const browser = spawn(browserPath, [
    "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", preview ? "--window-size=500,400" : "--window-size=1000,700", "--dump-dom",
    ...(preview ? ["--force-device-scale-factor=2", "--screenshot=" + screenshotPath] : []),
    "--virtual-time-budget=5000", "--user-data-dir=" + profile,
    "http://127.0.0.1:" + server.address().port,
  ], { windowsHide: true });
  let output = "";
  let diagnostics = "";
  browser.stdout.on("data", (chunk) => { output += chunk; });
  browser.stderr.on("data", (chunk) => { diagnostics += chunk; });
  const timeout = setTimeout(() => browser.kill(), 30000);
  browser.on("error", (error) => { diagnostics += error.stack; });
  browser.on("close", () => {
    clearTimeout(timeout);
    server.close();
    const result = output.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    process.stdout.write((preview ? "Preview: " + screenshotPath : result || diagnostics || "No browser result") + "\n");
    process.stdout.write("Temporary browser profile: " + profile + "\n");
    process.exitCode = (preview ? fs.existsSync(screenshotPath) : result?.startsWith("PASS ")) ? 0 : 1;
  });
});
