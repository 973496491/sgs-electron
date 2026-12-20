// Deterministic module assembly plus execution of the real userscript host wiring.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { assemble, definitions } = require("../scripts/build-userscript-modules.cjs");
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, "../resources/daxiaochao.user.js"), "utf8").replace(/\r\n/g, "\n");
let passed = 0;
function check(name, verify) { verify(); passed++; process.stdout.write("PASS " + name + "\n"); }
function region(text, id) {
  const begin = "  // BEGIN GENERATED MODULE: " + id + "\n";
  const end = "  // END GENERATED MODULE: " + id + "\n";
  const start = text.indexOf(begin), finish = text.indexOf(end, start);
  assert(start >= 0 && finish > start);
  return { start, end: finish + end.length, begin, close: end };
}
check("committed module regions match independent sources", () => assert.equal(assemble(source), source));
check("assembly is idempotent and preserves CRLF", () => {
  const crlf = source.replace(/\n/g, "\r\n");
  assert.equal(assemble(assemble(crlf)), crlf);
});
check("stale modules regenerate without rewriting surrounding source", () => {
  let stale = source;
  for (const { id } of definitions) {
    const block = region(stale, id);
    stale = stale.slice(0, block.start) + block.begin + "  // intentionally stale\n" + block.close + stale.slice(block.end);
  }
  const untouched = "\n// unrelated integration comment\n";
  assert.equal(assemble(stale + untouched), source + untouched);
});
check("missing or duplicate boundaries fail before writing", () => {
  assert.throws(() => assemble(source.replace("// END GENERATED MODULE: hand-cards\n", "// missing\n")), /boundaries/);
  assert.throws(() => assemble(source + "  // BEGIN GENERATED MODULE: hand-cards\n"), /boundaries/);
});
const timeouts = new Map(), intervals = new Map(), events = new Map();
let sequence = 0;
const storage = new Map();
const window = {
  innerWidth: 1000, innerHeight: 700,
  setTimeout(fn) { const id = ++sequence; timeouts.set(id, fn); return id; },
  clearTimeout(id) { timeouts.delete(id); },
  setInterval(fn) { const id = ++sequence; intervals.set(id, fn); return id; },
  clearInterval(id) { intervals.delete(id); },
  requestAnimationFrame() { throw Error("unexpected UI creation"); }, cancelAnimationFrame() {},
  getComputedStyle() { throw Error("unexpected UI access"); },
};
const document = {
  body: null, readyState: "loading",
  addEventListener(type, fn) { events.set(type, fn); },
  removeEventListener(type, fn) { if (events.get(type) === fn) events.delete(type); },
  getElementById() { return null; },
  createElement() { throw Error("queries must not create DOM"); },
};
const sandbox = { window, document, laya: { gamescene: null, find: () => null }, _0x46e1d4: { v: true },
  localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) } };
const context = vm.createContext(sandbox);
const start = source.indexOf("  // BEGIN GENERATED MODULE: hand-cards-client\n");
const end = source.indexOf("  function _0x14cdaf", start);
const read = code => vm.runInContext(code, context);
const host = source.slice(source.indexOf("  function createBuiltinPluginHost("), source.indexOf("  // BEGIN GENERATED MODULE: auto-claims-client"));
const registration = source.slice(source.indexOf("  const builtinPlugins = (() => {"), source.indexOf("  // BEGIN GENERATED MODULE: xushao-client", source.indexOf("  const builtinPlugins = (() => {")));
check("plugin manager owns the startup, frame rebuild and exit", () => {
  assert(!/\bhandCards\.(?:start|mount|dispose)\(/.test(source));
  assert(source.slice(source.indexOf("  async function setProto()"), start).includes("builtinPlugins.start();"));
  assert(source.slice(source.indexOf("  function addFrame() {")).includes('builtinPlugins.mount(document.getElementById("xcPluginList"))'));
  const exit = source.slice(source.indexOf("  function Exit() {"), source.indexOf("    cleanupSkinEffectBlocker();", source.indexOf("  function Exit() {")));
  assert(exit.includes("builtinPlugins.dispose();") && exit.includes("handCards.setMatchActive(false);"));
  assert.equal(source.match(/handCards.setMatchActive\(true\)/g).length, 2);
});
check("actual single-file host initializes deferred module and compatibility bridges", () => {
  // Keep real registration, definition and manager. Only isolate unrelated plugins and cache I/O.
  Object.assign(sandbox, {
    createSelectionRatings() {}, createAutoClaims() {}, XIAOCHAO_VERSION: "test", autoTasks: {},
    createExternalPlugins: ({host}) => host,
  });
  const builtin = registration.slice(0, registration.indexOf("  })();") + 7);
  assert(builtin.includes('id:"hand-cards"'));
  read(host + builtin.replace("createBuiltinPluginHost([", "onlyHand([") +
    `\nfunction onlyHand(specs, log) {
       const matches = specs.filter(s => s.id === "hand-cards");
       if (matches.length !== 1) throw Error("duplicate or missing registration");
       const spec = matches[0], create = spec.create;
       spec.create = notify => (globalThis.plugin = create(notify));
       return createBuiltinPluginHost([spec], log);
     }\n` + source.slice(start, end));
  assert.equal(events.size, 0);
  read("builtinPlugins.start()");
  assert.equal(timeouts.size, 0, "no common-settings polling");
  const original = sandbox.plugin;
  read("builtinPlugins.start()");
  assert.equal(sandbox.plugin, original);
  assert.equal(original.status(), "running");
  assert(events.has("DOMContentLoaded"));
  assert.equal(typeof window.__xcOpenHandSortSettings, "function");
  assert.equal(window.__xcAttachHandCardsMainPanel, undefined);
  assert.equal(window.__xcIsHandSortPanelVisible(), false);
  assert.equal(window.__xcGetHandSortOptions().orientation, "horizontal");
});
check("legacy reorder action uses closure laya, never the page alias", () => {
  Object.defineProperty(window, "laya", { get() { throw Error("wrong dependency"); } });
  const calls = [];
  const container = { cardUis: [7, 2].map(number => ({ Card: { CardNumber: number },
    clear(flag) { calls.push(flag); }, Draw(owner) { assert.equal(owner, container); } })),
    invalidateLayoutHandCard() { calls.push("layout"); } };
  sandbox.laya.gamescene = { SelfSeatUi: { cardContainer: container } };
  assert.equal(vm.runInContext('reorderCard("CardNumber")', context), true);
  assert.deepEqual(container.cardUis.map(ui => ui.Card.CardNumber), [2, 7]);
  assert.deepEqual(calls, [false, false, "layout"]);
  sandbox._0x46e1d4.v = false;
  assert.equal(read('reorderCard("CardNumber")'), false);
  assert.equal(calls.length, 3);
  sandbox._0x46e1d4.v = true;
});
check("hand settings are owned by the plugin and absent from the shared grid", () => {
  assert(!source.includes('handSortPanelSwitch') && !source.includes('__xcInstallHandSortPanelButton'));
  assert.equal(typeof sandbox.plugin.mountControls, "function");
  assert.equal(sandbox.plugin.attachMainPanel({}), false, "old host replay cannot create a row");
  assert.equal(timeouts.size, 0);
});
check("disabled state survives rebuild and owner replacement without modifying display settings", () => {
  const old = sandbox.plugin, key = "xcHandCardsEnabled";
  assert(old.setEnabled(false));
  assert.equal(storage.get(key), "false");
  read("builtinPlugins.start()");
  assert.equal(old.status(), "disabled");
  assert.equal(read("reorderCard()"), false);
  assert.equal(window.__xcSetHandSortOptions({orientation:"vertical"}), false);
  assert.equal(window.__xcInstallHandSortPanelButton, undefined);
  assert.equal(storage.has("xcHandSortFloatingPanel"), false);
  assert.equal(timeouts.size + events.size, 0);
  read("builtinPlugins.dispose(); builtinPlugins.start()");
  assert(!sandbox.plugin.isEnabled() && !old.setEnabled(true));
  assert(sandbox.plugin.setEnabled(true));
  old.dispose();
  assert.equal(read("reorderCard()"), true);
});
check("failed enable stays off, failed disable stops immediately", () => {
  const { plugin, localStorage } = sandbox, write = localStorage.setItem;
  localStorage.setItem = () => { throw Error("quota"); };
  assert.equal(plugin.setEnabled(false), false);
  assert.equal(plugin.status(), "disabled");
  assert.equal(plugin.setEnabled(true), false);
  assert.equal(plugin.isEnabled(), false);
  assert.equal(timeouts.size + events.size, 0);
  localStorage.setItem = write;
  assert(plugin.setEnabled(true));
});
check("host disposal disables all legacy bridges without reinitialization", () => {
  const oldReady = events.get("DOMContentLoaded");
  read("builtinPlugins.dispose()");
  assert.equal(events.size, 0); assert.equal(timeouts.size, 0); assert.equal(intervals.size, 0);
  oldReady();
  assert.equal(window.__xcIsHandSortPanelVisible(), false);
  assert.equal(window.__xcSetHandSortPanelVisible(true), false);
  assert.equal(window.__xcOpenHandSortSettings(), null);
  assert.equal(window.__xcInstallHandSortPanelButton, undefined);
  assert.equal(window.__xcGetHandSortOptions().orientation, "horizontal");
  assert.equal(timeouts.size, 0);
});
process.stdout.write("PASS " + passed + " module assembly/host checks\n");
