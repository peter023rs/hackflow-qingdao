// Local metres, measured from the pier between the two doorways. +Z points
// out of the venue and +X follows the service lane toward the bridge.
export const approach = { x: -14.39, z: 34, start: 18.48, asphalt: -0.042 }
export const asphalt = approach.asphalt
export const bay = { first: -0.34, width: 2.72, front: 5.62, back: 16.45, length: 5.25 }
export const tower = { face: 18.8, stair: 14.9, center: 14.1, underpass: 9.06 }
export const sizes = {
  tourer: [2.08, 1.7, 4.67],
  executive: [2.06, 1.456, 4.88],
  saloon: [2.02, 1.47, 4.83],
  ev: [2.01, 1.521, 4.49],
  fastback: [2.06, 1.59, 4.78],
} as const
export type Body = keyof typeof sizes
type Parking = { x: number; z: number; yaw: number; model: Body; paint: number; level: number }
export const vehicles: Parking[] = []
function park(
  x: number,
  z: number,
  yaw: number,
  model: Body,
  paint = 0xffffff,
  level = approach.asphalt,
) {
  vehicles.push({ x, z, yaw, model, paint, level })
}
// Keep the two actual vacant spaces opposite the door and the gap by the tower.
// The camera passes the right-hand side of the champagne vehicle in the clip.
const white = 0xfffdfa,
  mint = 0xbfe4d9,
  silver = 0xbcc1c6,
  wine = 0x993339,
  smoke = 0x969aa6
const front: [number, Body, number, boolean?][] = [
  [-1, 'tourer', 0xffffff],
  [-2, 'saloon', white],
  [-3, 'ev', white],
  [-4, 'saloon', silver, true],
  [-5, 'tourer', white],
  [-6, 'fastback', white],
  [-7, 'executive', smoke],
  [-8, 'ev', white, true],
  [2, 'ev', mint],
  [3, 'saloon', white, true],
  [4, 'fastback', white, true],
]
for (const [i, model, paint, back] of front) {
  park(
    bay.first + bay.width * i + 0.042 * Math.sin(i * 2),
    8.07 + 0.14 * Math.cos(i * 7.72),
    (back ? Math.PI : 0) + 0.023 * Math.sin(i * 2.56),
    model,
    paint,
  )
}
const back: [Body, number][] = [
  ['executive', white],
  ['fastback', white],
  ['saloon', silver],
  ['ev', smoke],
  ['saloon', white],
  ['tourer', 0x877b70],
  ['ev', white],
]
for (let i = -12; i < 16; i++) {
  if ([0, -6, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(i)) continue
  const [model, paint] = back[(i + 15) % back.length]
  park(
    bay.first + bay.width * i + 0.08 * Math.sin(i),
    19.12 + 0.15 * Math.cos(i * 4.8),
    Math.PI + 0.027 * Math.cos(i * 5.32) + (i % 6 === 0 ? Math.PI : 0),
    model,
    paint,
  )
}
for (let i = -11; i < 14; i++) {
  if (i % 4 === 0 || i === -1 || i === 5 || i === 6 || i === 8 || i === 9 || i === 10) continue
  const [model, paint] = back[(i + 22) % back.length]
  park(
    -0.64 + 2.74 * i,
    25.04 + 0.12 * Math.sin(i * 1.5),
    i % 3 === 0 ? 0 : Math.PI + 0.04,
    model,
    i === -3 ? wine : paint,
  )
}
// Along the brick shoulders beyond the crossing.
park(22.4, 7.44, 1.582, 'tourer', wine, 0.026)
park(31.1, 7.55, -1.69, 'fastback', white, 0.026)
park(26.83, 1.3, -1.617, 'saloon', white, 0.025)
park(32.15, 1.25, -1.56, 'ev', white, 0.025)
park(12.16, 21.15, -1.576, 'saloon', white)
park(14.2, 24.66, -1.405, 'ev', silver)
park(-27.8, 8.08, -1.95, 'tourer', 0x858790)
park(-33.9, 7.47, 1.31, 'executive', white)

const { x: cx, z: cz } = approach
export const yard = [
  [cx + bay.first, cz + 18.62, bay.width, 5.36], // camera bay across the driving aisle
  [cx + 1, cz + 4.01, 38, 4.23], // lane & sidewalks
  [cx, cz + 1.74, 9.9, 1.17], // flush entrance apron
  [cx - 2.39, cz + 10.96, 33.1, 12.22],
  [cx + 22.1, cz + 4.18, 10.4, 3.48],
]
export const parkedBarriers = vehicles
  .filter(({ x, z }) => x > -20 && x < 18.7 && z < 22)
  .map(({ x, z, model, yaw }) => {
    const [w, , d] = sizes[model],
      a = Math.abs(Math.sin(yaw)),
      b = Math.abs(Math.cos(yaw))
    return [cx + x, cz + z, (w - 0.17) * b + d * a, d * b + (w - 0.17) * a]
  })
