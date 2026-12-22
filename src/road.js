import { Vector3 } from 'three'

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = t => (t = clamp(t), t * t * (3 - 2 * t))

// s is plan distance in metres. Looking downhill, +x is right, -z is forward.
// Leave roadway above the start for the camera and below the line for runout.
export const LENGTH = 1640, START = -50, END = LENGTH + 90
export const WIDTH = 4.35, LIMIT = 5.18, EDGE = 7
const ramp = .23

// Entry, length, heading change in degrees. Ease the wheel into each arc,
// hold the radius through the apex, then unwind it into the next straight.
export const bends = [
  [42, 105, 34], [174, 136, -53], [346, 138, 59], [515, 118, -74],
  [678, 84, 106], [802, 126, -72], [957, 103, -43], [1100, 94, 86],
  [1226, 74, 22], [1344, 86, -107], [1464, 126, 61],
].map(([start, length, angle]) => {
  const peak = angle * Math.PI / (180 * length * (1 - ramp))
  const speed = Math.min(37, Math.sqrt(9.25 / Math.abs(peak)))
  return { start, length, end: start + length, sign: Math.sign(angle), peak, speed }
})

function curvature(s) {
  if (s > LENGTH) return .019 * smooth((s - LENGTH) / 22)
  const bend = bends.find(b => b.start <= s && s <= b.end)
  if (!bend) return 0
  return bend.peak * smooth(Math.min(s - bend.start, bend.end - s) / (ramp * bend.length))
}

function grade(s) {
  const exit = (a, b) => smooth((s - a) / 52) * smooth((b - s) / 55)
  return .173 + .039 * Math.cos(s * .018) + .027 * Math.sin(s * .038)
    + .068 * (exit(695, 934) + exit(1125, 1310) + exit(1375, 1620))
    + .016 * Math.sin(s * .008) - .052 * smooth((s - 1480) / 170)
}

const points = []
let x = 0, y = 0, z = 0, heading = -16 * Math.PI / 180
for (let s = START; s <= END; s++) {
  const curve = curvature(s)
  const bank = .09 * Math.tanh(curve * 36)
  points.push({ x, y, z, heading, curve, grade: grade(s), bank })
  const delta = curvature(s + .5)
  x += Math.sin(heading + .5 * delta)
  z -= Math.cos(heading + .5 * delta)
  y -= grade(s + .5)
  heading += delta
}

export const DROP = points[-START].y - points[LENGTH - START].y
export const SEA = points[LENGTH - START].y - 26

export function road(s) {
  const u = clamp(s, START, END) - START
  const i = Math.min(points.length - 2, Math.floor(u))
  const a = points[i], b = points[i + 1], t = u - i
  const yaw = mix(a.heading, b.heading, t)
  const slope = mix(a.grade, b.grade, t)
  const bank = mix(a.bank, b.bank, t)
  const dx = Math.sin(yaw), dz = -Math.cos(yaw)
  const right = new Vector3(-dz, -Math.tan(bank), dx)
  const forward = new Vector3(dx, -slope, dz).normalize()
  const up = new Vector3().crossVectors(right, forward).normalize()
  const x = mix(a.x, b.x, t), y = mix(a.y, b.y, t), z = mix(a.z, b.z, t)
  return {
    x, y, z, heading: yaw, grade: slope, curve: mix(a.curve, b.curve, t), bank,
    forward, right, up,
    at(offset = 0, lift = 0) {
      return new Vector3(x, y + lift, z).addScaledVector(right, offset)
    },
  }
}

// Recover the longitudinal coordinate from a nearby XZ point, then interpolate
// on the same pair of triangles as the road mesh. In a rising bank the plane
// under the rider's palm can differ appreciably from the one under the trucks.
export function surface(p, near) {
  let s = near, lateral, r
  for (let i = 0; i < 3; i++) {
    r = road(s)
    const dx = p.x - r.x, dz = p.z - r.z
    lateral = dx * r.right.x + dz * r.right.z
    const along = dx * r.right.z - dz * r.right.x
    s += along / (1 - r.curve * lateral)
  }
  const i = clamp(Math.floor(s), START, END - 1), j = clamp(Math.floor(lateral), -EDGE, EDGE - 1)
  const a = road(i), b = road(i + 1)
  const q = a.at(j), u = a.at(j + 1), v = b.at(j), w = b.at(j + 1)
  const other = (u.x - v.x) * (p.z - v.z) - (u.z - v.z) * (p.x - v.x) < 0
  const o = other ? w : q
  const n = new Vector3().crossVectors(u.sub(o), v.sub(o)).normalize()
  if (n.y < 0) n.negate()
  return { y: o.y - ((p.x - o.x) * n.x + (p.z - o.z) * n.z) / n.y, up: n }
}
