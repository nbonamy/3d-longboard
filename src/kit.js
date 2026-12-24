import { createModelBuilder } from '@nbonamy/3d'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { SOLE, WHEEL, TRUCK, PUCK, THIGH, SHIN, ARM, SIDES } from './pose.js'
import { smooth } from './road.js'

const pi = Math.PI
const graphite = [.018, .021, .03, 11], rubber = [.011, .012, .018, 8]
const blue = [.031, .066, .096, 11], twill = [.085, .118, .16, 9]
const ivory = [.96, .866, .672, 11], orange = [.86, .113, .034, 11]
const black = [.015, .023, .034, 12], metal = [.28, .31, .31, 14]
const milk = [.91, .826, .64, 12], vermilion = [.98, .075, .012, 12]
const gold = [.95, .38, .042, 12]
const axis = [0, 0, pi / 2]

// Elliptical sections share a seam at the zip. Set the superellipse power
// below one for the more squared-off toe box, shoulder line and hard pads.
function loft(b, rows, color, power = 1, fold = 0, sides = 26) {
  const pos = [], uv = [], idx = []
  const curve = x => Math.sign(x) * Math.abs(x) ** power
  for (const [j, [y, w, d, z = 0]] of rows.entries()) {
    for (let i = 0; i <= sides; i++) {
      const t = i / sides, a = (2 * t - 1) * pi
      const cloth = typeof fold === 'function' ? fold(y) : fold
      const wrinkle = cloth * (.43 * Math.sin(7 * a + y * 32)
        + .36 * Math.cos(4 * a - y * 76) + .32 * Math.sin(2.4 * Math.cos(3 * a) + y * 128))
      const hem = y + cloth * .58 * Math.sin(3 * a + y * 23)
      pos.push(curve(Math.sin(a)) * (w + wrinkle), hem, z + curve(Math.cos(a)) * (d + wrinkle))
      uv.push(t, (y - rows[0][0]) / (rows.at(-1)[0] - rows[0][0]))
      if (j && i) {
        const c = j * (sides + 1) + i, a = c - sides - 2
        idx.push(a, a + 1, c - 1, c - 1, a + 1, c)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  b.emit(geo, color)
}

function deck(b) {
  // Nine-ply maple, flared standing platform and cutaways over the wheels.
  const rail = [
    [0, -.505], [.044, -.5], [.072, -.486], [.086, -.462], [.086, -.427],
    [.075, -.406], [.075, -.337], [.091, -.317], [.126, -.298], [.13, -.245],
    [.125, -.10], [.123, 0], [.125, .125], [.13, .276], [.123, .304],
    [.083, .327], [.073, .346], [.073, .407], [.088, .435], [.085, .474],
    [.068, .496], [.039, .503], [0, .506],
  ]
  const path = [...rail, ...rail.slice(1, -1).reverse().map(([x, z]) => [-x, z])]
  b.prism(path, -.018, .006, [.083, .134, .137, 12])
  b.prism(path, -.012, .007, [.94, .46, .167, 8])
  b.prism(path, -.005, .005, graphite)
  for (const i of SIDES) {
    for (const x of [-.023, .023]) for (const z of [.34, .396])
      b.cyl(x, .0005, z * i, .0057, .0012, metal, .0057, null, 8)
    for (const [z, w, m] of [[.444, .019, vermilion], [.461, .006, milk]]) {
      b.box(0, .0003, z * i, .16, .0007, w, m)
    }
    b.box(.116 * i, .0003, -.012, .004, .0007, .53, blue)
  }
}

function hanger(b) {
  b.box(0, .043, 0, .073, .018, .069, black)
  b.rod([0, .043, .022], [0, 0, -.013], .012, metal, .015)
  b.cyl(0, .023, -.016, .016, .023, vermilion)
  b.cyl(0, 0, 0, .014, .231, metal, .014, axis, 12)
  for (const i of SIDES) {
    b.rod([0, .044, -.017], [.074 * i, 0, 0], .015, metal, .01)
    const x = TRUCK * i
    b.cyl(x, 0, 0, WHEEL, .046, vermilion, WHEEL, axis, 36)
    for (const j of SIDES)
      b.cyl(x + j * .025, 0, 0, WHEEL, .004, vermilion, WHEEL - .003,
        [0, 0, -j * pi / 2], 36)
    b.cyl(x, 0, 0, .026, .055, orange, .026, axis)
    b.cyl(x, 0, 0, .018, .057, graphite, .018, axis)
    b.cyl(x, 0, 0, .011, .059, metal, .011, axis, 8)
    b.cyl(x, 0, 0, .0065, .065, rubber, .0065, axis, 6)
  }
}

function shoe(b) {
  const sole = -SOLE
  loft(b, [[sole, 0, 0], [sole, .05, .137, -.06], [sole + .005, .054, .145, -.06],
    [sole + .013, .054, .146, -.06]], [.116, .052, .023, 8], .66)
  loft(b, [[sole + .013, .054, .146, -.06], [sole + .031, .055, .146, -.06],
    [sole + .035, .053, .144, -.06]], ivory, .66)
  loft(b, [[sole + .035, .052, .144, -.06], [-.043, .053, .144, -.061],
    [-.028, .053, .139, -.059], [-.02, .05, .115, -.032],
    [.014, .049, .091, -.007], [.04, .052, .078], [.049, .047, .07], [.042, 0, 0]], graphite, .7)
  for (const i of SIDES) {
    b.rod([.052 * i, -.028, -.117], [.052 * i, .015, -.015], .006, ivory, .009, 6)
    b.rod([.052 * i, .015, -.015], [.051 * i, .008, .041], .009, ivory, .008, 6)
  }
  for (let k = 0; k < 5; k++) {
    const z = -.132 + k * .017, y = -.016 + k * .011
    b.rod([-.026, y, z], [.027, y + .004, z + .009], .0034, ivory, .0034, 6)
    b.rod([.026, y, z], [-.027, y + .004, z + .009], .003, ivory, .003, 6)
  }
  // Follow the heel's curve so the patch stays visible from the chase view.
  b.patch(8, 1, (u, v) => {
    const x = (u - .5) * .046
    return [x, -.014 + v * .021, .0858 - 5.2 * x * x]
  }, vermilion)
}

function glove(b, i) {
  b.oval(0, .002, -.04, .051, .028, .068, graphite)
  b.oval(0, .002, .003, .041, .038, .044, rubber)
  b.oval(0, .024, -.063, .045, .013, .031, black)
  b.rod([-.03 * i, .002, -.038], [-.07 * i, 0, -.093], .021, graphite, .013)
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * .022 * i, len = [.095, .102, .093, .074][f]
    b.rod([x, .003, -.069], [x * 1.47, 0, -.069 - len], .014, graphite, .011, 8)
    b.oval(x * 1.47, 0, -.069 - len, .0115, .0115, .014, rubber, null, 8)
    b.oval(x * 1.24, .013, -.104, .01, .005, .02, black, null, 8)
  }
  b.cyl(0, -.026, PUCK[2], .044, .014, rubber)
  b.cyl(0, PUCK[1] + .008, PUCK[2], .04, .016, gold)
}

function seat(b) {
  loft(b, [[-.091, .065, .069, .017], [-.068, .135, .105, .02],
    [-.031, .173, .14, .02], [.016, .178, .138, .022], [.094, .165, .114],
    [.138, .153, .109], [.145, .105, .087]], twill, .86, .006)
  for (const i of SIDES) {
    b.box(i * .072, .038, .149, .097, .012, .009, blue, 0, [0, i * .235, -i * .06])
  }
}

function jacket(b) {
  loft(b, [[-.073, .157, .139], [-.07, .19, .155], [-.06, .194, .157],
    [-.042, .193, .151], [-.023, .194, .147], [-.007, .203, .156],
    [.005, .204, .155], [.019, .193, .146], [.033, .197, .15],
    [.047, .205, .158], [.064, .199, .149], [.078, .196, .142],
    [.091, .197, .141], [.105, .193, .139], [.127, .188, .145],
    [.147, .182, .134], [.167, .19, .137], [.2, .194, .136], [.222, .198, .135],
    [.25, .199, .133], [.282, .204, .134], [.314, .21, .134],
    [.35, .218, .128], [.387, .224, .114], [.412, .211, .107],
    [.438, .167, .089, -.004], [.454, .113, .082, -.013], [.459, .076, .071, -.019]],
    [1, 1, 1, 10], .88, y => .006 + .012 * (1 - smooth((y - .07) / .25)), 48)
  loft(b, [[.428, .105, .089, -.025], [.441, .104, .092, -.025],
    [.478, .092, .087, -.025], [.485, .079, .079, -.027]], blue)
  b.oval(0, .473, -.033, .08, .104, .082, graphite)
}

function helmet(b) {
  // Deep full-face shell, rubber lower lip, smoke visor and racing stripes.
  loft(b, [[-.011, .048, .075, -.023], [-.009, .082, .128, -.025],
    [.006, .106, .156, -.024], [.02, .113, .16, -.02]], rubber, .85)
  loft(b, [[.015, .11, .16, -.02], [.044, .124, .161, -.019],
    [.081, .134, .164, -.014], [.131, .137, .159], [.17, .13, .154, .006],
    [.199, .119, .138, .009], [.226, .094, .117, .011], [.249, .062, .08, .01],
    [.26, .029, .042, .01], [.262, 0, 0]], vermilion, .94, 0, 40)
  b.oval(0, .111, -.072, .141, .079, .123, black, null, 36)
  b.oval(0, .114, -.079, .1415, .068, .121, [.014, .039, .055, 13], null, 36)
  const band = [[.02, .044, .143], [.081, .042, .153], [.131, .04, .162],
    [.17, .04, .163], [.199, .039, .15], [.226, .038, .132], [.249, .035, .095],
    [.262, .026, .049], [.265, .025, .009], [.259, .024, -.03],
    [.248, .022, -.071], [.225, .023, -.108], [.199, .025, -.132], [.18, .027, -.146]]
  for (const i of SIDES) {
    b.patch(4, band.length - 1, (u, v) => {
      const [y, w, z] = band[Math.round(v * (band.length - 1))]
      const x = w * (.12 + u * .88)
      return [i * x, y - x * x * 2.8 * (y > .225), z - x * x * 3.2 * Math.sign(z)]
    }, milk)
    b.cyl(i * .136, .104, -.033, .027, .015, black, .027, axis)
    b.cyl(i * .146, .104, -.033, .013, .008, metal, .013, axis)
    b.oval(i * .068, .075, .132, .031, .012, .008, black, [.05, i * .58, i * .22])
    b.oval(i * .077, .201, .109, .025, .006, .015, rubber, [-.66, i * .61, i * .2])
    b.box(i * .031, .046, -.173, .039, .013, .009, black, 0, [0, -i * .25, -i * .22])
  }
}

function pants(b) {
  const end = -THIGH - SHIN
  loft(b, [[end + .008, .041, .047], [end + .056, .044, .053], [end + .123, .05, .06]], blue)
  loft(b, [[end + .044, .045, .054], [end + .054, .045, .054]], ivory)
  loft(b, [[-.801, .06, .063], [-.798, .066, .068], [-.774, .071, .073],
    [-.752, .068, .072], [-.737, .075, .078], [-.713, .071, .077],
    [-.658, .07, .081], [-.592, .075, .084], [-.552, .075, .083],
    [-.533, .07, .077], [-.507, .073, .082], [-.478, .074, .08],
    [-.437, .078, .087], [-.402, .08, .087], [-.363, .079, .086],
    [-.334, .078, .089], [-.279, .081, .098], [-.24, .085, .102],
    [-.155, .096, .115], [-.081, .104, .122], [-.021, .1, .121],
    [.023, .087, .108], [.052, .07, .085], [.064, .021, .024]], twill, .87, .009)
  for (const y of [-.516, -.352]) b.cyl(0, y, 0, .093, .032, graphite, .093, null, 22)
}

// Keep the hard shell on the bisector of the joint. Only the straps
// stretch with the cloth as the knee folds under the rider.
function kneePad(b) {
  b.oval(0, 0, -.048, .096, .126, .065, graphite, null, 22)
  b.oval(0, 0, -.083, .077, .096, .039, black, null, 22)
  b.box(0, -.035, -.12, .029, .007, .005, orange)
}

function sleeve(b) {
  loft(b, [[-.605, .042, .04], [-.598, .046, .044], [-.554, .046, .045],
    [-.524, .056, .054], [-.48, .054, .055], [-.425, .061, .061],
    [-.399, .065, .067], [-.364, .062, .064], [-.335, .062, .06],
    [-.316, .063, .061], [-.273, .062, .062], [-.243, .066, .064],
    [-.19, .069, .067], [-.151, .077, .074], [-.123, .083, .084],
    [-.111, .078, .077], [-.082, .088, .088], [-.057, .086, .091],
    [-.041, .092, .098], [-.005, .089, .094], [.024, .081, .087],
    [.048, .068, .069], [.065, .043, .048], [.078, 0, 0]], orange, .94, .007, 24)
  for (const [y, h, r, mat] of [
    [-.58, .08, .054, graphite], [-.527, .03, .061, blue], [-.493, .04, .063, ivory],
    [-.451, .037, .066, blue], [-.213, .024, .077, ivory],
    [-.183, .022, .08, blue], [-.155, .016, .086, ivory],
  ]) b.cyl(0, y, 0, r, h, mat, r + .002, null, 24)
}

function elbowPad(b) {
  b.oval(0, 0, .04, .074, .102, .048, blue)
  b.oval(0, 0, .068, .059, .078, .024, graphite)
}

// The garment runs past the joint. Fan the material around the half-angle
// bone instead of pinching all the vertices together at the fold.
function limb(i, leg) {
  const pivot = leg ? THIGH : ARM
  const root = (leg ? 'thigh' : 'arm') + i
  const tip = (leg ? 'shin' : 'forearm') + i
  const bend = (leg ? 'knee' : 'elbow') + i
  return (_, y) => {
    const d = y + pivot, t = smooth(Math.abs(d) / (leg ? .13 : .106))
    return { [d > 0 ? root : tip]: t, [bend]: 1 - t }
  }
}

export function ridingKit(rig, rival = false) {
  const pieces = []
  function garment(bone, draw, weights = bone) {
    const model = createModelBuilder(64)
    draw(model)
    const { geometry } = model.finish()
    // Reserve materials 24–30 for the second rider so the camera can fade
    // them at close range without affecting the local board or its shadows.
    if (rival) {
      const { pigment } = geometry.attributes
      for (let i = 0; i < pigment.count; i++) {
        pigment.setW(i, pigment.getW(i) + 16)
        if (pigment.getX(i) > .8 && pigment.getY(i) < .25) pigment.setXYZ(i, .01, .57, 1)
      }
    }
    // Paint weights in pattern coordinates, then move the pattern into bind space.
    const { x, y, z } = rig.bone(bone).getWorldPosition(rig.root.position.clone())
    geometry.translate(x, y, z)
    const bind = typeof weights === 'function' ? (u, v, w) => weights(u - x, v - y, w - z) : weights
    const mesh = rig.bind(geometry, bind)
    mesh.name = bone
    pieces.push(mesh)
  }

  garment('deck', deck)
  garment('pelvis', seat)
  garment('head', helmet)
  garment('torso', jacket, (_, y) => {
    const t = smooth((y + .04) / .205)
    return { pelvis: 1 - t, torso: t }
  })
  for (const i of SIDES) {
    garment('truck' + i, hanger)
    garment('thigh' + i, pants, limb(i, true))
    garment('knee' + i, kneePad)
    garment('arm' + i, sleeve, limb(i, false))
    garment('elbow' + i, elbowPad)
    garment('foot' + i, shoe)
    garment('hand' + i, b => glove(b, i))
  }
  return pieces
}
