'use strict'
const { connectPair, token } = require('./game-window-pair')

function connectWuxie(options) {
  let sequence = 0, pair = null
  function link({ slots, send }, revision) {
    for (const slot of slots) if (slot) send(slot, 'link', { prompt: slot.state.prompt, revision })
  }
  function refresh(context) {
    const { slots, matched } = context
    const a = slots[0] && slots[0].state, b = slots[1] && slots[1].state
    if (!matched() || (a.game && b.game && a.game !== b.game)) {
      if (pair) link(context, 0)
      pair = null
      return
    }
    const signature = JSON.stringify(slots.map(({ state }) =>
      [state.epoch, state.room, state.game, state.seat, state.roster[state.seat], state.prompt]))
    if (!pair || signature !== pair.signature) pair = { signature, revision: ++sequence }
    link(context, pair.revision)
  }
  return connectPair(options, 'xc:wuxie:v1', {
    valid: s => (s.game === '' || token(s.game)) && Number.isSafeInteger(s.prompt) && s.prompt >= 0,
    changed: refresh,
    command(context, side, type, data) {
      const state = context.slots[side].state
      if (type !== 'pass' || !pair || !state.prompt || state.prompt !== data.prompt) return
      refresh(context)
      if (!pair || data.revision !== pair.revision || pair.sent) return
      pair.sent = true
      for (const target of context.slots) {
        if (target.state.prompt) context.send(target, 'pass', { prompt: target.state.prompt, revision: pair.revision })
      }
    },
    dispose(context) { link(context, 0); pair = null }
  })
}

module.exports = { connectWuxie }
