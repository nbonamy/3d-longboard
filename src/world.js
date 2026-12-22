import { createModelBuilder } from '@nbonamy/3d'
import { coastline } from './coast.js'
import { obstacles } from './obstacles.js'
import { banner } from './landmarks.js'
import { brushAtlas } from './brush.js'
import { paint, jersey } from './art.js'
import { materials, sky } from './light.js'
import { ridingKit } from './kit.js'

export function world(rider, rival) {
  const clothing = ridingKit(rider.rig)
  const other = ridingKit(rival.rig, true)
  return {
    build() {
      const b = createModelBuilder(64, { seed: 3462 })
      coastline(b)
      obstacles(b)
      for (const mesh of clothing) b.skinned(mesh)
      for (const mesh of other) b.skinned(mesh)
      return b.finish()
    },
    sky, aperture: 0,
    textures: {
      banner: banner(),
      kit: paint(1024, 512, jersey),
      blueKit: paint(1024, 512, (ctx, w, h) => jersey(ctx, w, h, true)),
      cutout: brushAtlas(),
    },
    atmosphere: { cover: .235, offset: 1.26 },
    lighting: {
      sun: [-.66, .119, -.746], sunlight: [3.8, 2.26, 1.12], skyTint: [.79, .956, 1.16],
      exposure: .91, ambient: .5, shadowRadius: 19,
    },
    rendering: {
      camera: { near: .081, far: 2700, fov: 56 },
      shadow: { size: 2048, distance: 56, far: 126 },
      sections: { nonCasters: [16] },
      hemisphere: .55,
      temporal: false, volumetrics: false, reflections: false, environmentReflections: false,
      basicSky: true,
      motionBlur: .27,
      sprites: { capacity: 96, color: [.73, .63, .51] },
      occlusion: { strength: .8 },
      haze: { density: .00165, color: [.382, .407, .434], sunGlow: .125 },
      materials: materials(),
      groundShadows: [
        { size: [.62, 1.25], opacity: .53 },
        { size: [.225, .25], opacity: .78 },
        ...Array.from({ length: 4 }, () => ({ size: [.143, .18], opacity: .89 })),
        { size: [2.16, 4.65], opacity: .86 },
        { size: [.64, 1.28], opacity: .59 },
        { size: [.24, .26], opacity: .76 },
      ],
    },
  }
}
