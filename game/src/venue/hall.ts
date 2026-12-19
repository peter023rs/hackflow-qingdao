import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import workbenchUrl from './maps/workbench.glb?url&no-inline'
import { batch, box, group, place, plane, type Parent } from '../geometry'
import { actor, type Member } from './actor'
import { desk, hinge, seat, tables } from './layout'
import { windowsOpen } from './daylight'
import { architecture } from './architecture'
import { entrance } from './entrance'
import { chair, station, table } from './furniture'
import { nameCards } from './placards'
import { tableSign } from './graphics'
import { scan, shadow, trim } from './materials'

const workbench = await new GLTFLoader().loadAsync(workbenchUrl)
// Loading the print separately keeps all texture requests on our origin.
const stationery = scan('stationery')
stationery.flipY = false
workbench.scene.traverse((item) => {
  if (item instanceof T.Mesh && item.material.name === 'Printed paper') item.material.map = stationery
})
const members: Member[] = ['aisle', 'near', 'window', 'far', 'player']
const coats = [
  '#31323c',
  '#665e5c',
  '#8a9eab',
  '#292933',
  '#515765',
  '#c3bbaf',
  '#36383b',
  '#252628',
  '#d5d5cc',
  '#494f43',
  '#64372c',
]

function workstations(root: Parent, people: Parent) {
  const seated = group(people)
  const keyboardists: ReturnType<typeof actor>[] = []
  let seed = 69
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (const { x, z, width, count, local, row } of tables) {
    const block = group(root, x, 0, z)
    if (local) {
      const placard = tableSign('LocalMind')
      const sign = group(block, -width / 2 + 0.066, desk.height, -0.06)
      sign.rotation.y = -1.026
      box(sign, trim, 0, 0.008, 0, 0.183, 0.016, 0.1)
      box(sign, trim, 0, 0.057, 0, 0.015, 0.114, 0.015)
      box(sign, trim, 0, 0.201, 0, 0.478, 0.19, 0.014)
      plane(sign, placard, 0, 0.201, 0.009, 0.468, 0.176)
      plane(sign, placard, 0, 0.201, -0.009, 0.468, 0.176).rotation.y = Math.PI
    }
    for (const s of [-1, 1]) {
      const yaw = s === 1 ? 0 : Math.PI
      for (let j = 0; j < count; j++) {
        const half = group(block, (j + 0.5) * desk.width - width / 2, 0, (s * desk.depth) / 2)
        half.rotation.y = yaw
        table(half, desk.width, desk.depth, row === 3 && count === 3)
      }
      for (let j = 0; j < 2 * count; j++) {
        const dx = ((j + 0.5) * desk.width) / 2 - width / 2
        const teammate = local && j < (s === 1 ? 2 : 3)
        if (local && s === 1 && j === 0) continue
        const occupied = teammate || random() < (row === 3 ? 0.24 : 0.59)
        const dz = s * (desk.chair + (occupied ? 0 : random() * 0.128))
        const angle = yaw + (random() - 0.5) * (occupied ? 0.08 : 0.42)
        chair(block, dx, dz, angle, !teammate && random() < 0.225 ? Math.floor(random() * 4) : undefined)
        if (occupied || random() < 0.25) {
          const equipment = group(block, dx, desk.height, s * desk.laptop)
          equipment.rotation.y = yaw
          station(equipment, seed % 8791, false, occupied)
        }
        if (occupied && !teammate) {
          const animated = keyboardists.length < 5 && random() < 0.086
          const member = members[Math.floor(random() * members.length)]
          const guest = actor(
            animated ? people : seated,
            member,
            coats[Math.floor(random() * coats.length)],
          )
          guest.root.position.set(dx + x, 0, dz + z)
          guest.root.rotation.y = angle
          guest.pose(50 * random(), { sit: 1, look: (random() - 0.5) * 0.91 })
          if (animated) keyboardists.push(guest)
        }
      }
    }
  }
  for (const s of [-1, 1])
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 8; i++) {
        if (random() < 0.18) continue
        chair(
          root,
          s * (1.764 + i * 0.675),
          7.49 + 0.85 * row + random() * 0.073,
          (random() - 0.5) * 0.31,
        )
      }
  batch(seated)
  return keyboardists
}

export function buildHall(scene: T.Scene) {
  const { outside, foyer, hosts, openDoors } = entrance(scene)
  const interior = group(scene)
  const windows = architecture(interior)
  const furniture = group(interior)
  const people = group(interior)
  const typists = workstations(furniture, people)
  interior.add(workbench.scene)
  nameCards(furniture)
  batch(furniture)
  const chairAtDesk = chair(interior, seat.x, seat.z, 0)
  batch(chairAtDesk)
  shadow(chairAtDesk, 0, 0, 0.88, 0.86)
  const laptop = group(interior, hinge.x, desk.height, hinge.z)
  const lid = station(laptop, 15, true, true)
  batch(lid)
  const screenLight = place(
    scene,
    new T.PointLight(0x98deff, 0, 1.1),
    hinge.x,
    hinge.y + 0.14,
    hinge.z + 0.16,
  )
  const walkers = [actor(people, 'far', '#5f6472'), actor(people, 'near', '#b1a695')]
  for (const a of walkers) shadow(a.root, 0, 0, 0.95, 0.82)
  function animate(time: number, walking: boolean) {
    if (!people.visible) return
    typists.forEach((a, i) =>
      a.pose(time + i * 2.1, {
        sit: 1,
        look: 0.3 * Math.sin(i * 13 + time * (0.37 + i * 0.07)),
        talking: Math.sin(time * 0.8 + i * 5) > 0.86,
      }),
    )
    walkers.forEach((a, i) => {
      a.root.visible = !walking
      if (walking) return
      const u = time * (0.185 + i * 0.015) + i * 2
      const x = (i ? 1 : -1) * 6.3 + Math.sin(u) * 4.4,
        z = 10.54 + Math.cos(u) * 0.85
      a.root.position.set(x, 0, z)
      a.root.rotation.y = Math.atan2(-4.4 * Math.cos(u), 0.85 * Math.sin(u))
      a.pose(time, {
        moving: true,
        distance: 2.94 * u + 0.82 * Math.sin(2 * u),
        look: 0.32 * Math.cos(time + i),
      })
    })
  }
  function visibility(x: number, z: number) {
    // The two turns between the doors prevent a view through all three spaces.
    windows(!!windowsOpen.value)
    outside.visible = z > 23 || (z > 21 && x < -7)
    if (outside.visible) openDoors(x, z)
    foyer.visible = z > 10 || Math.abs(x) < 10
    hosts.visible = people.visible && foyer.visible
    interior.visible = z < 23.2 && (z < 17.5 || Math.abs(x) < 6.8)
  }
  return { people, chairAtDesk, lid, screenLight, animate, visibility }
}
