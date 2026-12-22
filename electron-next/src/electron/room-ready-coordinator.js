'use strict'
const { createWindowChannel, numberId } = require('./game-window-pair')
// A primary document can outlive several secondary windows.
let sequence = 0

const connectRoomReady = createWindowChannel('xc:room-ready:v1', () => {
  // Freeze the eligible recipients at the actual click. Joining mid-request
  // must not opt a new player into a previous action.
  const pending = new Map()
  const following = new Map()
  function eligible(context, source, target) {
    return context.matched(source, target) && source.state.master === target.state.master
  }
  return {
    valid: s => typeof s.ready === 'boolean' && numberId(s.master) && s.master !== s.roster[s.seat],
    command(context, source, type, data) {
      if (type !== 'manual' || typeof data.ready !== 'boolean' || source.state.ready === data.ready) return
      following.delete(source)
      pending.delete(source)
      const targets = new Set(context.members().filter(target => eligible(context, source, target)))
      if (!targets.size) return
      // A newer manual decision supersedes an older one at this table only.
      for (const target of targets) pending.delete(target)
      pending.set(source, { targets, ready: data.ready, until: context.now() + 6000 })
    },
    changed(context, updated) {
      for (const [target, source] of following) {
        if (eligible(context, source, target)) continue
        following.delete(target)
        context.send(target, 'reset', { sequence: ++sequence })
      }
      for (const [source, intent] of pending) {
        for (const target of intent.targets) {
          if (!eligible(context, source, target)) intent.targets.delete(target)
        }
        if (!intent.targets.size || context.now() >= intent.until) {
          pending.delete(source)
          continue
        }
        if (source !== updated || source.state.ready !== intent.ready) continue
        pending.delete(source)
        const state = source.state
        for (const target of intent.targets) {
          // The destination reconciles an earlier in-flight action with the newest desired state.
          following.set(target, source)
          context.send(target, 'follow', {
            room: state.room, master: state.master, peer: state.roster[state.seat], peerSeat: state.seat,
            sequence: ++sequence, ready: state.ready, sentAt: context.now()
          })
        }
      }
    }
  }
})

module.exports = { connectRoomReady }
