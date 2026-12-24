import { Euler, IcosahedronGeometry, Matrix4, Vector3 } from 'three'
import { road, START, END, LENGTH, SEA, bends } from './road.js'
import { cream, orange, ink, emblem, paint } from './art.js'

const pi = Math.PI
const steel = [.414, .398, .334, 14], iron = [.056, .064, .071, 8]
const chalk = [.895, .827, .691, 8], red = [.862, .068, .024, 8]
const wood = [.152, .084, .046, 8], stripe = [.977, .517, .018, 8]
const ochre = [.305, .202, .123, 17], shale = [.202, .156, .131, 17]

export function crag(b, p, w, h, d, mat, detail = 0) {
  const geo = new IcosahedronGeometry(1, detail)
  const points = geo.attributes.position
  const phase = b.random() * 20
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
    const f = Math.sin(x * 13 + y * 42 + z * 4 + phase)
    const m = 1 + .21 * f
    points.setXYZ(i,
      w * (x * m + y * .21),
      h * (Math.sign(y) * Math.pow(Math.abs(y), .72) + f * .139 + z * .126),
      d * z * m)
  }
  geo.computeVertexNormals()
  const normal = new Vector3(), outward = new Vector3()
  const normals = geo.attributes.normal
  for (let i = 0; i < points.count; i++) {
    outward.set(points.getX(i) / (w*w), points.getY(i) / (h*h), points.getZ(i) / (d*d)).normalize()
    normal.fromBufferAttribute(normals, i).lerp(outward, .31).normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
  b.emit(geo.translate(p.x, p.y, p.z), mat)
}

function sailboat(b, x, z, yaw, size, color) {
  b.group(x, SEA, z, yaw, () => {
    b.oval(0, .28, 0, 1.94 * size, .77, 6.66 * size, iron)
    b.oval(0, .72, 0, 1.92 * size, .43, 6.58 * size, chalk)
    b.box(0, 1.31, .75, 2.64 * size, .86, 3.73 * size, iron)
    b.box(0, 1.79, .75, 2.76 * size, .11, 3.81 * size, chalk)
    b.cyl(0, 8.53 * size, 0, .103 * size, 16.24 * size, iron, .068, null, 6)
    for (const i of [-1, 1]) {
      const height = i > 0 ? 16.21 : 13.42
      b.patch(8, 6, (u, v) => [
        1.22 * Math.sin(Math.PI * u) * (1 - v) * size,
        (2.22 + (height - 2.22) * v + .57 * u * (1 - v)) * size,
        i * (.27 + (i > 0 ? 6.16 : 7.68) * u * (1 - v)) * size,
      ], i > 0 ? [1.71, 1.52, 1.15, 8] : color)
    }
  })
}

export const islets = [
  [-328, -711, 53, 56], [-423, -754, 24, 35], [-614, -992, 26, 54],
  [-544, -1130, 17, 15], [-372, -1303, 21, 33], [-403, -1334, 7, 17],
  [-418, -1322, 11, 9], [-525, -1514, 31, 48], [-548, -1566, 18, 19],
]

// Small groups soaring in the updraught off the seaward cliffs. Keep them
// in world space so they pass out of view naturally as the rider drops.
const gulls = [
  // Orbit centre, radius, initial bearing
  [-88, -3, -120, 23, 3.8], [-89, -5, -127, 21, 3.4],
  [-174, -103, -644, 26, 2.4], [-178, -100, -649, 24, 2.7],
  [-211, -199, -958, 26, 0],
  [-222, -269, -1314, 24, 2], [-220, -267, -1318, 24, 1.52],
]

const glide = new Matrix4(), tilt = new Euler()
export function soar(scene, time) {
  for (const bird of gulls) {
    const [x, y, z, radius, phase] = bird
    const speed = 9, angle = phase + time * speed / radius
    const bank = Math.atan(speed ** 2 / (9.81 * radius))
    tilt.set(.08 * Math.cos(angle * 2), pi - angle, -bank, 'YXZ')
    glide.makeRotationFromEuler(tilt).setPosition(x + radius * Math.cos(angle),
      y + Math.sin(angle * 2), z + radius * Math.sin(angle))
    scene.model.updateTransform(bird, glide)
  }
}

export function headlands(b, crest) {
  for (const bird of gulls) b.movable(bird, () => {
    b.oval(0, 0, -.05, .065, .069, .276, chalk, null, 8)
    for (const side of [-1, 1]) {
      b.patch(8, 2, (u, v) => [
        side * .75 * u, .144 * Math.sin(pi * u) - .07 * u - .044 * v,
        .18 * u * u - .12 + v * (.25 - .15 * u),
      ], chalk)
      b.patch(1, 1, (u, v) => [side * (.75 + .16 * u), -.07 - .09 * u - .044 * v,
        .06 + .17 * u + .10 * v * (1 - u)], iron)
    }
  })
  for (let s = START; s < END; s += 2.4 + b.random() * 5.8) {
    const r = road(s), h = crest(s)
    const size = .64 + 2.59 * b.random()
    const stone = b.random() < .72 ? ochre : shale
    crag(b, r.at(7.43 + size, .06), size, .4 + size * .72, size * 1.16, stone, size > 1.3 ? 1 : 0)
    if (h > 5 && b.random() > .31)
      crag(b, r.at(11.57 + 2 * b.random(), h * .368), 3.65, h * (.34 + b.random() * .28), 4, stone, 2)
    if (b.random() > .38)
      crag(b, r.at(-8.99, -.79), 1.82, 1.03 + b.random() * .69, 2.5, shale)
    for (let i = 0; i < 2; i++) {
      const t = .097 + .36 * b.random()
      crag(b, road(s + i).at((b.random() > .67 ? -1 : 1) * (5.8 + 1.25 * b.random())), t, t, t, stone)
    }
  }

  sailboat(b, -342, -1373, -.37, 1.21, red)
  sailboat(b, -424, -1500, .29, .96, chalk)
  sailboat(b, -245, -1504, -.28, .81, red)
  for (const [x, z, size, height] of islets) {
    for (let k = 0; k < 8; k++) {
      const t = size * (1 - k * .093)
      const p = new Vector3(x + Math.sin(k) * size, SEA - .9, z + Math.cos(k) * size * 1.24)
      crag(b, p, t * 1.12, height * (1 - k * .12) ** 2, t, shale, 2)
    }
  }
}

function cottage(b, x, y, z, yaw) {
  b.group(x, y, z, yaw, () => {
    b.box(0, 1, 0, 8.6, 6, 5.7, chalk)
    for (const i of [-1, 1]) {
      b.box(0, 4.52, i * 1.48, 9.1, .32, 3.55, [.54, .112, .039, 8], 0, [i * .36, 0, 0])
      b.box(.5, 1.7, 2.88 * i, 1.12, 3.46, .06, iron)
      for (const dx of [-3, 2.5]) {
        b.box(dx, 2.6, 2.89 * i, 1.37, 1.4, .11, iron)
        b.box(dx, 1.86, 2.94 * i, 1.62, .12, .26, chalk)
        for (const side of [-1, 1])
          b.box(dx + side * .89, 2.6, 2.9 * i, .39, 1.4, .12, [.062, .188, .131, 8])
      }
      b.box(4.31 * i, 2.51, 0, .1, 1.25, 1.07, iron)
      b.patch(1, 1, (u, v) => [4.23 * i, 4 + v * 1.12, (u - .5) * 5.7 * (1 - v)], chalk)
    }
    b.box(-2.87, 4.6, 1.11, .83, 2.53, .84, chalk)
  })
}

export function homes(b) {
  for (const [s, x, lift, angle] of [
    [228, 15, 3.6, -.22], [243, 21, 6, .14], [263, 16, 3.25, .06], [273, 28, 8.2, -.09],
    [783, 18, 4.3, .15], [794, 16, 3.15, -.17],
    [1283, 18.5, 6.4, .13], [1304, 17, 4.2, -.16], [1325, 22, 7.3, -.12],
  ]) {
    const r = road(s), p = r.at(x, lift)
    const yaw = angle - r.heading + pi / 2
    b.group(p.x, p.y, p.z, yaw, () => {
      b.box(0, -2.02, 0, 10.4, 3.93, 7.52, ochre)
      b.box(0, -.07, 0, 10.72, .24, 7.82, chalk)
    })
    cottage(b, p.x, p.y, p.z, yaw)
  }

  // Two sagging lines run between the cottages, with the spans shortened
  // on the tighter curves.
  for (const [first, last, pitch] of [[169, 311, 35], [743, 853, 27], [1218, 1358, 35]]) {
    const wire = [.026, .031, .04, 8]
    let previous
    for (let s = first; s <= last; s += pitch) {
      const r = road(s), p = r.at(6.32)
      b.group(p.x, p.y, p.z, -r.heading, () => {
        b.cyl(0, 4.11, 0, .144, 9.18, wood, .102, null, 9)
        b.box(0, 8.22, 0, 2.63, .149, .15, wood)
        for (const i of [-1, 1]) {
          b.cyl(i, 8.42, 0, .066, .285, steel, .075, null, 6)
          b.rod([0, 7.54, 0], [.76 * i, 8.22, 0], .033, iron, .033, 5)
        }
      })
      const pair = [-1, 1].map(i => new Vector3(p.x + r.right.x * i, p.y + 8.55, p.z + r.right.z * i))
      if (previous) for (const [i, tip] of pair.entries()) {
        const mid = previous[i].clone().lerp(tip, .5)
        mid.y -= pitch * .027
        b.tube([previous[i].toArray(), mid.toArray(), tip.toArray()], .022, wire, false, 10)
      }
      previous = pair
    }
  }
}

export function lighthouse(b) {
  const x = -188, z = -1432, y = SEA + 17
  crag(b, new Vector3(x, SEA, z), 29, 21, 33, shale, 1)
  b.group(x, y, z, 0, () => {
    b.cyl(0, -2.3, 0, 11, 6.7, ochre, 9)
    b.cyl(0, 1.38, 0, 6, 1, chalk, 5.6)
    const radius = h => 3.57 - .0575 * (h - 1.6)
    for (const [low, high, color] of [
      [1.6, 5.2, chalk], [5.2, 8.7, red], [8.7, 13.7, chalk], [13.7, 17.2, red], [17.2, 21.6, chalk],
    ]) b.cyl(0, (low + high) / 2, 0, radius(low), high - low, color, radius(high), null, 36)
    b.cyl(0, 21.85, 0, 2.48, 1.1, chalk, 3.28)
    b.cyl(0, 22.56, 0, 3.49, .43, iron)
    b.cyl(0, 24.44, 0, 2.21, 3.34, [.95, .615, .158, 5])
    b.cyl(0, 27.1, 0, 2.95, 2, red, .21)
    b.cyl(0, 28.5, 0, .107, 1.44, iron)
    for (let i = 0; i < 12; i++) {
      const a = i * pi / 6
      b.cyl(Math.cos(a) * 2.21, 24.38, Math.sin(a) * 2.21, .075, 3.52, iron, .075, null, 6)
      b.cyl(Math.cos(a) * 3.31, 23.3, Math.sin(a) * 3.31, .035, 1.5, iron, .035, null, 6)
    }
    b.ring(0, 23.96, 0, 3.31, .051, iron)
    for (const h of [3.77, 11.2, 19.53]) b.box(0, h, radius(h), .73, 1.93, .12, iron, 0, [-.0575, 0, 0])
  })
  cottage(b, x + 5.7, y, z - 5, -.89)
}

function rails(b, start, end) {
  const points = []
  for (let s = start; s <= end; s += 3) {
    const r = road(s)
    const p = r.at(-5.71, .67)
    b.box(p.x, p.y - .37, p.z, .19, 1, .19, wood, 0, [0, -r.heading, 0])
    points.push({ p, right: r.right })
  }
  const profile = [[.1,-.16], [.155,-.097], [.13,-.057], [.088,0], [.13,.057], [.155,.097], [.1,.16]]
  b.patch(points.length - 1, profile.length - 1, (u, v) => {
    const { p, right } = points[Math.round(u * (points.length - 1))]
    const [x, y] = profile[Math.round(v * (profile.length - 1))]
    return p.clone().addScaledVector(right, x).add(new Vector3(0, y, 0)).toArray()
  }, steel)
}

export function signs(b) {
  for (const range of [[79, 159], [369, 490], [683, 778], [1117, 1223], [1522, 1612]]) rails(b, ...range)

  for (let s = 10; s < LENGTH; s += 21) {
    const r = road(s)
    for (const i of [-1, 1]) {
      const p = r.at(5.47 * i)
      b.group(p.x, p.y, p.z, -r.heading, () => {
        b.box(0, .337, 0, .113, .764, .102, chalk)
        b.box(0, .711, 0, .119, .181, .11, iron)
        b.box(0, .733, .057, .082, .066, .01, i < 0 ? red : stripe)
      })
    }
  }
  for (const bend of bends) {
    const { start, length, sign, speed } = bend
    if (speed > 27) continue
    for (let d = 13; d < length - 5; d += speed < 20 ? 13 : 24) {
      const r = road(start + d), p = r.at(-5.92 * sign)
      b.group(p.x, p.y, p.z, -r.heading + sign * .43, () => {
        b.box(0, .92, 0, .077, 2, .082, steel)
        b.box(0, 1.59, .058, .738, .914, .059, iron)
        b.box(0, 1.59, .09, .688, .868, .016, stripe)
        for (const i of [-1,1])
          b.box(0, 1.59 + i * .155, .112, .535, .175, .021, iron, 0, [0,0,-i * sign * .77])
      })
    }
    if (speed < 20) {
      const r = road(start - 55), p = r.at(6.2)
      b.group(p.x, p.y, p.z, -r.heading - .131, () => {
        b.box(0, 1.07, 0, .095, 2.27, .096, steel)
        b.box(0, 1.89, .042, 1.02, 1.02, .065, iron, 0, [0, 0, pi / 4])
        b.box(0, 1.89, .085, .96, .96, .023, stripe, 0, [0, 0, pi / 4])
        b.box(-.18 * sign, 1.762, .104, .131, .483, .03, iron)
        b.patch(20, 1, (u, v) => {
          const a = u * pi, r = .116 + v * .132
          return [sign * r * Math.cos(a), 1.988 + Math.sin(a) * r, .124]
        }, iron)
        b.box(.18 * sign, 1.892, .107, .135, .245, .022, iron)
        b.patch(1, 1, (u, v) => [.18 * sign + (u - .5) * .39 * v, 1.56 + v * .263, .119], iron)
      })
    }
  }
}

export function banner() {
  return paint(1536, 256, (ctx, w, h) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, w, h)
    for (const x of [0, w - 136]) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? orange : cream
        ctx.fillRect(x + i * 34, j * 32, 34, 32)
      }
    }
    for (const x of [323, w - 323]) emblem(ctx, x, 128, 79)
    ctx.fillStyle = cream
    ctx.font = 'italic 900 222px "Barlow Condensed"'
    ctx.textAlign = 'center'
    ctx.fillText('FINISH', w / 2, 201)
  })
}

export function finish(b) {
  const r = road(LENGTH)
  b.group(r.x, r.y, r.z, -r.heading, () => {
    for (const i of [-1, 1]) {
      b.cyl(i * 5.78, 3.2, 0, .153, 6.75, iron)
      b.cyl(i * 5.78, 1.35, 0, .269, 2.85, red)
    }
    for (const side of [-1, 1]) b.patch(20, 1, (u, v) => [
      side * (u - .5) * 11.56, 4.68 + v * 1.93 - .295 * Math.sin(u * pi), .018 * side],
      [1.32, 1.32, 1.32, 20])
  })
}
