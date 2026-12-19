import * as T from 'three'
import { columns, hall, ribs, tables, vip } from './layout'

// A diffuse radiosity bake on a coarse proxy of the hall. Sum the form factors
// between patches, propagate two bounces, then cache the result in probes.
// No ray sampling at display time, so people and the camera can move freely.
export function bakeRoom() {
  const { halfWidth: w, height: h, entry, back } = hall
  const patches: {
    x: number
    y: number
    z: number
    nx: number
    ny: number
    nz: number
    area: number
    color: T.Color
    light: T.Color
  }[] = []
  function patch(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    area: number,
    color: number,
    light = 0,
  ) {
    patches.push({
      x,
      y,
      z,
      nx,
      ny,
      nz,
      area,
      color: new T.Color(color),
      light: new T.Color(1, 0.966, 0.94).multiplyScalar(light),
    })
  }
  for (const z of ribs) for (let x = -w + 1; x < w; x += 2) patch(x, h, z, 0, -1, 0, 0.44, 0, 8)
  for (const s of [-1, 1])
    for (const z of ribs)
      for (let i = 0; i < 3; i++) {
        patch(s * (w - 0.14), ((i + 0.5) * h) / 3, z - (2.5 - i) * 0.774, -s, 0, 0, 0.52, 0, 5.6)
      }
  for (let i = -3; i <= 3; i++) {
    patch(i * 2, 2.84, back + 0.29, 0, 0, 1, 8, 0)
    patches[patches.length - 1].light.setRGB(0.12, 0.27, 0.69)
  }
  const emitters = patches.length
  for (let z = back + 1; z < entry; z += 2) {
    for (let x = -w + 1; x < w; x += 2) {
      const covered = tables.some((t) => Math.abs(t.x - x) < t.width / 2 && Math.abs(t.z - z) < 1.2)
      patch(x, 0, z, 0, 1, 0, 4, covered ? 0x515154 : 0xb2afa9)
      patch(x, h + 0.25, z, 0, -1, 0, 4, 0x414249)
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) patch(s * w, ((j + 0.5) * h) / 3, z, -s, 0, 0, (h * 2) / 3, 0xd3d1cb)
  }
  for (const t of tables)
    for (let i = 0; i < t.count; i++)
      patch(t.x - t.width / 2 + 0.9 + 1.8 * i, 0.75, t.z, 0, 1, 0, 1.98, 0xb3b0ac)
  for (const t of vip)
    for (let i = -2; i <= 2; i++) patch(t.x + i * 1.7, 0.62, t.z, 0, 1, 0, 1.16, 0xd6c2a6)
  const receivers = patches.slice(emitters)
  const energy = receivers.map(() => new T.Color(0))
  for (let pass = 0; pass < 2; pass++) {
    const sources = pass === 0 ? patches.slice(0, emitters) : receivers
    const next = receivers.map((p, i) => {
      const value = new T.Color(0)
      for (const q of sources) {
        const dx = q.x - p.x,
          dy = q.y - p.y,
          dz = q.z - p.z
        const a = p.nx * dx + p.ny * dy + p.nz * dz
        const b = -q.nx * dx - q.ny * dy - q.nz * dz
        if (a <= 0 || b <= 0) continue
        const r2 = dx * dx + dy * dy + dz * dz
        const f = (a * b * q.area) / (r2 * (Math.PI * r2 + q.area))
        value.r += f * q.light.r
        value.g += f * q.light.g
        value.b += f * q.light.b
      }
      value.multiply(p.color)
      energy[i].add(value)
      return value
    })
    receivers.forEach((p, i) => (p.light = next[i]))
  }
  const nx = 30,
    ny = 7,
    nz = 34
  const field = new Uint8Array(nx * ny * nz * 4)
  let index = 0
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = (((i + 0.5) / nx) * 2 - 1) * w,
          y = ((j + 0.5) / ny) * h,
          z = back + ((k + 0.5) / nz) * (entry - back)
        let r = 0,
          g = 0,
          b = 0,
          vertical = 0
        for (let l = 0; l < receivers.length; l++) {
          const p = receivers[l],
            dx = x - p.x,
            dy = y - p.y,
            dz = z - p.z
          const a = dx * p.nx + dy * p.ny + dz * p.nz
          if (a <= 0) continue
          const d2 = dx * dx + dy * dy + dz * dz
          const weight = (a * p.area) / (Math.sqrt(d2) * (Math.PI * d2 + p.area))
          r += weight * energy[l].r
          g += weight * energy[l].g
          b += weight * energy[l].b
          vertical += (weight * energy[l].g * -dy) / Math.sqrt(d2)
        }
        const shade = columns.some((c) => Math.abs(x - c.x) < 0.82 && Math.abs(z - c.z) < 0.82)
          ? 0.74
          : 1
        for (const component of [r, g, b])
          field[index++] = Math.min(255, Math.round(component * shade * 180))
        field[index++] = Math.round(127.5 * (1 + vertical / Math.max(0.001, g)))
      }
  const volume = new T.Data3DTexture(field, nx, ny, nz)
  volume.minFilter = volume.magFilter = T.LinearFilter
  volume.needsUpdate = true
  return volume
}
