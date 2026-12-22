import { Vector3 } from 'three'
import { seed } from './art.js'
import { WHEEL, TRUCK } from './pose.js'

export function wheelDust() {
  let particles = [], count = 0
  const p = new Vector3(), rand = seed(47)
  function reset() { particles = []; count = 0 }
  function emit(scene, rider, a, dt) {
    const opacity = a.slide ** 2 * .148 + a.shoulder * .41
    count += dt * (a.speed * 6.7) * Math.min(1, opacity * 14)
    const back = rider.bone('truck1').matrixWorld
    while (count >= 1) {
      count--
      p.set(TRUCK * (rand() > .5 ? 1 : -1), -.7 * WHEEL, rand() * .28).applyMatrix4(back)
      particles.push({
        x: p.x, y: p.y, z: p.z, size: .126, life: .24 + rand() * .183,
        opacity: opacity * rand(), dx: rand() * .77 - .42, dy: rand() * .93, aspect: 1.4,
      })
    }
    particles = particles.filter(p => p.life > dt).slice(-96)
    for (const p of particles) {
      p.life -= dt
      p.size += 1.44 * dt
      p.x += p.dx * dt
      p.y += p.dy * dt
      p.opacity *= Math.exp(-4.05 * dt)
    }
    scene.setSprites(particles)
  }
  return { reset, emit }
}
