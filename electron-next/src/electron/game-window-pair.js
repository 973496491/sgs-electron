'use strict'

// A channel is scoped to this shell's game webview and its registered secondary windows.
// Each feature has its own snapshots and clears them on navigation or destruction.
const numberId = value => typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)
const token = value => typeof value === 'string' && /^[a-z0-9-]{1,80}$/i.test(value)
const official = url => /^https:\/\/web\.sanguosha\.com\/220\/h5_2\//.test(url)

function validSeat(s) {
  return !!s && numberId(s.room) && token(s.epoch) && Number.isInteger(s.seat) && s.seat >= 0 &&
    Array.isArray(s.roster) && s.roster.length <= 32 && numberId(s.roster[s.seat]) &&
    s.roster.every(id => id === '' || numberId(id))
}
function sameTable(a, b) {
  if (a.room !== b.room || a.seat === b.seat) return false
  const left = a.roster[a.seat], right = b.roster[b.seat]
  return left !== right && b.roster[a.seat] === left && a.roster[b.seat] === right
}

// One listener per shell and feature. The primary game is optional: two registered
// secondary pages can share a table even while the primary is at login.
function createWindowChannel(channel, createHandlers) {
  const groups = new WeakMap()
  return function connect({ ipcMain, owner, win, profile, now = Date.now }) {
    let group = groups.get(owner)
    if (!group) {
      group = createGroup({ ipcMain, owner, now }, channel, createHandlers())
      groups.set(owner, group)
    }
    const page = win.webContents
    if (!group.add(page, win, profile)) return () => {}
    let connected = true
    return () => {
      if (!connected) return
      connected = false
      if (group.remove(page)) groups.delete(owner)
    }
  }
}

function createGroup({ ipcMain, owner, now }, channel, handlers) {
  const guests = new Map()
  const slots = new Map()
  let serial = 0
  function sourceOf(sender) {
    if (!sender || sender.isDestroyed() || owner.isDestroyed() || !official(sender.getURL())) return null
    const guest = guests.get(sender)
    if (guest) return !guest.win.isDestroyed() && sender.session === guest.profile ? guest.win : null
    if (sender.getType() === 'webview' && sender.hostWebContents === owner.webContents &&
        sender.session === owner.webContents.session) return owner
    return null
  }
  function current(slot) {
    return slots.get(slot.win) === slot && now() - slot.at < 1800 && sourceOf(slot.sender) === slot.win
  }
  function matched(a, b) {
    return a !== b && current(a) && current(b) && sameTable(a.state, b.state)
  }
  function send(slot, type, data) {
    if (slots.get(slot.win) !== slot || sourceOf(slot.sender) !== slot.win) return
    try { slot.sender.send(channel, type, { epoch: slot.state.epoch, ...data }) }
    catch (_) { /* A document may have been destroyed during navigation. */ }
  }
  const context = { members: () => Array.from(slots.values()).filter(current), matched, send, now }
  function clear(slot) {
    if (!slot || slots.get(slot.win) !== slot) return
    slots.delete(slot.win)
    slot.sender.removeListener('did-start-navigation', slot.navigate)
    slot.sender.removeListener('destroyed', slot.drop)
    handlers.changed(context, null)
  }
  function receive(event, type, data) {
    if (event.senderFrame && event.senderFrame.parent) return
    const sender = event.sender, win = sourceOf(sender)
    if (!win) return
    let slot = slots.get(win)
    if (slot && slot.sender !== sender) return
    if (type === 'state') {
      if (!validSeat(data) || !handlers.valid(data)) return clear(slot)
      // Never revive an old intent when a seat, document or expired heartbeat returns.
      if (slot && (!current(slot) || slot.state.epoch !== data.epoch || slot.state.room !== data.room ||
          slot.state.seat !== data.seat || slot.state.roster[data.seat] !== data.roster[data.seat])) {
        clear(slot)
        slot = null
      }
      if (!slot) {
        slot = { sender, win, id: ++serial }
        slot.drop = () => clear(slot)
        slot.navigate = (_, url, inPage, main) => { if (main && !inPage) slot.drop() }
        slots.set(win, slot)
        sender.on('did-start-navigation', slot.navigate)
        sender.once('destroyed', slot.drop)
      }
      slot.state = data
      slot.at = now()
      handlers.changed(context, slot)
      return
    }
    if (!slot || !current(slot) || !data || data.epoch !== slot.state.epoch) return
    if (!win.isFocused() || win.isMinimized() || !win.isVisible()) return
    handlers.command(context, slot, type, data)
  }
  ipcMain.on(channel, receive)
  return {
    add(page, win, profile) {
      if (guests.has(page)) return false
      guests.set(page, { win, profile })
      return true
    },
    remove(page) {
      const guest = guests.get(page)
      guests.delete(page)
      clear(slots.get(guest.win))
      if (guests.size) return false
      ipcMain.removeListener(channel, receive)
      clear(slots.get(owner))
      return true
    }
  }
}

module.exports = { createWindowChannel, numberId, token }
