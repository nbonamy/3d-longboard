import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { paint, seed } from './art.js'
import { START, END, road, smooth } from './road.js'

// A small, deterministic cutout atlas. Dense silhouettes give the moving
// shadow pass all the way down to individual blades of grass and pine tufts.
export function brushAtlas() {
  const rand = seed(317)
  const tau = Math.PI * 2
  return paint(2048, 1024, ctx => {
    const pick = group => group[Math.floor(group.length * rand())]
    function leaf(x, y, w, h, color, angle = 0) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x, y, w, h, angle, 0, tau)
      ctx.fill()
    }
    function limb(x, y, x1, y1, width, color) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    }
    function cell(index, fn) {
      ctx.save()
      ctx.translate(index % 4 * 512, Math.floor(index / 4) * 512)
      ctx.beginPath()
      ctx.rect(5, 5, 502, 502)
      ctx.clip()
      ctx.translate(256, 504)
      ctx.scale(index === 0 || index === 2 ? .72 : .85, index === 0 || index === 2 ? .77 : .925)
      ctx.translate(-256, -504)
      fn()
      ctx.restore()
    }
    const leaves = ['#142321', '#263726', '#32432b', '#4b552c', '#646536', '#848045', '#b69b4c']
    function crown(x, y, rx, ry, light, density = 1) {
      for (let k = 0; k < 60 * density; k++) {
        const a = rand() * tau, d = Math.sqrt(rand()), r = .14 + .16 * rand()
        const u = Math.cos(a) * d, v = Math.sin(a) * d
        const cx = x + rx * u, cy = y + ry * v
        const index = Math.max(0, Math.min(5, Math.floor(1.7 + light - v * 1.65 + 2.4 * (rand() - .5))))
        const width = r * rx, height = r * ry
        leaf(cx, cy, width, height, leaves[index])
        for (let j = 0; j < 19; j++) {
          const t = rand() * tau, d = Math.sqrt(rand())
          leaf(cx + width * Math.cos(t) * d * 1.8, cy + height * Math.sin(t) * d * 1.7,
            width * (.16 + .34 * rand()), height * (.14 + .33 * rand()),
            leaves[index + +(rand() < .32)], rand() - .5)
        }
      }
    }
    function pine(tilt) {
      // Wind-pruned trunks and an asymmetrical crown.
      const trunk = [[248, 510], [252, 432], [246 + tilt * 8, 353], [261 + tilt * 11, 268],
        [262 + tilt * 23, 223], [281 + tilt * 28, 152], [279 + tilt * 37, 81]]
      const wood = '#372f29'
      const tops = []
      for (let i = 1; i < trunk.length; i++) {
        const [x, y] = trunk[i - 1], [xx, yy] = trunk[i]
        limb(x, y, xx, yy, 31 - i * 4.5, wood)
        limb(x - 11 + i * 1.65, y, xx - 10 + i * 1.65, yy, 3.1, '#8b6340')
        if (i === 1) continue
        for (const sign of [-1, 1]) {
          const length = (.75 + rand() * .25) * (i === 6 ? 75 : 136)
          const bx = xx + sign * .34 * length, by = yy - 14 - 28 * rand()
          const cx = xx + sign * length, cy = by - 25 * rand()
          limb(xx, yy, bx, by, 15 - i, wood)
          limb(bx, by, cx, cy, 9 - i, wood)
          for (let j = 0; j < 4; j++) {
            const x1 = cx - sign * (rand() * 110), y1 = Math.max(40, cy - rand() * 54)
            limb((cx + bx) / 2, (cy + by) / 2, x1, y1, 4, wood)
            tops.push([x1, y1, 34 + rand() * 26, 13 + rand() * 20, rand()])
          }
        }
      }
      for (const top of tops) crown(...top, .61)
    }
    cell(0, () => pine(-1))
    cell(1, () => {
      limb(256, 500, 247, 66, 30, '#392c22')
      for (let i = 0; i < 50; i++) {
        const y = 425 - 7.79 * i
        const radius = 119 * Math.sin(.42 + y / 174) * (.8 + .35 * rand())
        crown(255 + (rand() - .5) * radius, y, radius, 31, -.54, .58)
      }
    })
    cell(2, () => {
      for (let i = 0; i < 38; i++) {
        const a = i * 2.393, r = Math.sqrt(i / 38)
        crown(255 + Math.cos(a) * r * 193, 224 + Math.sin(a) * r * 161, 67 + rand() * 35, 83, .67)
      }
    })
    cell(3, () => {
      for (let j = 0; j < 18; j++) {
        const x = 70 + rand() * 360, y = 156 + rand() * 201
        limb(257 + rand() * 56, 507, x, y, 4 + rand() * 9, '#654525')
        crown(x, y, 66, 109, rand() + .6)
      }
      crown(269, 387, 153, 71, -.63)
    })
    for (let index = 4; index <= 5; index++) cell(index, () => {
      const straw = index === 4 ? ['#9c652b', '#cf9137', '#d2a954', '#fee3a0', '#e7bf6a']
        : ['#626328', '#848438', '#777133', '#939657', '#555126']
      for (let i = 0; i < 620; i++) {
        const x = 90 + rand() * 318, y = 505
        const xx = x + (x - 239) * .34 + rand() * 94 - 36
        const yy = y - (45 + rand() * 340) * (1 - Math.abs(x - 243) / 363)
        const col = pick(straw)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + 4, y - 164 * rand(), xx, yy)
        ctx.quadraticCurveTo(x - 8, y - 38, x - 5, y)
        ctx.fillStyle = col
        ctx.fill()
        if (rand() < .11) leaf(xx, yy, 3.2, 28, pick(straw), (xx - x) * .005)
      }
    })
    cell(6, () => {
      for (let i = 0; i < 102; i++) {
        const a = (rand() - .5) * 2.68
        const x = 252 + Math.sin(a) * (118 + rand() * 142), y = 454 - Math.cos(a) * (151 + rand() * 276)
        ctx.fillStyle = pick(['#66692d','#4b602b','#727535','#a2954d','#314d32'])
        ctx.beginPath()
        ctx.moveTo(238 + rand() * 20, 498)
        ctx.quadraticCurveTo(263, 357, x, y)
        ctx.quadraticCurveTo(306, 405, 271, 494)
        ctx.fill()
      }
    })
    cell(7, () => {
      for (let i = 0; i < 190; i++) {
        const x = 199 + rand() * 118, xx = 46 + rand() * 420, yy = 53 + rand() * 336
        limb(x, 512, xx, yy, 2.4, '#69733b')
        for (let q = 0; q < 5; q++) leaf(xx + 16 * rand(), yy + 14 * rand(), 5, 7,
          pick(['#ffa922', '#ed7812', '#f7d566', '#fed878']), rand() * 3)
      }
    })
  })
}

// Build intersecting cards in one batch, with per-clump variation in width,
// tilt, colour (in the atlas) and the position of the roots.
export function plantCoast(b, crest, stations) {
  const pos = [], uv = [], idx = []
  let rand = b.random
  function plant(p, kind, height, width, count = 2) {
    const u = kind % 4 / 4, v = 1 - (Math.floor(kind / 4) + 1) / 2
    const base = rand() * Math.PI
    for (let i = 0; i < count; i++) {
      const a = base + Math.PI * i / count
      const x = Math.cos(a) * width * .5, z = Math.sin(a) * width * .5
      const n = pos.length / 3, h = p.y + height * (1 - rand() * .059)
      pos.push(p.x-x,p.y,p.z-z, p.x+x,p.y,p.z+z, p.x-x,h,p.z-z, p.x+x,h,p.z+z)
      uv.push(u+.002,v+.004, u+.248,v+.004, u+.002,v+.496, u+.248,v+.496)
      idx.push(n,n+1,n+2,n+2,n+1,n+3)
    }
  }

  function tree(p, h) {
    const bark = [.089, .054, .03, 8]
    const axis = rand() * 6.28, radius = .019 * h
    const fork = p.clone().add(new Vector3(h * .041, h * .41, 0))
    b.rod(p.toArray(), fork.toArray(), radius * 1.21, bark, radius, 6)
    for (let i = 0; i < 4; i++) {
      const a = axis + i * 2.4
      const d = h * (.16 + .089 * rand()) * (1 - .24 * i)
      const tip = fork.clone().add(new Vector3(d * Math.cos(a), (.16 + .074 * i) * h, d * Math.sin(a)))
      b.rod(fork.toArray(), tip.toArray(), radius * .62, bark, radius * .21, 5)
      tip.y -= h * .132
      plant(tip, 2, h * (.39 + .23 * rand()), h * (.56 + .4 * rand()))
    }
  }

  for (let s = START; s < END; s += .55 + rand() * .34) {
    const r = road(s)
    for (const sign of [-1, 1]) {
      const bright = Math.cos(.036 * s) + Math.sin(s * .064) > -.58
      const x = 5.34 + rand() * 1.85
      const size = .19 + .56 * rand() ** 2
      plant(r.at(x * sign, -.11 + .089 * (x - 5.3)), bright ? 4 : 5, size, .65 + size * 2.1, 2)
      if (rand() < .29)
        plant(r.at((7 + rand()) * sign, -.17), rand() < .42 ? 6 : 3, .46 + .99 * rand(), .92 + 1.65 * rand())
      if (rand() < .135)
        plant(r.at((5.72 + rand() * 1.68) * sign, -.045), 7, .31 + .42 * rand(), .67 + .45 * rand())
    }
  }
  for (let s = START; s < END; s += 4.6 + rand() * 8) {
    const r = road(s)
    const grove = smooth(.42 + Math.sin(.021 * s - 2) * .53 + Math.cos(.053 * s) * .4)
    if (rand() < grove * .85 && (s < 560 || s > 760) && (s < 1020 || s > 1125)) {
      const h = 4.5 + rand() * 6.4
      tree(r.at(-8.3 - rand() * 1.6, -1.88), h)
    }
    if (rand() > .36) {
      const h = 4.4 + rand() * 8.7, kind = rand() < .47 ? 1 : 0
      const p = r.at(6.76 + .47 * rand(), -.33)
      if (kind) plant(p, kind, h, .34 * h)
      else tree(p, h)
    }
    for (let i = 0; i < 3; i++) {
      const p = road(s + 4 * i).at(16, crest(s + 4 * i) * .91 - 1)
      const h = 4 + rand() * 11
      if (rand() < grove + .14) plant(p, 0, h, h * .9)
    }
  }
  // Follow the actual hillside cross sections so the high groves stay
  // rooted as the cliff drops away behind each bend.
  rand = seed(556)
  for (const row of stations) {
    const density = .61 + .43 * Math.cos(.04 * row[16].z)
    for (let j = 14; j <= 17; j++) {
      if (rand() > density * .53) continue
      const p = row[j].clone().lerp(row[j + 1], rand())
      p.y -= 1.2
      const h = 4.7 + rand() * 12.6
      if (rand() > .78) plant(p, 1, h, h * .37)
      else plant(p, 0, h, h * .95)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  b.emit(geo, [1, 1, 1, 19])
}
