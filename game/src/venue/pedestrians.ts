import * as T from 'three'
import type { Parent } from '../geometry'
import type { Member } from './actor'
import { attendee } from './attendee'
import { shadow } from './materials'
import { ids, visitors, type Visitor } from './projects'
import type { LiveAction } from './living'
import { blocked } from './layout'
import { visitorsInHall } from './visitors'

export function pedestrians(parent: Parent) {
  const layer = new T.Group()
  layer.visible = false
  parent.add(layer)
  const styles: Member[] = ['near', 'window', 'far', 'aisle', 'player']
  const people = ids.map((id, i) => {
    const body = attendee(layer, styles[i % styles.length], visitors[id])
    shadow(body.root, 0, 0, 0.86, 0.7)
    return { ...body, id }
  })
  let simulation: ReturnType<typeof visitorsInHall>
  let last: Visitor | undefined
  let holdUntil = 0
  // Let the speaker finish the goodbye gesture before retiring the prompt.
  // A follow-up during that gesture resumes the same exchange.
  const dismissed = new Set<Visitor>()
  function dismiss(id: Visitor) {
    dismissed.add(id)
  }
  function reset() {
    simulation ??= visitorsInHall()
    simulation.reset()
    dismissed.clear()
    last = undefined
    for (const person of people) person.reset()
  }
  function move(time: number, dt: number, player: T.Vector3, chatting?: Visitor, action?: LiveAction) {
    simulation.update(dt, player, chatting)
    if (chatting) {
      dismissed.delete(chatting)
      last = chatting
      holdUntil = time + 0.55
    } else if (time > holdUntil) last = undefined
    for (const person of people) {
      const { at, pose } = simulation.people.get(person.id)!
      person.root.position.copy(at)
      person.root.rotation.y = pose.heading
      const listening = chatting === person.id
      person.pose(time, {
        gait: pose,
        look: pose.look,
        listening,
        cue: listening ? action : undefined,
      })
    }
  }
  function nearby(camera: T.Camera, player: T.Vector3) {
    let best: { id: Visitor; x: number; y: number; score: number } | undefined
    for (const person of people) {
      const pos = person.root.position
      const dist = pos.distanceTo(player)
      if (dist > 3.4) {
        dismissed.delete(person.id)
        continue
      }
      if (dist < 0.58 || (person.id !== last && dismissed.has(person.id))) continue
      // Anchor to the body so head motion never moves a touch target.
      const pin = pos.clone()
      pin.y = 1.82
      pin.project(camera)
      if (pin.z > 1 || pin.z < 0 || Math.abs(pin.x) > 0.96 || Math.abs(pin.y) > 1) continue
      const score = dist + Math.abs(pin.x) * 1.7 - (person.id === last ? 6 : 0)
      if (best && best.score <= score) continue
      let clear = true
      for (let i = 1; i < 10; i++) {
        const p = player.clone().lerp(pos, i / 10)
        if (blocked(p.x, p.z)) {
          clear = false
          break
        }
      }
      if (clear) best = { id: person.id, x: 50 + pin.x * 50, y: 50 - pin.y * 50, score }
    }
    return best
  }
  function pick(x: number, y: number, camera: T.Camera, id: Visitor) {
    const person = people.find((person) => person.id === id)!
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera)
    return ray.intersectObject(person.root).length > 0
  }
  function location(id: Visitor) {
    return people.find((person) => person.id === id)!.root.position
  }
  return { layer, move, nearby, location, reset, pick, dismiss }
}
