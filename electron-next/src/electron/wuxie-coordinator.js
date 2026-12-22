'use strict'
const { createWindowChannel, token } = require('./game-window-pair')
let sequence = 0

const connectWuxie = createWindowChannel('xc:wuxie:v1', () => {
  const links = new Map()
  const sent = new WeakMap()
  function refresh(context, updated) {
    const members = context.members()
    const peers = new Map()
    for (const source of members) {
      const game = source.state.game
      const others = members.filter(target => context.matched(source, target) &&
        (!game || !target.state.game || game === target.state.game))
      // A page without a game ID cannot bridge conflicting battles at one table.
      if (!game && new Set(others.map(slot => slot.state.game).filter(Boolean)).size > 1) continue
      peers.set(source, others)
    }
    for (const source of links.keys()) {
      if (!peers.has(source)) {
        links.delete(source)
        context.send(source, 'link', { prompt: source.state.prompt, revision: 0 })
      }
    }
    for (const [source, others] of peers) {
      const targets = others.filter(slot => peers.has(slot))
      const old = links.get(source)
      if (!targets.length) {
        if (old) context.send(source, 'link', { prompt: source.state.prompt, revision: 0 })
        links.delete(source)
        continue
      }
      targets.push(source)
      const signature = JSON.stringify(targets.map(({ id, state }) => [id, state.game, state.prompt]))
      const changed = !old || old.signature !== signature
      const link = changed ? { targets, signature, revision: ++sequence } : old
      if (changed) links.set(source, link)
      if (changed || source === updated) {
        context.send(source, 'link', { prompt: source.state.prompt, revision: link.revision })
      }
    }
  }
  return {
    valid: s => (s.game === '' || token(s.game)) && Number.isSafeInteger(s.prompt) && s.prompt >= 0,
    changed: refresh,
    command(context, source, type, data) {
      const state = source.state
      if (type !== 'pass' || !state.prompt || state.prompt !== data.prompt || sent.get(source) === state.prompt) return
      refresh(context, null)
      const link = links.get(source)
      if (!link || data.revision !== link.revision) return
      for (const target of link.targets) {
        const local = links.get(target), prompt = target.state.prompt
        if (!local || !prompt || sent.get(target) === prompt) continue
        sent.set(target, prompt)
        context.send(target, 'pass', { prompt, revision: local.revision })
      }
    }
  }
})

module.exports = { connectWuxie }
