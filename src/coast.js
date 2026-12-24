import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { headlands, homes, lighthouse, signs, finish } from './landmarks.js'
import { plantCoast } from './brush.js'
import { highlands, ridgeAt, noise, RIDGE } from './highlands.js'
import { START, END, EDGE, road, SEA, smooth, mix } from './road.js'

// The diagonal in each metre square matches the two contact triangles.
function strip(b, rows, columns, point, mat, uv = (i, j) => [j, i]) {
  const pos = [], coords = [], idx = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
    pos.push(...point(i, j).toArray())
    coords.push(...uv(i, j))
    if (i < rows && j < columns) {
      const k = i * (columns + 1) + j, next = k + columns + 1
      idx.push(k, k + 1, next, next, k + 1, next + 1)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(coords, 2))
  geo.setIndex(idx)
  b.emit(geo, mat)
}

const rock = [.334, .222, .134, 17]
const dirt = [.35, .236, .106, 18]

function cliff(s) {
  return smooth(.37 + .46 * Math.cos(s * .036) + .22 * Math.sin(s * .109) + .18 * Math.sin(s * .014))
}

const crest = s => 2.2 + cliff(s) * (8.5 + 9 * noise(s / 128, 9))

export function coastline(b) {
  strip(b, END - START, 2 * EDGE, (i, j) => road(i + START).at(j - EDGE),
    [1, 1, 1, 16], (i, j) => [j - EDGE, i + START])

  // Raised shoulder seals the edges of the asphalt ribbon.
  const stations = Array.from({ length: Math.ceil((END - START) / 2) + 1 }, (_, i) => {
    const s = START + 2 * i, r = road(s), height = crest(s)
    const l = r.at(-16), h = r.at(16)
    const spur = 12 + 163 * noise(l.z / 120, 11) ** 2 + 23 * noise(l.z / 37, 21)
    const shoulder = h.x + 37
    const rise = noise(h.z / 83, h.x / 47)
    const hill = ridgeAt(h.z)
    const rnd = () => b.random() - .5
    return [
      new Vector3(l.x - 45 - spur * 1.37, SEA - 18, l.z),
      new Vector3(l.x - 28 - spur, mix(l.y, SEA, .81) - 6 + 4 * rnd(), l.z),
      new Vector3(l.x - 14 - spur * .43, mix(l.y, SEA, .31) - 11 + 4 * rnd(), l.z),
      l.clone().add(new Vector3(0, -7 + 4 * rnd(), 0)),
      r.at(-11, -1.65 + rnd()), r.at(-8.1, -.06 + .78 * rnd()),
      r.at(-6.3, .11 + .16 * rnd()), r.at(-5.4, -.033), r.at(5.4, -.033),
      r.at(6.6, .13 + .15 * rnd()), r.at(7.7 + .91 * rnd(), .37 + .44 * rnd()),
      r.at(8.7 + 1.4 * rnd(), .21 * height + .6 * rnd()), r.at(10.1 + 1.8 * rnd(), .55 * height + 1.5 * rnd()),
      r.at(12 + 2 * rnd(), .8 * height + 1.3 * rnd()), r.at(16, height * .98 + 1.5 * rnd()),
      new Vector3(h.x + 14, h.y + height + 12 * rise + 1.4 * rnd(), h.z),
      new Vector3(shoulder, h.y + height + 31 * rise + 1.3 * rnd(), h.z),
      new Vector3(mix(shoulder, RIDGE, .49), mix(h.y + 62 * rise, hill, .48), h.z),
      new Vector3(RIDGE, hill, h.z),
    ]
  })
  for (const [from, to, mat] of [[0, 4, rock], [4, 7, dirt], [8, 10, dirt], [10, 14, rock]])
    strip(b, stations.length - 1, to - from, (i, j) => stations[i][from + j], mat)
  strip(b, stations.length - 1, 4, (i, j) => stations[i][14 + j], [1, 1, 1, 15], () => [1, 0])
  highlands(b, strip)
  plantCoast(b, crest, stations)
  headlands(b, crest)
  homes(b)
  signs(b)
  lighthouse(b)
  finish(b)
}
