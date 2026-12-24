import { createModelBuilder } from '@nbonamy/3d'
import { coastline } from './coast.js'
import { obstacles } from './obstacles.js'
import { banner } from './landmarks.js'
import { brushAtlas } from './brush.js'
import { haze, materials, sky, sunlight } from './light.js'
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
    sky,
    textures: {
      banner: banner(),
      cutout: brushAtlas(),
    },
    atmosphere: { cover: .235, offset: 1.26 },
    lighting: {
      sun: [-.66, .119, -.746], sunlight, skyTint: [.79, .956, 1.16],
      exposure: .86, ambient: .45, shadowRadius: 19, fog: .063, fogRange: 18,
    },
    rendering: {
      camera: { near: .081, far: 2700, fov: 56 },
      shadow: { size: 2048, distance: 56, far: 126 },
      sections: { nonCasters: [15, 16] },
      hemisphere: .55,
      temporal: false, volumetrics: { steps: 12 }, reflections: false, environmentReflections: false,
      basicSky: true,
      motionBlur: .27,
      sprites: { capacity: 96, color: [.73, .63, .51] },
      occlusion: { strength: .8 },
      haze,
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
