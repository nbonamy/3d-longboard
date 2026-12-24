import { Vector3 } from 'three'
import { seed } from './art.js'
import { mix, smooth, SEA } from './road.js'

// Sample one continuous field across the roadside cuts, the foothills and
// the far side of the bay. Long ridges run diagonally down to the sea.
const rand = seed(5732)
const heights = Float32Array.from({ length: 128 * 128 }, () => rand())
const at = (i, j) => heights[(i & 127) + (j & 127) * 128]
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z)
  const a = smooth(x - i), b = smooth(z - j)
  return mix(mix(at(i, j), at(i+1, j), a), mix(at(i, j+1), at(i+1, j+1), a), b)
}

function hillside(x, z) {
  const bay = smooth((-z - 1510) / 766)
  const shore = 90 - bay * (480 + 575 * noise(z / 427, 38) + 86 * noise(z / 109, 3))
  const inland = x - shore
  const u = (x - z * .51) / 230, v = (z + x * .49) / 325
  const fold = u + .55 * noise(u, v)
  const hills = .49 * noise(fold, v) + .25 * noise(fold * 2.4, v * 1.8)
    + .145 * noise(u * 5, v * 4) + .074 * noise(u * 11, v * 7) + .041 * noise(u * 19, v * 15)
  const slope = 18 + .19 * Math.max(0, z + 1485)
  // The lower west-facing ridge catches the last light above the bay.
  const crest = x - 316 - 177 * noise(z / 294, 52) + z * .089
  const ridge = smooth(1 - (crest / 333) ** 2 - ((z + 1174) / 659) ** 2)
  const height = slope + inland * .115 + 173 * (hills - .32) + ridge * (63 + 179 * hills)
    + (42 + inland * .23) * noise(fold * .48, v * .39)
  const beach = smooth((inland + 11) / 198)
  const land = mix(smooth((x - 99) / 15), beach, smooth((-z - 1500) / 120))
  return SEA + mix(-13, height, land)
}

export const RIDGE = 114
const spacing = 15
const along = 208, across = 204, west = 79

// Match the straight edges of the lower-resolution ridge mesh.
export function ridgeAt(z) {
  const start = Math.floor(z / spacing) * spacing
  return mix(hillside(RIDGE, start), hillside(RIDGE, start + spacing), (z - start) / spacing)
}

// Trace the low sun over the height field once. The normal shadow map
// follows the rider and covers only the next few metres of road.
export function highlands(b, strip) {
  const x = j => RIDGE + (j - west) * spacing
  const z = i => 120 - i * spacing
  const rows = []
  for (let i = along; i >= 0; i--) {
    const row = rows[i] = []
    for (let j = i < 105 ? west : 0; j <= across; j++) {
      const y = hillside(x(j), z(i))
      const next = rows[i+1]
      const above = next?.[j-1] && next[j]
        ? mix(next[j].top, next[j-1].top, .885) - spacing * .16 : y
      row[j] = { top: Math.max(y, above), light: smooth((y - above + 18) / 17),
        point: new Vector3(x(j), y, z(i)) }
    }
  }
  function patch(first, last, left, right) {
    const point = (i, j) => rows[first+i][left+j]
    strip(b, last - first, right - left, (i, j) => point(i, j).point, [1, 1, 1, 15],
      (i, j) => [point(i, j).light, 0])
  }
  patch(0, along, west, across)
  patch(105, along, 0, west)

  // Rock spines taper into the water. Bend each crest away from the
  // prevailing swell, with the steep face on the seaward side.
  for (const [cx, cz, width, length, height] of [
    [-316, -1075, 245, 114, 92], [-745, -1730, 272, 124, 69],
  ]) {
    strip(b, 32, 72, (i, j) => {
      const u = j / 36 - 1, v = i / 16 - 1
      const x = cx + width * u, z = cz - length * (v - .39 * u + .22 * Math.sin(6 * u))
      const rough = noise(x / 83, z / 49) + .47 * noise(x / 24, z / 19)
      const ridge = v - .27 * (rough - .64)
      const mass = Math.max(0, 1 - u*u - ridge*ridge - .38 * Math.abs(ridge))
      return new Vector3(x, SEA - 7 + height * mass * (.36 + .23 * u + .92 * rough), z)
    }, [1, 1, 1, 15], () => [1, 0])
  }
}
