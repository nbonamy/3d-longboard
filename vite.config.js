import { localRooms } from './scripts/local-rooms.js'

// Keep the shared engine and Three.js cacheable across course changes.
const groups = [
  { name: 'three-core', test: /\/three\/build\/three\.core\.js$/ },
  { name: 'three-webgl', test: /\/three\/build\/three\.module\.js$/ },
  { name: 'engine', test: /\/3d\/engine\// },
]

export default {
  ...localRooms(),
  base: './',
  resolve: { dedupe: ['three'] },
  build: { rolldownOptions: { output: { codeSplitting: { groups } } } },
}
