import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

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

export function jersey(ctx, w, h, rival = false) {
  const accent = rival ? '#24cbf6' : orange, trim = rival ? cream : gold
  const base = rival ? '#13538d' : cream
  ctx.fillStyle = base
  ctx.fillRect(0, 0, w, h)
  for (const [y, size, color] of [
    [0, 80, accent], [80, 5, ink], [92, 3, trim], [428, 7, accent],
    [442, 20, trim], [462, 19, accent], [481, 31, ink],
  ]) {
    ctx.fillStyle = color
    ctx.fillRect(0, y, w, size)
  }
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 5, h)
  ctx.fillRect(w - 5, 0, 5, h)
  ctx.save()
  ctx.translate(512, 223)
  ctx.scale(1.11, 1)
  emblem(ctx, 0, 0, 114)
  ctx.restore()
  emblem(ctx, 109, 188, 42)
  ctx.fillStyle = rival ? cream : ink
  ctx.textAlign = 'center'
  ctx.font = 'italic 1000 63px "Barlow Condensed", sans-serif'
  ctx.fillText('SUNDIVE', 512, 404, 263)
}

// Seamless multi-scale grain. Different channels encode stone strata,
// aggregate and fine grit, all mipmapped to keep the road stable at speed.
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
    data[k++] = 255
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
