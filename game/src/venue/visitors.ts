import { Vector3 } from 'three'
import { navigation } from './navigation'
import { createStride } from './stride'
import { ids, type Visitor } from './projects'

// Spawn in open aisles. The first visitor is on their way past LocalMind.
// All subsequent trips are planned by Navcat, including paths across rows.
const starts = [
  [0.56, 0.55, 0.56, 1.48],
  [-0.65, 5.6, -0.65, -6.9],
  [0.55, -4.6, 0.65, 10.3],
  [0.4, 8.95, 6, 11.2],
  [-0.56, 12.6, -0.55, 3.4],
  [-0.55, -7.25, -9, -7.3],
  [-9.7, 10.35, 1, 11.5],
  [9.6, 12.6, 0.2, 10.3],
  [8.3, -7.4, -1, -7.3],
  [-5, -0.15, -0.45, 2.8],
  [5, 3.36, 0.5, -2],
  [3, -3.65, 10.8, -3.65],
]
const places = [
  [-10, 10.5],
  [10, 11],
  [-4, 13.3],
  [3, 12.3],
  [0.55, 6.7],
  [-0.5, -8.6],
  ...[-1, 1].flatMap((side) => [-7.35, -3.65, -0.15, 3.35].map((z) => [side * 5.2, z])),
]

export function visitorsInHall(random = Math.random) {
  const nav = navigation()
  function spawn(id: Visitor, slot: number) {
    const [x, z, tx, tz] = starts[slot]
    const at = new Vector3(x, 0, z)
    const speed = 1.02 + random() * 0.36
    const walker = nav.add([x, 0, z], speed)
    const stride = createStride(0.97 + (slot % 7) * 0.01)
    stride.reset(at, Math.atan2(x - tx, z - tz))
    let goal = [tx, tz],
      waiting = 0,
      stopped = false,
      goodbye = 0,
      stalled = 0
    let departing = true
    walker.go(tx, tz)
    function headOut() {
      const choices = places.filter(([x, z]) => Math.hypot(at.x - x, at.z - z) > 5)
      goal = choices[Math.floor(random() * choices.length)]
      walker.go(goal[0], goal[1])
      departing = true
      stalled = 0
    }
    function prepare(dt: number, talking: boolean) {
      if (talking) {
        if (!stopped) walker.stop()
        stopped = true
        goodbye = 0.55
        return
      }
      if (stopped) {
        // Give the last gesture time to resolve before turning to leave.
        goodbye -= dt
        if (goodbye > 0) return
        stopped = false
        departing = true
        waiting = 0
        if (Math.hypot(goal[0] - at.x, goal[1] - at.z) < 2) headOut()
        else walker.go(goal[0], goal[1])
      } else if (waiting > 0) {
        waiting -= dt
        if (waiting <= 0) headOut()
      } else if (walker.arrived()) {
        walker.stop()
        waiting = 1.3 + random() * 2.2
      } else {
        const v = walker.agent.velocity
        stalled = Math.hypot(v[0], v[2]) < 0.09 ? stalled + dt : 0
        if (stalled > 2.2) headOut()
      }
    }
    function advance(dt: number, player: Vector3) {
      const [x, , z] = walker.agent.position
      at.set(x, 0, z)
      const agent = walker.agent
      let face: number | undefined
      if (stopped) face = Math.atan2(x - player.x, z - player.z)
      else if (waiting <= 0 && agent.corners.length) {
        const [cx, , cz] = agent.corners[0].position
        const desired = Math.atan2(x - cx, z - cz)
        const alignment = Math.cos(desired - stride.pose.heading)
        // A new destination may be behind us. Pivot before accelerating.
        if (departing && alignment > 0.91) departing = false
        if (departing) face = desired
        agent.maxSpeed = speed * (departing ? 0.06 : Math.max(0.46, alignment))
      }
      stride.advance(at, dt, face)
    }
    return { id, at, pose: stride.pose, prepare, advance, remove: walker.remove }
  }
  const people = new Map<Visitor, ReturnType<typeof spawn>>()
  function reset() {
    for (const person of people.values()) person.remove()
    people.clear()
    const slots = starts.map((_, index) => index)
    for (const id of ids) {
      const [slot] = slots.splice(Math.floor(random() * slots.length), 1)
      people.set(id, spawn(id, slot))
    }
  }
  function update(dt: number, player: Vector3, chatting?: Visitor) {
    // Bound each integration step so a slow display can't skip a foot contact.
    const n = Math.ceil(dt * 60)
    for (let i = 0; i < n; i++) {
      const step = dt / n
      for (const person of people.values()) person.prepare(step, person.id === chatting)
      nav.update(step, player.x, player.z, chatting ? people.get(chatting)?.at : undefined)
      for (const person of people.values()) person.advance(step, player)
    }
  }
  return { people, reset, update }
}
