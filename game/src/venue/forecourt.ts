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
// Use the same stepped strip heights for the eyes, shoes and contact shadows.
export function yardElevation(x: number, z: number) {
  const a = x - cx,
    b = z - cz
  if (b < 0) return 0
  if (b < 2.46) return a < -6.14 || a > 6.1 ? 0.026 : 0
  if (a >= 14.48 && b > 5.66 && b < 9.1) return 0.026
  if (a > 15.46 && b >= 9.1 && b < 19.15) return 0
  return asphalt
}
export const yard = [
  // Both driving aisles, the gaps between vehicle rows and the brick shoulders.
  [cx - 4.1, cz + 13.8, 36.24, 17.12],
  [cx + 0.63, cz + 4.04, 45.75, 3.86],
  [cx - 0.65, cz + 1.82, 11.22, 1.38],
  [cx - 14.13, cz + 1.42, 15.9, 2.47],
  [cx + 14.1, cz + 1.42, 18.21, 2.47],
  [cx + 23.43, cz + 4.22, 11.61, 3.34],
  [cx + 16.73, cz + 7.52, 6.39, 4.04],
  [cx + 14.32, cz + 13.68, 2.22, 8.08],
]
// Use the actual vehicle angle and a rounded silhouette when walking close to
// a fender. Keep the heavy vehicle meshes out of the indoor navigation grid.
const parkingShapes = vehicles.map(({ x, z, yaw, model }) => {
  const [width, , length] = sizes[model]
  return {
    x: x + cx,
    z: z + cz,
    s: Math.sin(yaw),
    c: Math.cos(yaw),
    w: (width - 0.16) * 0.5,
    d: length * 0.5,
  }
})
export function parked(x: number, z: number, r: number) {
  return parkingShapes.some((car) => {
    const dx = x - car.x,
      dz = z - car.z
    if (Math.abs(dx) > 3 || Math.abs(dz) > 3) return false
    const a = dx * car.c - dz * car.s,
      b = dx * car.s + dz * car.c
    const bevel = 0.305
    const u = Math.max(0, Math.abs(a) - car.w + bevel)
    const v = Math.max(0, Math.abs(b) - car.d + bevel)
    return u * u + v * v < (r + bevel) ** 2
  })
}
export const streetFurniture = [
  [9.13, 0.48, 2.79, 1.16],
  [-13.28, 1.28, 1.69, 0.41],
  [-10.98, 0.698, 1.98, 1.13],
  [13.21, 0.34, 0.98, 0.49],
  [17.98, 0.34, 0.98, 0.49],
  [-17.84, 0.34, 0.98, 0.49],
  ...[-7.01, -14.59, -21.34, 13.53, 18.9].map((x) => [x, 0.19, 0.46, 0.32]),
  ...[9.4, 19.3].map((z) => [15.24, z, 0.21, 0.21]),
  ...[10.5, 13.07, 15.64, 18.21].flatMap((z) =>
    [-0.708, 0.708].map((o) => [12.952, z + o, 0.211, 0.677]),
  ),
].map(([x, z, w, d]) => [x + cx, z + cz, w, d])
