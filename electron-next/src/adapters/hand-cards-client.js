// The owner injects its real, closure-local laya. Never resolve a page-global alias.
module.exports = function createHandCardsClient({ getLaya, isEnabled }) {
  function getScene() { return getLaya()?.gamescene || null; }
  function getContainer(scene = getScene()) {
    if (!scene) return null;
    return scene.SelfSeatUi?.cardContainer || getLaya().find(scene, "SelfSeatUi", "cardContainer");
  }
  function sort(mode = "CardNumber") {
    const key = { CardNumber: "CardNumber", CardFlower: "FlowerOnSeat" }[mode];
    const colorMode = mode === "CardColor";
    const container = getContainer(), cards = container?.cardUis;
    if ((!key && !colorMode) || !Array.isArray(cards) || !cards.length ||
        typeof container.invalidateLayoutHandCard !== "function" ||
        cards.some(ui => !ui?.Card || typeof ui.clear !== "function" || typeof ui.Draw !== "function")) return false;
    if (colorMode) {
      const colored = cards.map((ui, index) => {
        const suit = Number(ui.Card.FlowerOnSeat);
        // 普通OL有效花色：1红桃、2方块为红；3黑桃、4梅花为黑。红前黑后，同色保持点击前顺序。
        const color = suit === 1 || suit === 2 ? 0 : suit === 3 || suit === 4 ? 1 : -1;
        return { ui, index, color };
      });
      if (colored.some(item => item.color < 0)) return false;
      colored.sort((a, b) => a.color - b.color || a.index - b.index);
      cards.splice(0, cards.length, ...colored.map(item => item.ui));
    } else {
      if (cards.some(ui => ui.Card[key] == null || !Number.isFinite(Number(ui.Card[key])))) return false;
      cards.sort((a, b) => a.Card[key] - b.Card[key]);
    }
    cards.forEach(ui => { ui.clear(false); ui.Draw(container); });
    container.invalidateLayoutHandCard();
    return true;
  }
  function getSelectionContext() {
    try {
      const scene = getScene(), container = getContainer(scene);
      let game;
      try { game = getLaya()?.class?.("GameContext"); } catch {}
      const context = container?.SelectContext || container?.selectCardContext;
      const selector = context?.CardSelector;
      if (!isEnabled() || !scene || game?.IsPokerDDZ ||
          (typeof game?.CanOperationInGame === "function" && !game.CanOperationInGame()) ||
          (container?.AreChoosingCard ?? container?.areChoosingCard) === false ||
          !Array.isArray(container?.cardUis) || !selector ||
          !Number.isFinite(selector.SelectCountMax) || !Number.isFinite(selector.SelectedCount)) return null;
      return { scene, container, context, selector };
    } catch { return null; }
  }
  return {
    getScene, getContainer, getSelectionContext, isEnabled, sort,
    isHandCard: ui => !!(ui?.Card?.IsInHand && !ui.Card.IsVirtualCard && typeof ui.CardUI_Click === "function"),
    click: ui => ui.CardUI_Click(),
  };
};
