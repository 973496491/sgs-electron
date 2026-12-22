'use strict'
const { connectPair, numberId } = require('./game-window-pair')
// A primary document can outlive several secondary windows.
let sequence = 0

// A foreground button click arms one direction. A later confirmed change of
// that player's seat is the only thing that can commit the action.
function connectRoomReady(options) {
  let pending = null, linked = null
  function signature({ slots, matched }) {
    if (!matched() || slots[0].state.master !== slots[1].state.master) return null
    return JSON.stringify(slots.map(({ state: s }) => [s.epoch, s.room, s.master, s.seat, s.roster[s.seat]]))
  }
  function unlink(pair) {
    pending = null
    if (linked) {
      for (const slot of pair.slots) if (slot) pair.send(slot, 'reset', { sequence: ++sequence })
      linked = null
    }
  }
  return connectPair(options, 'xc:room-ready:v1', {
    valid: s => typeof s.ready === 'boolean' && numberId(s.master) && s.master !== s.roster[s.seat],
    command(pair, side, type, data) {
      if (type !== 'manual' || typeof data.ready !== 'boolean') return
      const key = signature(pair)
      const slot = pair.slots[side]
      if (!key || slot.state.ready === data.ready) return
      pending = { key, side, ready: data.ready, until: pair.now() + 6000 }
    },
    changed(pair, side) {
      const key = signature(pair)
      if (key !== linked) { unlink(pair); linked = key }
      if (!pending) return
      if (pending.key !== key || pair.now() >= pending.until) { pending = null; return }
      if (side !== pending.side) return
      const source = pair.slots[side].state
      if (source.ready !== pending.ready) return
      pending = null
      const target = pair.slots[1 - side]
      // A previous follow may still be awaiting confirmation. Let the destination
      // reconcile the newest desired state against its own live controls.
      pair.send(target, 'follow', {
        room: source.room, master: source.master, peer: source.roster[source.seat], peerSeat: source.seat,
        sequence: ++sequence, ready: source.ready, sentAt: pair.now()
      })
    },
    dispose: unlink
  })
}

module.exports = { connectRoomReady }
