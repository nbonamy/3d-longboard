import { Vector3 } from 'three'
import { PUCK } from './pose.js'
import { smooth } from './road.js'

export function rivalView(scene, actor) {
  const marker = document.getElementById('rival')
  const point = new Vector3()
  const [boardShadow, palmShadow] = scene.uniforms.groundTransforms.value.slice(7)
  const root = actor.rig.root
  function hide() {
    marker.hidden = true
    scene.uniforms.uRival.value = 0
    // Keep the idle skinned mesh outside both the course and its shadow pass.
    root.position.y = -500
    boardShadow.makeTranslation(0, -500, 0)
    palmShadow.makeTranslation(0, -500, 0)
  }
  hide()

  function show(me, peer, name, watching) {
    const ahead = peer.s - me.s
    if (!watching && (ahead < -20 || ahead > 180)) return hide()
    root.position.y = 0
    const across = peer.x - me.x - Math.sin(me.angle) * ahead
    const separation = Math.hypot(across, ahead * .68)
    const visibility = smooth((ahead + 2.6) / 1.55)
    const opacity = watching ? 1 : visibility * smooth((separation - .48) / .56)
    scene.uniforms.uRival.value = opacity
    const board = actor.pose(peer)
    boardShadow.makeRotationFromQuaternion(board.level).setPosition(board.base)
    const palm = actor.bone('hand' + (peer.slideSide || 1))
    palmShadow.copy(palm.matrixWorld).setPosition(point.set(...PUCK).applyMatrix4(palm.matrixWorld))
    marker.hidden = true
    if (watching || ahead > 64 || ahead < -1.25 || opacity < .77) return
    point.set(0, .35, 0).applyMatrix4(actor.bone('head').matrixWorld)
    point.y += .10
    point.project(scene.camera)
    if (Math.abs(point.x) > .84 || point.y > .55 || point.y < -.35 || point.z > 1) return
    marker.hidden = false
    if (marker.textContent !== name) marker.textContent = name
    marker.style.left = (point.x + 1) * 50 + '%'
    marker.style.top = (1 - point.y) * 50 + '%'
  }
  return { show, hide }
}
