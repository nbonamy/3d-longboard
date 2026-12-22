import { road } from './road.js'
import { passes, coupe } from './passes.js'

const ivory = [.94, .855, .688, 8], rubber = [.017, .021, .023, 8]
const glass = [.014, .037, .059, 13], chrome = [.52, .48, .42, 14]
const orange = [1, .104, .012, 8], gold = [1, .56, .023, 8]
const amber = [1, .273, .01, 22], brake = [.84, .017, .005, 12]
const masonry = [.47, .375, .269, 21], trim = [.67, .542, .398, 21]
const sides = [-1, 1]

// Place local fittings on the grade of the road. Positive local Z faces
// the approaching rider. These pull-offs all sit on straight sections.
function onRoad(b, station, offset, build) {
  const r = road(station), base = r.at(offset)
  const pitch = -Math.atan(r.grade)
  const c = Math.cos(pitch), s = Math.sin(pitch)
  const at = (x, y, z) => [x, c*y - s*z, c*z + s*y]
  b.group(base.x, base.y, base.z, -r.heading, () => build({
    box: (x, y, z, w, h, d, mat, roll = 0) =>
      b.box(...at(x,y,z), w, h, d, mat, 0, [pitch, 0, roll]),
    round: (x, y, z, w, h, d, radius, mat) =>
      b.round(...at(x,y,z), w, h, d, radius, mat, [pitch, 0, 0], 1),
    oval: (x, y, z, w, h, d, mat) =>
      b.oval(...at(x,y,z), w, h, d, mat, [pitch, 0, 0], 14),
    arch: (side, half) => b.patch(10, 1, (u, v) => {
      const t = u * Math.PI / 2
      return at(side * half * Math.cos(t), v ? 5.46 : 3.04 + half * Math.sin(t), .49)
    }, masonry),
    wheel: (x, z, radius, depth, mat) =>
      b.cyl(...at(x,.343,z), radius, depth, mat, radius, [pitch, 0, Math.PI/2], 18),
  }))
}

function camper(b, p) {
  const { x, half, paint } = p
  onRoad(b, (p.start + p.end) / 2, x, ({ box, round, oval, wheel }) => {
    const enamel = [...paint.slice(0, 3), 12]
    round(0, .76, 0, half*2, .79, 4.33, .139, enamel)
    round(0, 1.53, 0, 1.875, .965, 4.21, .19, ivory)
    round(0, 2.01, 0, 1.95, .18, 4.28, .09, ivory)
    round(0, 1.09, 0, 1.939, .048, 4.34, .024, chrome)
    box(0, .339, 0, 1.41, .195, 3.9, rubber)
    for (const i of sides) {
      // Split window seals, bumper and registration plate.
      round(0, 1.545, i*2.09, 1.614, .611, .089, .044, rubber)
      round(0, 1.553, i*2.107, 1.545, .535, .063, .031, glass)
      round(0, .424, i*2.153, 1.947, .161, .216, .071, ivory)
      box(0, .42, i*2.261, 1.736, .044, .014, rubber)
      box(0, .676, i*2.183, .589, .22, .052, rubber)
      box(0, .676, i*2.215, .535, .166, .014, gold)
      for (let k = -3; k <= 3; k++) box(.064*k, .676, i*2.225, .03, .097, .006, rubber)

      const rail = half * i
      for (const j of sides) {
        const z = j * 1.389
        wheel(rail*.89, z, .348, .246, rubber)
        wheel(rail*1.016, z, .219, .028, ivory)
        wheel(rail*1.03, z, .139, .04, chrome)
        box(rail*.805, .806, 2.158*j, .203, .386, .053, rubber)
        box(rail*.805, .938, 2.189*j, .163, .086, .019, amber)
        box(rail*.805, .797, 2.189*j, .162, .149, .019, j > 0 ? brake : ivory)
        box(rail*.805, .661, 2.189*j, .162, .068, .019, ivory)
        box(rail*.92, 2.135, .94*j, .063, .259, .089, chrome)
      }
      for (const z of [-1.34, 0, 1.34]) {
        round(rail*.976, 1.543, z, .068, .634, 1.177, .033, rubber)
        round(rail*.994, 1.543, z, .047, .559, 1.101, .023, glass)
        box(rail*1.001, .972, z + .493, .036, .048, .164, chrome)
      }
      box(rail*1.006, .613, 0, .019, .042, 3.95, ivory)
      box(rail*1.065, 1.312, -1.751, .211, .057, .065, rubber)
      round(rail*1.16, 1.406, -1.751, .125, .22, .089, .043, rubber)
      box(0, 2.239, .94*i, 1.887, .066, .112, rubber)
      // Two long surfboards strapped to the roof rack.
      oval(.346*i, 2.328, .182*i, .312, .085, 1.989, i > 0 ? gold : ivory)
      box(.346*i, 2.422, .94, .212, .195, .031, enamel)
      box(.346*i, 2.381, .94, .558, .126, .04, rubber)
    }
    box(0, .959, 2.177, .273, .047, .054, chrome)
    box(0, 1.545, -2.146, .055, .628, .038, ivory)
    for (let i = 0; i < 4; i++) box(.481, .741 + i*.047, 2.166, .225, .023, .027, rubber)
  })
}

function uphillCar(b) {
  const yellow = [.993, .426, .016, 12], lamp = [3.7, 2.71, 1.56, 23]
  b.movable(coupe, () => {
    b.round(0, .559, 0, 1.87, .572, 4.26, .132, yellow, null, 1)
    b.round(0, .795, -.06, 1.843, .214, 4.048, .086, yellow, null, 1)
    b.box(0, .283, 0, 1.56, .184, 3.96, rubber)
    b.round(0, 1.089, -.353, 1.58, .531, 1.89, .146, glass, null, 1)
    b.round(0, 1.36, -.369, 1.599, .137, 1.801, .068, yellow, null, 1)
    b.box(0, 1.092, .74, 1.555, .081, .876, glass, 0, [.639, 0, 0])
    b.box(0, 1.102, -1.412, 1.55, .077, .808, glass, 0, [-.682, 0, 0])
    b.box(0, .613, 2.132, 1.703, .261, .042, rubber)
    b.box(0, .398, 2.131, 1.836, .085, .127, chrome)
    b.box(0, .34, 2.147, 1.851, .066, .115, rubber)
    b.box(0, .451, 2.198, .46, .167, .02, ivory)
    for (let k = -3; k <= 3; k++) b.box(.052*k, .451, 2.21, .026, .085, .01, rubber)
    for (let k = 0; k < 3; k++) b.box(0, .596 + .054*k, 2.155, .775, .012, .012, chrome)
    b.box(0, .648, 2.163, .075, .075, .015, yellow, 0, [0, 0, .785])
    for (const i of sides) {
      b.box(.099*i, .907, 1.47, .137, .012, .94, rubber)
      b.box(.099*i, 1.432, -.37, .137, .012, 1.611, rubber)
      b.box(.786*i, 1.105, .752, .053, .067, .877, yellow, 0, [.639, 0, 0])
      b.box(.784*i, 1.1, -1.412, .053, .073, .843, yellow, 0, [-.682, 0, 0])
      b.box(.79*i, 1.1, -.455, .026, .535, .063, rubber)
      b.box(.936*i, .415, 0, .016, .095, 3.966, rubber)
      b.round(.925*i, .987, .658, .251, .151, .165, .042, yellow, null, 1)
      for (const j of sides) {
        b.cyl(i*(.649 + .123*j), .616, 2.157, .113, .067, chrome, .113, [Math.PI/2, 0, 0], 14)
        b.cyl(i*(.649 + .123*j), .616, 2.197, .088, .021, lamp, .088, [Math.PI/2, 0, 0], 14)
        for (const [x, rad, depth, mat] of [[.833,.341,.233,rubber],[.954,.209,.029,chrome],[.977,.124,.022,rubber]]) {
          b.cyl(i*x, .341, 1.369*j, rad, depth, mat, rad, [0,0,Math.PI/2], 16)
        }
      }
    }
  })
}

export function traffic(scene, station) {
  const r = road(station)
  const right = r.forward.clone().cross(r.up).normalize()
  const transform = scene.uniforms.groundTransforms.value[6]
  transform.makeBasis(right, r.up, r.forward.negate()).setPosition(r.at(coupe.x))
  scene.model.updateTransform(coupe, transform)
}

function marker(b, s, x, direction) {
  const r = road(s), p = r.at(x)
  b.group(p.x, p.y, p.z, -r.heading, () => {
    b.box(0, .764, 0, .393, 1.55, .082, rubber)
    for (let j = 0; j < 5; j++) b.box(0, .19 + .282*j, .05, .43, .14, .023, gold, 0, [0, 0, -.612*direction])
    b.box(0, 1.623, 0, .162, .171, .132, amber)
  })
}

function roadworks(b, p) {
  const { start, side, inset } = p
  const gap = -inset * side
  const r = road(start), center = r.at(side*2.315)
  b.group(center.x, center.y, center.z, -r.heading, () => {
    // A striped gate across the closed lane with an arrow board above it.
    for (const i of [-2, 0, 2]) {
      b.box(i, .524, 0, .118, 1.1, .126, chrome)
      b.box(i, .081, 0, .364, .162, .809, rubber)
    }
    for (const y of [.428, .944]) {
      b.box(0, y, .08, 5.415, .349, .122, ivory)
      for (let i = -5; i <= 5; i++)
        b.box(i*.461, y, .149, .242, .468, .02, orange, 0, [0, 0, -.639*side])
    }
    b.box(0, 1.624, 0, 2.15, 1.08, .121, rubber)
    b.box(0, 1.624, .071, 1.525, .142, .037, gold)
    for (const i of sides) {
      b.box(-side*.561, 1.624+i*.199, .071, .666, .148, .04, gold, 0, [0, 0, side*i*.721])
      b.box(i*1.31, 1.204, .091, .203, .205, .119, amber)
    }
  })
  marker(b, start, gap + .25*side, -side)
  for (let i = 0; i < 6; i++) {
    onRoad(b, start + 1.25 + 2.5*i, gap + side*.32, ({ box, round }) => {
      const color = i % 2 ? ivory : orange
      round(0, .19, 0, .64, .405, 2.47, .068, color)
      round(0, .561, 0, .39, .659, 2.47, .079, color)
      box(0, .736, 0, .399, .103, 2.31, rubber)
    })
  }
  for (let i = 0; i <= 5; i++) {
    const r = road(start + 2 + 2.45*i), pt = r.at(3.962 * side)
    b.group(pt.x, pt.y, pt.z, -r.heading, () => {
      b.box(0, .043, 0, .436, .085, .435, rubber)
      b.cyl(0, .277, 0, .183, .432, orange, .087, null, 9)
      b.cyl(0, .558, 0, .087, .13, ivory, .055, null, 9)
      b.cyl(0, .68, 0, .055, .123, orange, .032, null, 9)
    })
  }
}

function gallery(b, p) {
  const { start, end, half } = p
  // A single-lane stone arcade. The open seaward bays flash past at speed.
  for (let s = start; s <= end; s += 6) {
    onRoad(b, s, 0, ({ box, arch }) => {
      for (const i of sides) {
        arch(i, half)
        box((half+.76)*i, 4.52, 0, 1.52, 2.35, .97, masonry)
        box((half+.76)*i, 1.76, 0, 1.52, 4.36, 1.15, masonry)
        box((half+.72)*i, 2.858, 0, 1.625, .285, 1.41, trim)
        for (let k = 0; k < 8; k++) {
          const a = (k+.5) * Math.PI / 16
          box(i*(half+.44)*Math.cos(a), 2.993+(half+.44)*Math.sin(a), 0,
            .94, .504, 1.183, k % 2 ? masonry : trim, i*a)
        }
        if (s !== end) box(i*(half+.68), .262, -3, 1.36, .768, 6.21, masonry)
      }
    })
  }
  for (let s = start + 1.5; s < end; s += 3) {
    onRoad(b, s, 0, ({ box }) => {
      box(half + 3.61, 2.463, 0, 7.184, 6.416, 3.3, masonry)
      box(1.379, 5.738, 0, 10.02, 1.009, 3.27, masonry)
      box(1.314, 6.154, 0, 10.496, .344, 3.29, trim)
      box(-3.514, 6.674, 0, .462, .765, 3.23, masonry)
    })
  }
  onRoad(b, start, 0, ({ box }) => {
    box(-4.943, .402, 0, 2.55, .952, 1.179, masonry)
    box(-4.953, .947, 0, 2.59, .183, 1.207, trim)
  })
  for (const i of sides) marker(b, start - .72, (half + .268) * i, -i)
}

export function obstacles(b) {
  for (const p of passes) {
    if (p === coupe) uphillCar(b)
    if (p.kind === 'van') camper(b, p)
    if (p.kind === 'works') roadworks(b, p)
    if (p.kind === 'gallery') gallery(b, p)
  }
}
