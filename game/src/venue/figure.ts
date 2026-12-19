// Cross sections are [height, half width, front, back] in millimetres.
// Figures face -Z. Shared geometries keep a room of seated guests instancable.
import * as T from 'three'
import { tau } from '../geometry'

type Section = [number, number, number, number]
type Vertex = { x: number; y: number; z: number; u: number; v: number; shade: number }
type Sculpt = (p: Vertex, a: number, row: number) => void

function shape(sides: number, rows: Section[], sculpt?: Sculpt) {
  const xyz: number[] = [],
    uv: number[] = [],
    colours: number[] = [],
    index: number[] = []
  for (let i = 0; i < rows.length; i++) {
    const [y, width, front, back] = rows[i]
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides
      const p = {
        x: Math.sin(a) * width,
        y,
        z: front + ((back - front) * (1 - Math.cos(a))) / 2,
        u: j / sides,
        v: i / (rows.length - 1),
        shade: 1,
      }
      sculpt?.(p, a, i)
      xyz.push(p.x / 1000, p.y / 1000, p.z / 1000)
      colours.push(p.shade, p.shade, p.shade)
      uv.push(p.u, p.v)
      if (!i) continue
      const l = (i - 1) * sides + j,
        r = (i - 1) * sides + ((j + 1) % sides)
      index.push(l, l + sides, r, r, l + sides, r + sides)
    }
  }
  // Close the palms, shoe soles and other exposed profile ends.
  const top = sides * (rows.length - 1)
  for (let j = 1; j < sides - 1; j++) {
    index.push(0, j, j + 1, top, top + j + 1, top + j)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function folds(p: Vertex, a: number) {
  const t = p.v
  const seam = Math.pow(Math.abs(Math.sin(a)), 56)
  const ripple = Math.sin(5 * a + 2 * Math.sin(t * 7)) + 0.55 * Math.sin(11 * a + t * 12)
  const pinch = (0.7 + Math.sin(t * Math.PI * 3) * 0.5) * Math.sin(28 * t + 2.7 * Math.sin(a * 3))
  const scale = 1 + 0.025 * ripple + 0.046 * pinch - 0.018 * seam
  p.x *= scale
  p.z *= scale
  p.shade *= 0.93 + 0.036 * ripple + 0.045 * pinch - 0.2 * seam
}

// Sleeve and trouser lengths are normalized to the distance between joints.
function link(guest: boolean, profile: [number, number][]) {
  const rows = profile.map(([t, r]) => [t * 1000, r, -r, r] as Section)
  return shape(guest ? 8 : 22, rows, folds)
}

export function wardrobe(guest: boolean) {
  const coat = shape(
    guest ? 12 : 40,
    [
      [34, 50, -25, 25],
      [34, 183, -124, 128],
      [41, 188, -128, 132],
      [68, 187, -128, 132],
      [72, 197, -132, 135],
      [90, 198, -136, 137],
      [102, 186, -125, 131],
      [116, 190, -135, 127],
      [128, 175, -125, 121],
      [225, 176, -118, 117],
      [337, 188, -128, 127],
      [398, 199, -119, 124],
      [448, 220, -106, 116],
      [480, 206, -92, 108],
      [513, 151, -85, 94],
      [538, 88, -75, 74],
      [535, 5, -3, 3],
    ],
    (p, a, i) => {
      folds(p, a)
      if (i >= 12) p.y -= 25 * Math.sin(a) ** 2
      p.shade *= i < 4 ? 0.7 : 1
      // Drape below the hood, under the arms and around the hem.
      if (i > 7 && i < 14) p.shade *= 1 - 0.38 * Math.sin(a) ** 6
      if (i > 9) p.shade *= 1 - 0.32 * Math.max(0, -Math.cos(a))
      if (i > 12) p.shade *= 0.74
    },
  )
  const hood = shape(
    guest ? 10 : 32,
    [
      [323, 10, 114, 121],
      [347, 88, 90, 143],
      [380, 138, 69, 161],
      [441, 159, 46, 174],
      [492, 143, -12, 163],
      [518, 124, -104, 140],
      [542, 110, -96, 130],
      [555, 101, -80, 122],
      [552, 73, -57, 101],
      [490, 59, -47, 85],
    ],
    (p, a) => {
      folds(p, a)
      p.y -= 47 * Math.max(0, Math.cos(a)) ** 2 * p.v
      p.shade *= p.v > 0.8 ? 0.58 : 1
    },
  )
  const hips = shape(
    guest ? 10 : 24,
    [
      [-81, 60, -74, 51],
      [-61, 152, -99, 88],
      [-18, 176, -104, 115],
      [38, 175, -106, 107],
      [84, 161, -93, 93],
    ],
    (p) => {
      p.shade = 0.8
    },
  )
  const upper = link(guest, [
    [-0.21, 15],
    [-0.16, 52],
    [0, 76],
    [0.16, 75],
    [0.44, 72],
    [0.68, 66],
    [0.79, 71],
    [0.89, 63],
    [1, 61],
    [1.13, 41],
    [1.16, 5],
  ])
  const lower = link(guest, [
    [-0.15, 6],
    [-0.1, 41],
    [0, 63],
    [0.14, 67],
    [0.25, 62],
    [0.59, 57],
    [0.72, 52],
    [0.8, 56],
    [0.86, 48],
    [0.88, 39],
    [1, 38],
    [1.02, 10],
  ])
  const thigh = link(guest, [
    [-0.14, 3],
    [-0.08, 58],
    [0, 83],
    [0.18, 96],
    [0.55, 88],
    [0.8, 75],
    [0.9, 79],
    [1, 72],
    [1.12, 51],
    [1.16, 4],
  ])
  const shin = link(guest, [
    [-0.11, 10],
    [0, 70],
    [0.15, 70],
    [0.44, 64],
    [0.73, 54],
    [0.79, 61],
    [0.86, 57],
    [0.89, 61],
    [0.98, 54],
    [0.99, 26],
  ])
  const shoe = shape(
    guest ? 8 : 24,
    [
      [-83, 57, -184, 80],
      [-70, 62, -188, 81],
      [-52, 57, -190, 77],
      [-42, 55, -169, 72],
      [-28, 54, -112, 68],
      [0, 51, -77, 63],
      [12, 49, -52, 60],
      [14, 28, -37, 38],
    ],
    (p, a) => {
      p.x *= 1 + 0.15 * Math.cos(a)
    },
  )
  const sole = shape(
    guest ? 8 : 24,
    [
      [-90, 1, -36, -35],
      [-90, 55, -183, 79],
      [-85, 60, -191, 84],
      [-64, 61, -195, 84],
      [-61, 57, -191, 79],
    ],
    (p, a) => {
      p.x *= 1 + 0.15 * Math.cos(a)
      p.y += Math.max(0, -p.z - 155) * 0.27
    },
  )
  const neck = shape(
    guest ? 8 : 20,
    [
      [436, 72, -75, 67],
      [523, 54, -71, 39],
      [590, 46, -80, 10],
      [645, 46, -85, -8],
    ],
    (p) => {
      p.shade = 0.72
    },
  )
  const palm = shape(guest ? 7 : 16, [
    [-21, 2, -48, -42],
    [-15, 32, -84, 6],
    [-5, 40, -100, 11],
    [10, 40, -98, 11],
    [19, 32, -85, 1],
    [23, 4, -62, -57],
  ])
  return { coat, hood, hips, upper, lower, thigh, shin, shoe, sole, neck, palm }
}

// Local +Y runs from knuckle to tip. The distal joint curves down and
// the nail catches a little more of the ceiling light than the fingertip.
export const finger = shape(
  12,
  [
    [-5, 6, -7, 6],
    [0, 9, -9, 8],
    [13, 9, -9, 8],
    [24, 8.6, -8, 7],
    [31, 8.9, -9, 7.5],
    [38, 8, -8, 6],
    [49, 7.7, -9, 5],
    [53, 7.6, -9, 5.5],
    [58, 7.2, -10, 4],
    [62, 7.1, -11, 3],
    [73, 6.8, -12, 1],
    [78, 5.7, -12, 0],
    [81, 3, -10, -2],
    [82, 1, -7, -5],
  ],
  (p, a) => {
    if (p.y >= 62 && p.y <= 78 && Math.cos(a) > 0.68) {
      p.shade = 1.19
      p.z -= 0.7
    }
    if (p.y >= 72) p.shade *= 0.89
    if (p.y === 24 || p.y === 49) p.shade = 0.79
  },
)

// Loft a down jacket along the body and each sleeve. A sewn-through
// channel compresses the fabric and gathers the cloth on either side.
export function down(guest: boolean) {
  function quilt(profile: Section[], bands: number, torso = false) {
    const density = guest ? 4 : 8
    const rows: Section[] = []
    const start = profile[0][0],
      span = profile[profile.length - 1][0] - start
    for (let i = 0; i <= bands * density; i++) {
      const y = start + (i / (bands * density)) * span
      const slot = profile.findIndex((p) => p[0] >= y - 0.0001)
      const a = profile[Math.max(slot - 1, 0)],
        b = profile[slot]
      rows.push(a.map((n, j) => T.MathUtils.lerp(n, b[j], (y - a[0]) / (b[0] - a[0] || 1))) as Section)
    }
    return shape(guest ? 12 : 36, rows, (p, a) => {
      const t = p.v,
        stitch = Math.abs(Math.sin(t * bands * Math.PI)) ** 0.52
      const seam = Math.abs(Math.sin(a)) ** 52
      const pull = Math.sin(6 * a + 2 * Math.sin(t * 9)) + Math.cos(11 * a + t * 7) * 0.42
      const fold = Math.sin(45 * t + 3 * Math.sin(3 * a)) * 0.5 + Math.cos(25 * a + t * 9) * 0.34
      const puff = stitch * (torso ? 0.068 : 0.079)
      const scale = (torso ? 1 : 0.915) + puff + 0.028 * pull + 0.028 * fold - 0.046 * seam
      p.x *= scale
      p.z *= scale
      p.y += span * (0.009 * pull + 0.007 * Math.sin(3 * a)) * Math.sin(t * Math.PI)
      p.shade = 0.603 + 0.305 * stitch + 0.063 * pull + 0.092 * fold - 0.08 * seam
      if (torso) {
        p.shade *= 1 - 0.37 * Math.sin(a) ** 6
        p.shade *= 1 - 0.42 * T.MathUtils.smoothstep(t, 0.79, 1)
        p.y -= Math.sin(a) ** 2 * 47 * T.MathUtils.smoothstep(t, 0.73, 1)
        if (Math.cos(a) > 0.98) p.z = -144 + 34 * T.MathUtils.smoothstep(t, 0.76, 1)
      }
    })
  }
  const coat = quilt(
    [
      [22, 184, -115, 124],
      [81, 202, -134, 141],
      [170, 187, -122, 141],
      [302, 186, -132, 146],
      [409, 207, -127, 144],
      [494, 202, -105, 119],
      [527, 148, -94, 96],
      [550, 75, -69, 73],
    ],
    6,
    true,
  )
  const upper = quilt(
    [
      [-224, 18, -16, 16],
      [-148, 57, -57, 57],
      [50, 79, -81, 81],
      [680, 76, -76, 76],
      [991, 68, -68, 68],
      [1150, 42, -41, 41],
    ],
    4,
  )
  const lower = quilt(
    [
      [-136, 35, -35, 35],
      [10, 70, -71, 71],
      [330, 69, -69, 69],
      [817, 54, -55, 55],
      [918, 43, -44, 45],
      [1010, 36, -36, 36],
    ],
    4,
  )
  const collar = shape(
    guest ? 14 : 45,
    [
      [453, 142, -99, 117],
      [491, 146, -117, 122],
      [528, 131, -124, 122],
      [548, 121, -117, 117],
      [567, 113, -114, 106],
      [573, 95, -98, 91],
      [532, 75, -61, 64],
    ],
    (p, a) => {
      folds(p, a)
      p.y -= 30 * Math.cos(a)
      p.shade *= 0.75
    },
  )
  return { coat, upper, lower, collar }
}
