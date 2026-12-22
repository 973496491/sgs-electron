'use strict'

// A channel is scoped to this shell's game webview and its actual secondary window.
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

function connectPair({ ipcMain, owner, win, profile, now = Date.now }, channel, handlers) {
  const guest = win.webContents
  const slots = [null, null]
  let disposed = false
  function allowed(sender, side) {
    if (!sender || sender.isDestroyed() || !official(sender.getURL()) || owner.isDestroyed() || win.isDestroyed()) return false
    if (side === 1) return sender === guest && sender.session === profile
    return sender.getType() === 'webview' && sender.hostWebContents === owner.webContents &&
      sender.session === owner.webContents.session
  }
  function send(slot, type, data) {
    if (!slot || slot.sender.isDestroyed()) return
    try { slot.sender.send(channel, type, { epoch: slot.state.epoch, ...data }) }
    catch (_) { /* A document may have been destroyed during navigation. */ }
  }
  function matched() {
    return slots.every((slot, side) => slot && now() - slot.at < 1800 && allowed(slot.sender, side)) &&
      sameTable(slots[0].state, slots[1].state)
  }
  const pair = { slots, matched, send, now }
  function clear(side) {
    const slot = slots[side]
    if (!slot) return
    slots[side] = null
    slot.sender.removeListener('did-start-navigation', slot.navigate)
    slot.sender.removeListener('destroyed', slot.clear)
    if (!disposed) handlers.changed(pair, side)
  }
  function receive(event, type, data) {
    const sender = event.sender, side = sender === guest ? 1 : 0
    if (disposed || !allowed(sender, side) || (event.senderFrame && event.senderFrame.parent)) return
    let slot = slots[side]
    if (slot && slot.sender !== sender) return
    if (type === 'state') {
      if (!validSeat(data) || !handlers.valid(data)) return clear(side)
      if (!slot) {
        const drop = () => clear(side)
        const navigate = (_, url, inPage, main) => { if (main && !inPage) drop() }
        slots[side] = slot = { sender, clear: drop, navigate }
        sender.on('did-start-navigation', navigate)
        sender.once('destroyed', drop)
      }
      slot.state = data
      slot.at = now()
      handlers.changed(pair, side)
      return
    }
    if (!slot || !data || data.epoch !== slot.state.epoch) return
    const source = side ? win : owner
    if (!source.isFocused() || source.isMinimized() || !source.isVisible()) return
    handlers.command(pair, side, type, data)
  }
  ipcMain.on(channel, receive)
  return () => {
    disposed = true
    ipcMain.removeListener(channel, receive)
    handlers.dispose(pair)
    clear(0)
    clear(1)
  }
}

module.exports = { connectPair, numberId, token }
