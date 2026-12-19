import { approach, parked, streetFurniture, yard } from './forecourt'
import localMind from './teams.json' with { type: 'json' }
// Metres, +Y up, facing -Z at the hall entrance. Estimated from video,
// using the paired folding desks as a scale reference.
export const hall = { halfWidth: 14, back: -16, entry: 15, height: 5.45, gate: 1.24 }
export const lobby = { left: -16, right: 4, near: 17.5, far: 23, tunnel: -13, street: approach.z }
export const rows = [-5.4, -1.9, 1.6, 5.1]
export const ribs = Array.from({ length: 11 }, (_, i) => -11.5 + i * 2.5)
export const desk = { width: 1.8, depth: 0.55, height: 0.75, aisle: 1.26, chair: 0.85, laptop: 0.19 }
export const team = { name: 'LocalMind', row: localMind.row }
export const seat = { x: desk.aisle + 0.45, z: rows[team.row] + desk.chair }
export const hinge = { x: seat.x, y: desk.height + 0.022, z: rows[team.row] + desk.laptop }
export const lidHeight = 0.26
export const startZ = hall.entry + 1.5
export const turnZ = seat.z + 0.66
export const columns = [-7.54, 7.54].flatMap((x) => [-3.7, 5.1].map((z) => ({ x, z })))
export const vip = [-10.55, -8.8].flatMap((z) => [-1, 1].map((side) => ({ x: side * 5.32, z })))
export const tables = rows.flatMap((z, row) =>
  [-1, 1].flatMap((side) =>
    [false, true].map((outer) => {
      const count = outer ? 2 : 3
      const width = count * desk.width
      return {
        x: side * (outer ? 10.85 : desk.aisle + width / 2),
        z,
        width,
        count,
        row,
        side,
        local: row === team.row && side === 1 && !outer,
      }
    }),
  ),
)

// Rectangles include chair backs and clearances for the moving body.
// Use the same layout for navigation, lighting, and geometry.
export const floorPlan = [
  [0, (hall.entry - 12.4) / 2, 27.6, hall.entry + 12.4],
  [0, 16.25, 2 * hall.gate, 3.15],
  [-6, 20.25, 19.6, 5.5],
  [lobby.tunnel, 28.45, 2.55, 11.6],
  [lobby.tunnel, 37.45, 2.02, 7.5],
  ...yard,
]
export const judgeDesk = { x: -3.15, z: 9.54 }
export const obstacles = [
  [judgeDesk.x - 0.12, judgeDesk.z + 0.3, 2.26, 1.34],
  ...tables.map((t) => [t.x, t.z, t.width, 2.28]),
  ...vip.map((t) => [t.x, t.z, 8.6, 1.06]),
  ...columns.map((c) => [c.x, c.z, 0.94, 1.1]),
  ...[-1, 1].map((s) => [s * 4.12, 7.93, 5.55, 1.68]),
  ...[-1, 1].map((s) => [s * 13.37, 10.85, 1, 3]),
  [-9.5, 21.79, 3.6, 1.43],
  [-5.21, 22.78, 6.31, 0.33],
  [-12.62, 18.03, 1.8, 0.72],
  [2.72, 22, 2.6, 1.8],
  [1.38, 18.4, 0.62, 0.65],
  [-15.07, 35.28, 0.73, 0.81],
  ...streetFurniture,
]
export function blocked(x: number, z: number) {
  // The rectangles overlap at doors so the radius does not close a portal.
  const inside = (px: number, pz: number) =>
    floorPlan.some(([cx, cz, w, d]) => Math.abs(px - cx) < w / 2 && Math.abs(pz - cz) < d / 2)
  const r = z >= lobby.street ? 0.199 : 0.23
  return (
    (z >= lobby.street && parked(x, z, r)) ||
    !inside(x - r, z - r) ||
    !inside(x + r, z - r) ||
    !inside(x - r, z + r) ||
    !inside(x + r, z + r) ||
    obstacles.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + r && Math.abs(z - cz) < d / 2 + r)
  )
}
