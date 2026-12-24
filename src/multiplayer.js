import './multiplayer.css'
import { Match, connect } from './match.js'
import { HZ, result } from './race.js'
import { time } from './hud.js'
import { totalTime } from './run.js'
import { track } from './analytics.js'

const el = id => document.getElementById(id)
const text = (node, value) => {
  if (node.textContent !== value) node.textContent = value
}
const entryErrors = {
  'not-found': 'No room with that code. Check it and try again.',
  full: 'Both spots are taken.',
  locked: 'That race is already underway.',
  busy: 'Rooms are busy. Try again in a moment.',
}

export function multiplayer({ switchTo, audio }) {
  const title = el('room-title'), event = el('room-event'), entry = el('entry')
  const race = el('race'), code = el('code'), copy = el('copy-code'), roster = el('roster')
  const mine = el('mine'), theirs = el('theirs'), message = el('room-message')
  const initials = el('initials'), invite = el('invite')
  const standing = el('standing'), signal = el('signal')
  let match, attempt = 0, lastCount, copied

  function note(value, error = false) {
    text(message, value)
    message.classList.toggle('error', error)
  }

  function busy(value) {
    for (const id of ['create', 'join', 'initials', 'invite']) el(id).disabled = value
  }

  function open() {
    busy(false)
    note('')
    code.textContent = ''
    text(title, 'Multiplayer')
    text(event, 'Cape Alora • Head to head')
    text(el('leave'), 'Back to menu')
    entry.hidden = false
    copy.hidden = roster.hidden = race.hidden = true
    switchTo('room', true)
  }

  function leave() {
    attempt++
    clearTimeout(copied)
    const room = match?.room
    match = null
    room?.leave()
    document.body.removeAttribute('data-watching')
    switchTo('menu')
  }

  const rivalName = () => match?.peer?.name || 'Rival'

  function refresh() {
    if (!match) return
    const { phase, host, room, connected, peer } = match
    const lobby = phase === 'lobby', finished = phase === 'finished'
    if (phase === 'racing' && connected) {
      if (document.body.dataset.state !== 'race') {
        lastCount = null
        switchTo('race', true)
      }
      if (document.hidden) match.pause()
      return
    }
    const closed = phase === 'closed'
    switchTo('room', true)
    entry.hidden = true
    copy.hidden = !lobby
    roster.hidden = closed
    race.hidden = !host || !connected || closed
    text(el('leave'), closed ? 'Back to menu' : 'Leave room')
    if (closed) {
      text(event, 'Cape Alora • Multiplayer')
      text(title, 'Room closed')
      note(match.reason === 'host-left' ? 'The host left the room.' : 'The connection ended.')
      return
    }
    const { me, other } = match.race || {}
    const local = room.players.find(p => p.id === room.id)
    const slot = (node, name, rider, role) => {
      text(node.querySelector('strong'), name)
      text(node.querySelector('small'), finished && rider.penalty ? '+' + rider.penalty + ' s' : '')
      text(node.querySelector('span'), finished ? time(totalTime(rider)) : role)
    }
    const connecting = !room.connected || (peer && !peer.connected)
    slot(mine, local?.name ? local.name + ' · You' : 'You', me, host ? 'Host' : 'Guest')
    slot(theirs, peer ? rivalName() : 'Open spot', other, !peer ? 'Waiting' : host ? 'Guest' : 'Host')
    theirs.classList.toggle('empty', !peer)
    if (finished) {
      const gap = totalTime(me) - totalTime(other)
      mine.style.order = gap > .001 ? '1' : '0'
      text(title, result(me, other))
      text(event, 'Cape Alora • Finish')
      note(Math.abs(gap) > .001 ? (gap < 0 ? 'Won' : 'Lost') + ' by ' + Math.abs(gap).toFixed(3) + ' s' : 'Same time')
      text(race.querySelector('span'), 'Rematch')
    } else {
      mine.style.order = ''
      text(code, room.code)
      text(event, lobby ? 'Cape Alora • Multiplayer' : 'Room ' + room.code)
      text(title, lobby ? 'Room code' : 'Paused')
      text(race.querySelector('span'), lobby ? 'Start race' : 'Resume')
      note(connecting ? 'Reconnecting…' : !peer ? 'Share this code with a friend.'
        : host ? '' : lobby ? 'Waiting for the host to start.' : 'Waiting for the host to resume.')
    }
  }

  async function enter(join) {
    const name = initials.value.trim().toUpperCase()
    const value = join ? invite.value.trim().toUpperCase() : ''
    if (name && !/^[A-Z0-9]{3}$/.test(name)) {
      initials.focus()
      return note('Use three letters or digits, or leave initials blank.', true)
    }
    if (join && !/^[A-Z0-9]{6}$/.test(value)) {
      invite.focus()
      return note('Enter the six-character room code.', true)
    }
    audio.enable()
    const request = ++attempt
    busy(true)
    note(join ? 'Joining room…' : 'Creating room…')
    try {
      const room = await connect(value, name)
      if (attempt !== request) return room.leave()
      match = new Match(room, refresh, action => track(action, true))
      refresh()
    } catch (error) {
      if (attempt !== request) return
      note(entryErrors[error.message] || 'Can’t reach multiplayer. Try again in a moment.', true)
      busy(false)
    }
  }

  el('multiplayer').onclick = open
  el('create').onclick = () => enter(false)
  el('join-form').onsubmit = e => { e.preventDefault(); enter(true) }
  race.onclick = () => match.phase === 'paused' ? match.resume() : match.start()
  el('leave').onclick = leave
  copy.onclick = async () => {
    const current = match
    try {
      await navigator.clipboard.writeText(code.textContent)
      if (match !== current || match.phase !== 'lobby') return
      note('Code copied')
      clearTimeout(copied)
      copied = setTimeout(() => {
        if (match === current && match.phase === 'lobby') refresh()
      }, 1500)
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      note('Select and copy the code to share it.')
    }
  }
  addEventListener('pagehide', () => { if (match) leave() })

  function roomKey(e) {
    if (e.code === 'Escape') {
      if (!e.repeat) {
        if (!match || ['lobby', 'finished', 'closed'].includes(match.phase)) leave()
        else match.resume()
      }
      return true
    }
    if (e.target instanceof HTMLInputElement) {
      if (e.target === initials && e.code === 'Enter' && !e.repeat) el('create').click()
      return true
    }
    if (e.code === 'KeyP' && !e.repeat && match?.phase === 'paused') match.resume()
    if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
      if (!race.hidden) race.click()
      else if (!entry.hidden) el('create').click()
    }
    return false
  }

  function hud(me, other, watching) {
    const difference = me.s - other.s
    const arrived = me.status === 'finish', together = Math.abs(difference) < .5
    const place = arrived && other.status === 'finish' ? result(me, other)
      : together ? 'Even' : difference > 0 ? '1st' : '2nd'
    text(standing.querySelector('strong'), watching ? rivalName() : place)
    text(standing.querySelector('span'), watching ? 'Watching' : other.status === 'finish' ? rivalName() + ' finished'
      : together ? 'Side by side' : Math.round(Math.abs(difference)) + (difference > 0 ? ' m ahead' : ' m behind'))
    document.body.toggleAttribute('data-watching', watching)
    const count = match.countdown
    if (count !== lastCount) {
      audio.beep(count === 0)
      lastCount = count
    }
    const go = !count && match.race.tick - match.base < HZ * .62
    const note = arrived && !watching ? 'Finished' : ''
    text(signal, count ? String(count) : go ? 'Go!' : note)
    signal.className = count ? '' : go ? 'go' : 'note'
  }
  return { get match() { return match }, roomKey, hud, rivalName }
}
