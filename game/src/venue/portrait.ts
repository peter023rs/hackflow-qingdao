// Photographic albedo on closed 3D heads. All six faces and their UV fits
// are synthetic. See people/README.md for sources and model attribution.
import * as T from 'three'
import { scan } from './materials'
import data from './people/mesh.json'
import license from './people/LICENSE.txt?url&no-inline'

const texture = scan('portraits')
export const complexion = new T.MeshStandardMaterial({
  map: texture,
  roughness: 0.72,
  vertexColors: true,
})
complexion.userData.license = license
const perimeter = [
  21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288,
  361, 323, 454, 356, 389, 251, 284, 332, 297, 338, 10, 109, 67, 103, 54,
]
const smooth = T.MathUtils.smoothstep
const mm = 0.001
function face(id: number, hero: boolean) {
  const positions: number[] = [],
    tex: number[] = [],
    shade: number[] = [],
    indices = [...data.triangles]
  const uv = data.atlas[id]
  const eyeY = (uv[67] + uv[527]) / 2
  const center = (uv[66] + uv[526]) / 2
  const scale = 150 / (uv[908] - uv[468])
  const lips = uv[27]
  const insideLip: number[] = []
  const jaw: number[] = [],
    lids: number[] = [],
    expression: number[] = []
  function vertex(x: number, y: number, z: number, u: number, v: number, ao: number) {
    positions.push(x * mm, y * mm, z * mm)
    tex.push(((id % 3) + u / 512) / 3, 1 - (Math.floor(id / 3) + v / 512) / 2)
    shade.push(ao, ao, ao)
    const open =
      smooth(v, lips - 3, lips + 3) * (1 - smooth(Math.abs(x), 7, 42)) * (1 - smooth(v - lips, 11, 142))
    const darken = -0.71 * (1 - smooth(Math.abs(v - lips), 1, 5)) * (1 - smooth(Math.abs(x), 12, 22))
    insideLip.push(darken, darken, darken)
    const corner = Math.exp(-(((Math.abs(x) - 22) / 10) ** 2 + ((v - lips) / 21) ** 2))
    const brow = Math.exp(-(((Math.abs(x) - 29) / 21) ** 2 + ((v - eyeY + 43) / 20) ** 2))
    expression.push(Math.sign(x) * 0.0016 * corner, 0.0035 * corner + 0.002 * brow, -0.0008 * corner)
    jaw.push(0, -open * 0.009, open * 0.001)
    const blink = (1 - smooth(Math.abs(Math.abs(x) - 32), 10, 17)) * (1 - smooth(Math.abs(y), 6, 17))
    lids.push(0, -(y + 2.7) * blink * mm, 0)
  }
  for (let i = 0; i < uv.length / 2; i++) {
    const u = uv[2 * i],
      v = uv[2 * i + 1]
    const [a, b, c] = data.vertices.slice(3 * i, 3 * i + 3)
    const x = -T.MathUtils.lerp(a, (u - center) * scale, 0.44)
    const y = T.MathUtils.lerp((b - 26) * 0.889, (eyeY - v) * 0.396, 0.42)
    const z = -0.81 * c - 51
    const chin = smooth(-y, 66, 108)
    const ao = 1.11 - 0.28 * smooth(y, 20, 69) - 0.31 * chin - 0.12 * smooth(Math.abs(x), 51, 76)
    const shadow = 0.095 * Math.exp(-(((Math.abs(x) - 30) / 17) ** 2 + (y / 6.7) ** 2))
    vertex(x, y, z, u, v, ao + shadow)
  }
  // Close the face at the back of the skull, following the jaw under the
  // chin. Continue the edge texels round to the hairline and behind the ears.
  const n = perimeter.length
  let prev = perimeter
  for (let k = 1; k <= 8; k++) {
    const ring: number[] = []
    for (const i of perimeter) {
      const x = positions[i * 3] / mm,
        y = positions[i * 3 + 1] / mm,
        z = positions[i * 3 + 2] / mm
      const theta = (k * Math.PI) / 16
      const s = Math.sin(theta),
        c = Math.cos(theta)
      const up = y > 0 ? y * 1.63 : y * 0.86
      ring.push(positions.length / 3)
      vertex(
        x * c,
        T.MathUtils.lerp(y, up, s) * c + 15 * s,
        z * c + 86 * s,
        uv[2 * i],
        uv[2 * i + 1],
        0.66 - 0.29 * s,
      )
    }
    for (let j = 0; j < n; j++) {
      const a = prev[j],
        b = prev[(j + 1) % n],
        c = ring[j],
        d = ring[(j + 1) % n]
      indices.push(b, a, c, b, c, d)
    }
    prev = ring
  }
  const geometry = new T.BufferGeometry()
  const buffer = (a: number[]) => new T.Float32BufferAttribute(a, 3)
  geometry.setAttribute('position', buffer(positions))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  geometry.setAttribute('color', buffer(shade))
  geometry.setIndex(indices)
  if (hero) {
    geometry.morphTargetsRelative = true
    geometry.morphAttributes.position = [buffer(jaw), buffer(lids), buffer(expression)]
    const neutral = buffer(new Array(positions.length).fill(0))
    geometry.morphAttributes.color = [buffer(insideLip), neutral, neutral]
  }
  geometry.computeVertexNormals()
  return geometry
}
export const facialMeshes = [true, false].map((animate) => data.atlas.map((_, id) => face(id, animate)))
