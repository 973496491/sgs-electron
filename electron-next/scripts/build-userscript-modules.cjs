// Updates marked module regions and version fields; other handwritten code is preserved.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const definitions = [
  { id: "room-ready-client", file: "src/adapters/room-ready-client.js", name: "createRoomReadyClient" },
  { id: "room-ready", file: "src/features/room-ready.js", name: "createRoomReady" },
  { id: "wuxie-client", file: "src/adapters/wuxie-client.js", name: "createWuxieClient" },
  { id: "wuxie-buttons", file: "src/adapters/wuxie-buttons.js", name: "createWuxieButtons" },
  { id: "wuxie-pass", file: "src/features/wuxie-pass.js", name: "createWuxiePass" },
  { id: "ol-skin-voice", file: "src/adapters/ol-skin-voice.js", name: "buildOlSkinVoice" },
  { id: "ten-year-voice-targets", file: "src/adapters/ten-year-voice-targets.js", name: "buildTenYearVoiceTargets" },
  { id: "shixi-client", file: "src/adapters/shixi-client.js", name: "createShiXiClient" },
  { id: "shixi-tags", file: "src/features/shixi-tags.js", name: "createShiXiTags" },
  { id: "peixiu-client", file: "src/adapters/peixiu-client.js", name: "createPeiXiuClient" },
  { id: "peixiu-solver", file: "src/features/peixiu-solver.js", name: "createPeiXiuSolver" },
  { id: "peixiu-assist", file: "src/features/peixiu-assist.js", name: "createPeiXiuAssist" },
  { id: "sha-count", file: "src/features/sha-count.js", name: "createShaCountDisplay" },
  { id: "auto-claims-client", file: "src/adapters/auto-claims-client.js", name: "createAutoClaimsClient" },
  { id: "auto-claims", file: "src/features/auto-claims.js", name: "createAutoClaims" },
  { id: "selection-ratings-client", file: "src/adapters/selection-ratings-client.js", name: "createSelectionRatingsClient" },
  { id: "selection-ratings", file: "src/features/selection-ratings.js", name: "createSelectionRatings" },
  { id: "external-plugins", file: "src/features/external-plugins.js", name: "createExternalPlugins" },
  { id: "native-skin-groups", file: "src/features/native-skin-groups.js", name: "getNativeSkinGroups" },
  { id: "native-skin-link", file: "src/features/native-skin-link.js", name: "createNativeSkinLink" },
  { id: "native-skin-labels", file: "src/features/native-skin-labels.js", name: "getNativeSkinLabels" },
  { id: "ten-year-static-catalog", file: "src/features/ten-year-static-catalog.js", name: "getTenYearStaticCatalog" },
  { id: "ten-year-dynamic-catalog", file: "src/features/ten-year-dynamic-catalog.js", name: "getTenYearDynamicCatalog" },
  { id: "ten-year-dynamic", file: "src/features/ten-year-dynamic.js", name: "createTenYearDynamic" },
  { id: "mobile-skin-catalog", file: "src/features/mobile-skin-catalog.js", name: "getMobileSkinCatalog" },
  { id: "mobile-player", file: "src/features/mobile-player.js", name: "createMobilePlayer" },
  { id: "mobile-local-media", file: "src/adapters/mobile-local-media.js", name: "createMobileLocalMedia" },
  { id: "mobile-skin-assets", file: "src/adapters/mobile-skin-assets.js", name: "createMobileSkinAssets" },
  { id: "mobile-motion", file: "src/features/mobile-motion.js", name: "createMobileMotionController" },
  { id: "mobile-skins", file: "src/features/mobile-skins.js", name: "createMobileSkins" },
  { id: "ten-year-native", file: "src/features/ten-year-native.js", name: "createTenYearNative" },
  { id: "ten-year-voice-catalog", file: "src/features/ten-year-voice-catalog.js", name: "getTenYearVoiceCatalog" },
  { id: "ten-year-voice-library", file: "src/features/ten-year-voice-library.js", name: "createTenYearVoiceLibrary" },
  { id: "ten-year-voice-client", file: "src/adapters/ten-year-voice-client.js", name: "createTenYearVoiceClient" },
  { id: "ten-year-voice-bindings", file: "src/features/ten-year-voice-bindings.js", name: "createTenYearVoiceBindings" },
  { id: "ten-year-voice", file: "src/features/ten-year-voice.js", name: "createTenYearVoice" },
  { id: "skin-catalog-client", file: "src/features/skin-catalog-client.js", name: "createSkinCatalogClient" },
  { id: "browser-skin-download", file: "src/adapters/browser-skin-download.js", name: "createBrowserSkinDownload" },
  { id: "browser-catalog-worker", file: "src/features/browser-catalog-worker.js", name: "browserCatalogWorker", inline: require("./build-browser-catalog.cjs") },
  { id: "browser-skin-catalog", file: "src/features/browser-skin-catalog.js", name: "createBrowserSkinCatalog" },
  { id: "other-seat-skin", file: "src/features/other-seat-skin.js", name: "createOtherSeatSkin" },
  { id: "native-skin-tabs", file: "src/features/native-skin-tabs.js", name: "createNativeSkinTabs" },
  { id: "xushao-client", file: "src/adapters/xushao-client.js", name: "createXuShaoClient" },
  { id: "xushao-assist", file: "src/features/xushao-assist.js", name: "createXuShaoAssist" },
  { id: "local-sgx-client", file: "src/adapters/local-sgx-client.js", name: "createLocalSgxClient" },
  { id: "local-sgx", file: "src/features/local-sgx.js", name: "createLocalSgx" },
  { id: "deck-visibility", file: "src/features/deck-visibility.js", name: "createDeckVisibilityPanel" },
  { id: "card-theme-client", file: "src/adapters/card-theme-client.js", name: "createCardThemeClient" },
  { id: "card-theme", file: "src/features/card-theme.js", name: "createCardThemeFeature" },
  { id: "card-effects", file: "src/features/card-effects.js", name: "createCardEffects" },
  { id: "top-marquee", file: "src/features/top-marquee.js", name: "createTopMarqueeModule" },
  { id: "hand-cards-client", file: "src/adapters/hand-cards-client.js", name: "createHandCardsClient" },
  { id: "hand-cards", file: "src/features/hand-cards.js", name: "createHandCardsModule" },
];
function assemble(source) {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  let output = source.replace(/\r\n/g, "\n");
  for (const definition of definitions) {
    const begin = "  // BEGIN GENERATED MODULE: " + definition.id;
    const end = "  // END GENERATED MODULE: " + definition.id;
    const start = output.indexOf(begin + "\n"), finish = output.indexOf(end + "\n");
    assert(start >= 0 && finish > start && output.indexOf(begin + "\n", start + 1) < 0 && output.indexOf(end + "\n", finish + 1) < 0,
      "Missing or duplicate module boundaries: " + definition.id);
    const factory = require(path.join(root, definition.file));
    assert.equal(typeof factory, "function");
    const text = begin + "\n  // Source: " + definition.file + "; run npm run build:userscript. Do not edit this block.\n" +
      "  const " + definition.name + " = " + (definition.inline ? definition.inline(factory) : factory.toString()).replace(/\r\n/g, "\n").replace(/\n(?=.)/g, "\n  ") + ";\n" + end;
    output = output.slice(0, start) + text + output.slice(finish + end.length);
  }
  return newline === "\r\n" ? output.replace(/\n/g, "\r\n") : output;
}
function stampVersion(source, version) {
  assert(typeof version === "string" && /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(version),
    "version.json must contain a three-part numeric version.");
  const patterns = [
    /^(\/\/[ \t]*@version[ \t]+)[^\r\n]+/gm,
    /^([ \t]*const XIAOCHAO_VERSION = ")[^"\r\n]+(";)/gm,
  ];
  for (const pattern of patterns) {
    const matches = [...source.matchAll(pattern)];
    assert.equal(matches.length, 1, "Missing or duplicate userscript version marker: " + pattern);
    const match = matches[0];
    source = source.replace(pattern, () => match[1] + version + (match[2] || ""));
  }
  return source;
}
function build(source, version) {
  return stampVersion(assemble(source), version);
}
if (require.main === module) {
  const target = path.join(root, "resources/daxiaochao.user.js");
  const record = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf8").replace(/^\uFEFF/, ""));
  const source = fs.readFileSync(target, "utf8"), output = build(source, record.version);
  if (process.argv.includes("--check")) {
    if (output !== source) { process.stderr.write("Userscript modules or version are stale; run npm run build:userscript.\n"); process.exitCode = 1; }
    else process.stdout.write("Userscript modules and version are current.\n");
  } else {
    if (output !== source) fs.writeFileSync(target, output, "utf8");
    process.stdout.write(output === source ? "Userscript modules and version unchanged.\n" : "Userscript modules and version updated.\n");
  }
}
module.exports = { assemble, definitions, stampVersion, build };
