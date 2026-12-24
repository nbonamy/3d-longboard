import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'

export function seed(value) {
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function paint(width, height, draw) {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  const ctx = image.getContext('2d')
  draw(ctx, width, height)
  return image.toDataURL()
}

export const orange = '#ff5327', gold = '#ffb234', ink = '#112939', cream = '#fff1cb'

export function emblem(ctx, x, y, radius) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(radius / 100, radius / 100)
  ctx.beginPath()
  ctx.arc(0, 0, 100, 0, 2 * Math.PI)
  ctx.clip()
  ctx.fillStyle = orange
  ctx.fillRect(-100, -100, 200, 200)
  ctx.fillStyle = gold
  ctx.beginPath()
  ctx.arc(-24, -23, 41, 0, 2 * Math.PI)
  ctx.fill()
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.moveTo(-110, 30)
  ctx.bezierCurveTo(-40, 35, -8, -24, 117, -49)
  ctx.lineTo(117, 110)
  ctx.lineTo(-110, 110)
  ctx.fill()
  ctx.fillStyle = cream
  ctx.beginPath()
  ctx.moveTo(100, -28)
  ctx.bezierCurveTo(-48, 14, 53, 29, -93, 79)
  ctx.bezierCurveTo(155, 22, -9, 20, 100, -28)
  ctx.fill()
  ctx.restore()
}

function jersey(ctx, w, h, rival) {
  const accent = rival ? '#24cbf6' : '#dc4821', trim = rival ? cream : '#edac43'
  const base = rival ? '#13538d' : '#f5ead1'
  ctx.fillStyle = base
  ctx.fillRect(0, 0, w, h)
  for (const [y, size, color] of [
    [0, 76, accent], [76, 5, ink], [88, 3, trim], [436, 5, accent],
    [448, 17, trim], [465, 19, accent], [484, 28, ink],
  ]) {
    ctx.fillStyle = color
    ctx.fillRect(0, y, w, size)
  }
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 5, h)
  ctx.fillRect(w - 5, 0, 5, h)
  ctx.save()
  ctx.translate(512, 214)
  ctx.scale(1.06, 1)
  emblem(ctx, 0, 0, 97)
  ctx.restore()
  emblem(ctx, 109, 188, 42)
  ctx.fillStyle = rival ? cream : ink
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 46px "Barlow Condensed", sans-serif'
  ctx.fillText('SUNDIVE', 512, 369, 206)
  // Raglan panels, topstitching and the shadow under the collar.
  for (const x of [256, 768]) {
    const side = ctx.createLinearGradient(x - 100, 0, x + 100, 0)
    side.addColorStop(0, '#24151600')
    side.addColorStop(.5, '#24151673')
    side.addColorStop(1, '#24151600')
    ctx.fillStyle = side
    ctx.fillRect(x - 100, 0, 200, h)
    ctx.fillStyle = ink
    ctx.fillRect(x - 13, 0, 26, h)
    ctx.fillStyle = accent
    ctx.fillRect(x - 6, 0, 12, h)
  }
  ctx.strokeStyle = '#724d348a'
  ctx.lineWidth = 2
  ctx.setLineDash([5, 3])
  for (const y of [71, 84, 488, 497]) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  const neck = ctx.createLinearGradient(0, 0, 0, 108)
  neck.addColorStop(0, '#140b09bf')
  neck.addColorStop(1, '#140b0900')
  ctx.fillStyle = neck
  ctx.fillRect(0, 0, w, 108)
}

export function jerseyMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  jersey(ctx, 1024, 512, false)
  ctx.translate(1024, 0)
  jersey(ctx, 1024, 512, true)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// The gap between the two closest stones goes to zero at a joint. Warp
// the sample positions with the grain to break up straight fracture lines.
function joint(field, x, y) {
  let first = Infinity, second = Infinity
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const k = ((i & 7) + (j & 7) * 8) * 2
      const dx = x - i - (.09 + .82 * field[k])
      const dy = y - j - (.09 + .82 * field[k+1])
      const d = dx * dx + dy * dy
      if (d < first) { second = first; first = d }
      else if (d < second) second = d
    }
  }
  return Math.sqrt(second) - Math.sqrt(first)
}

// Four seamless mipmapped channels for ridges, aggregate, grit and joints.
export function detailMap() {
  const rng = seed(141), n = 512
  const data = new Uint8Array(n * n * 4)
  const field = Float32Array.from({ length: n * n }, () => rng())
  const sample = (x, y, period) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
    const at = (x, y) => field[(x & (period - 1)) + n * (y & (period - 1))]
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v)
      + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let edge = 0, gravel = 0
    for (let s = 4, weight = .38; s <= n; s *= 2, weight *= .655) {
      const t = sample(i * s / n + 4.1, j * s / n + 8.53, s)
      edge += Math.abs(2 * t - 1) * weight
      gravel += t * weight
    }
    data[k++] = Math.min(255, edge * 230)
    data[k++] = Math.min(255, gravel * 250)
    data[k++] = 255 * (.54 * field[j * n + i] + .46 * rng())
    const gap = joint(field, 8 * i / n + .68 * gravel, 8 * j / n + .52 * edge)
    data[k++] = Math.min(255, 360 * Math.sqrt(gap))
  }
  const map = new DataTexture(data, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
