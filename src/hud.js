import { passes, coupe } from './passes.js'
import { PENALTY, totalTime } from './run.js'
import { bends, DROP, LENGTH, road } from './road.js'

const el = id => document.getElementById(id)
const text = (node, str) => {
  if (node.textContent !== str) node.textContent = str
}
const pad = n => String(n).padStart(2, '0')
const distance = m => m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.ceil(m) + ' m'

// Preview the tighter arcs on approach. The smaller the radius, the
// earlier the cue appears and the farther the arrow hooks around.
const curves = bends.filter(b => Math.abs(b.peak) >= .012).map(b => {
  const curvature = Math.abs(b.peak)
  const flip = b.sign < 0
  const side = flip ? 'Left' : 'Right'
  const symbol = curvature >= .025 ? '#hairpin' : curvature >= .018 ? '#sharp' : '#bend'
  const label = symbol === '#hairpin' ? side + ' hairpin' : symbol === '#sharp' ? 'Sharp ' + side.toLowerCase() : side + ' bend'
  return { from: b.start - (symbol === '#bend' ? 65 : 100), until: b.start, symbol, label, flip }
})

export function time(t) {
  const cs = Math.round(t * 100)
  return Math.floor(cs / 6000) + ':' + pad(Math.floor(cs / 100) % 60) + '.' + pad(cs % 100)
}

function map(ctx, a, peer) {
  const r = road(a.s)
  ctx.clearRect(0, 0, 384, 360)
  ctx.save()
  ctx.translate(192, 291)
  // Rotate a rolling window of the real road to keep travel pointed up.
  ctx.rotate(-r.heading)
  ctx.lineWidth = 9
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.shadowBlur = 9
  ctx.shadowColor = '#091624b3'
  ctx.shadowOffsetY = 3
  const extent = Math.min(163, LENGTH - a.s)
  const end = road(a.s + extent)
  const across = Math.abs((end.x - r.x) * r.right.x + (end.z - r.z) * r.right.z)
  const scale = Math.min(1.65, 171 / Math.max(1, across))
  let prev = '', path
  function flush() {
    if (!prev) return
    ctx.strokeStyle = prev
    ctx.stroke(path)
  }
  ctx.globalAlpha = .97
  for (let d = -27; d <= extent + 2; d += 2) {
    const s = a.s + Math.min(d, extent)
    const p = road(s)
    const x = (p.x - r.x) * scale, y = (p.z - r.z) * scale
    const color = d < 0 ? '#fffaeb72' : Math.abs(p.curve) > .018 ? '#ff682f' : '#fffaeb'
    if (path) path.lineTo(x, y)
    if (prev !== color) {
      flush()
      prev = color
      path = new Path2D()
      path.moveTo(x, y)
    }
  }
  flush()
  if (peer && peer.s > a.s - 27 && peer.s < a.s + extent) {
    const point = road(peer.s).at(peer.x)
    ctx.beginPath()
    ctx.arc((point.x - r.x) * scale, (point.z - r.z) * scale, 11, 0, Math.PI * 2)
    ctx.fillStyle = '#6de8f7'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#122639'
    ctx.stroke()
  }
  if (extent < 163) {
    ctx.save()
    ctx.fillStyle = '#fffaeb'
    ctx.translate((end.x - r.x) * scale, (end.z - r.z) * scale)
    ctx.rotate(end.heading)
    ctx.fillRect(-14, -4, 28, 8)
    ctx.restore()
  }
  ctx.rotate(r.heading)
  ctx.translate(a.x * scale, 0)
  ctx.rotate(a.angle)
  ctx.beginPath()
  ctx.moveTo(0, -23)
  ctx.lineTo(17, 15)
  ctx.lineTo(0, 8)
  ctx.lineTo(-17, 15)
  ctx.closePath()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#fff8dc'
  ctx.fillStyle = '#fc5421'
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

export function display() {
  const watch = document.querySelector('time'), speed = el('speed'), remaining = el('remaining')
  const progress = el('progress'), warning = el('warning'), stance = el('stance')
  const penalty = el('penalty')
  penalty.textContent = '+' + PENALTY + ' s'
  const ctx = el('route').getContext('2d')
  el('length').textContent = distance(LENGTH)
  el('drop').textContent = Math.round(DROP) + ' m drop'
  progress.max = LENGTH
  let best = Infinity
  const key = 'sundive.alora.v2.time'
  try {
    const stored = Number(localStorage.getItem(key))
    if (stored > 0) best = stored
  } catch { /* Private browsing can disable storage. */ }

  function screen(status, a) {
    document.body.dataset.state = status
    if (status === 'race' || status === 'room') return
    const record = status === 'finish' && totalTime(a) < best
    if (record) {
      best = totalTime(a)
      try { localStorage.setItem(key, best) } catch { /* Keep this session's best. */ }
    }
    text(el('personal'), Number.isFinite(best) ? 'Best  ' + time(best) : '')
    if (status === 'menu' || status === 'riding') return
    const finish = status === 'finish'
    text(el('event'), finish ? (record ? 'New personal best' : 'Cape Alora • Finish') : 'Cape Alora')
    text(el('panel').querySelector('h2'), finish ? time(totalTime(a)) : 'Paused')
    const message = finish ? (record ? '' : 'Personal best  ' + time(best))
      : distance(LENGTH - a.s) + ' to go'
    text(el('message'), message)
    text(el('peak'), String(Math.round(a.peak * 3.6)))
    text(el('longest'), a.longest.toFixed(1))
    el('fines').hidden = !a.penalty
    text(el('fines').querySelector('strong'), '+' + a.penalty)
    text(el('continue').querySelector('span'), finish ? 'Ride again' : 'Resume')
  }

  function update(a, peer) {
    text(watch, time(totalTime(a)))
    penalty.hidden = a.time - a.impactAt > 1.65
    text(speed, String(Math.round(a.speed * 3.6)))
    text(remaining, distance(LENGTH - a.s) + ' left')
    progress.value = a.s
    const sliding = a.slide > .16
    const close = a.nearMiss && a.time - a.nearMiss.time < 1.15
    text(stance, a.shoulder > 0 ? 'Shoulder' : close ? 'Close pass · ' + Math.max(1, Math.round(a.nearMiss.gap * 100)) + ' cm'
      : sliding ? 'Slide' + (a.drift > 1 ? '  ' + Math.floor(a.drift) + ' m' : '')
      : a.hooked ? 'Release slide' : a.draft > .17 ? 'Drafting' : a.tuck > .3 ? 'Tuck' : '')
    const turn = curves.find(c => a.s >= c.from && a.s < c.until)
    const pass = passes.find(p => p.x == null && p.start > a.s + 1 && p.start - a.s < 2.85 * a.speed)
    const traffic = a.carS - a.s > 1 && a.carS - a.s < 2.45 * (a.speed + coupe.speed)
    warning.hidden = !turn && !pass && !traffic
    if (turn || pass || traffic) {
      const icon = warning.querySelector('svg')
      let label, symbol, flip
      if (traffic) {
        label = 'Oncoming car'
        flip = false
        symbol = '#arrow'
      } else if (pass) {
        const narrow = pass.kind === 'gallery'
        symbol = narrow ? '#narrow' : '#arrow'
        flip = pass.side > 0
        label = narrow ? 'Narrow pass' : flip ? 'Keep left' : 'Keep right'
      } else {
        symbol = turn.symbol
        flip = turn.flip
        label = turn.label
      }
      text(warning.querySelector('span'), label)
      const use = icon.querySelector('use')
      if (use.getAttribute('href') !== symbol) use.setAttribute('href', symbol)
      icon.classList.toggle('flip', flip)
    }
    map(ctx, a, peer)
  }
  return { screen, update }
}
