import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, group, mesh, plane, steel, texture, type Parent } from '../geometry'
import { keyLayout, keys } from './stationery'
import { lidHeight } from './layout'

// Bead-blasted upper case. Keep surface wear in roughness, so prints become
// visible in glancing highlights and disappear when facing away from the light.
const wear = texture(1024, 600, (ctx) => {
  let state = 933
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const data = ctx.createImageData(1024, 600)
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i + 1] = 154 + random() * 86
    data.data[i + 3] = 255
  }
  ctx.putImageData(data, 0, 0)
  for (let j = 0; j < 4600; j++) {
    const x = random() * 1024,
      y = random() * 600
    ctx.fillStyle = j % 2 ? '#ffffff29' : '#00000030'
    ctx.fillRect(x, y, 2 + random() * 93, 0.33)
  }
  ctx.strokeStyle = '#0000001a'
  ctx.lineWidth = 0.85
  for (const [x, y] of [
    [340, 481],
    [656, 500],
    [593, 463],
    [818, 489],
    [232, 518],
    [476, 578],
    [683, 567],
    [79, 303],
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(random() * 1.4 - 0.8)
    for (let k = 2; k < 26; k += 2.15) {
      ctx.beginPath()
      ctx.ellipse(0, 0, k * 0.74, k, 0, -0.6, 5.57)
      ctx.stroke()
    }
    ctx.restore()
  }
})
wear.colorSpace = T.NoColorSpace
export const alloy = new T.MeshStandardMaterial({
  color: 0xb4bac0,
  roughness: 0.595,
  roughnessMap: wear,
  metalness: 0.74,
})
const graphite = steel(0x24262a, 0.64, 0.42),
  rubber = steel(0x090b0e, 0.04, 0.74),
  bright = steel(0xd6e1e3, 0.86, 0.23)
const shell = new RoundedBoxGeometry(0.46, 0.0105, 0.272, 3, 0.0049)
const lidShape = new RoundedBoxGeometry(0.46, lidHeight, 0.0083, 3, 0.0041)
const lip = new RoundedBoxGeometry(0.459, 0.0008, 0.27, 1, 0.0003)
const pad = new RoundedBoxGeometry(0.154, 0.00071, 0.085, 1, 0.00032)
const touch = alloy.clone()
touch.roughness = 0.78
touch.metalness = 0.32
touch.color.setHex(0x999ea2)
const grit = texture(120, 810, (c) => {
  c.fillStyle = '#dfe2e5'
  c.fillRect(0, 0, 120, 810)
  c.fillStyle = '#0c0f11'
  for (let y = 4; y < 810; y += 9)
    for (let x = 3; x < 120; x += 9) {
      c.beginPath()
      c.arc(x + (y % 2) * 4.5, y, 3.1, 0, Math.PI * 2)
      c.fill()
    }
})
const speaker = new T.MeshStandardMaterial({
  map: grit,
  bumpMap: grit,
  bumpScale: 0.0012,
  roughness: 0.54,
  metalness: 0.5,
})
const portTrim = new RoundedBoxGeometry(0.001, 0.0048, 0.014, 2, 0.0005)
const jack = new T.CylinderGeometry(0.002, 0.002, 0.0005, 16)
const hinge = new T.CylinderGeometry(0.006, 0.006, 0.112, 24)
const lens = new T.CylinderGeometry(0.0014, 0.0014, 0.0003, 16)
const badge = new T.MeshStandardMaterial({
  alphaTest: 0.47,
  metalness: 0.44,
  roughness: 0.33,
  map: texture(400, 400, (c) => {
    c.translate(200, 200)
    c.lineWidth = 17
    c.strokeStyle = '#242a34'
    c.fillStyle = '#293341'
    c.beginPath()
    for (const [x, y] of [
      [0, -164],
      [141, -84],
      [141, 4],
      [0, 156],
      [-141, 4],
      [-141, -84],
      [0, -164],
    ])
      c.lineTo(x, y)
    c.stroke()
    c.fill(
      new Path2D(
        'M-96 -55 L0 -112 L96 -55 L0 3 Z M-90 -24 L-14 19 V91 L-90 0 Z M90 -24 L14 19 V91 L90 0 Z',
      ),
    )
  }),
})
// Each cap has an actual bevel. The same keyboard atlas is used by the
// cheaper flat keyboards elsewhere. Merge once instead of drawing 78 keys.
function keycaps() {
  const caps: T.BufferGeometry[] = []
  keyLayout.forEach((row, j) => {
    let cursor = 0
    for (const [, size] of row) {
      const cap = new RoundedBoxGeometry(
        (0.371 * size) / 15 - 0.0022,
        0.0026,
        0.133 / 6 - 0.0023,
        2,
        0.0012,
      )
      const p = cap.attributes.position
      const uv = cap.attributes.uv
      for (let i = 0; i < p.count; i++) {
        uv.setXY(
          i,
          (cursor + size * 0.5) / 15 + p.getX(i) / 0.371,
          1 - (j + 0.5) / 6 - p.getZ(i) / 0.133,
        )
      }
      cap.translate(
        0.371 * ((cursor + size * 0.5) / 15 - 0.5),
        0.01243,
        0.094 + 0.133 * ((j + 0.5) / 6 - 0.5),
      )
      cursor += size
      caps.push(cap)
    }
  })
  return mergeGeometries(caps)
}
export function heroCase(base: Parent, lid: Parent) {
  mesh(base, shell, alloy, 0, 0.0057, 0.139)
  mesh(base, lip, bright, 0, 0.01088, 0.139)
  mesh(lid, lidShape, alloy, 0, lidHeight / 2, 0.00165)
  plane(lid, badge, 0, 0.133, -0.00261, 0.055, 0.055).rotation.y = Math.PI
  const keyboard = group(base)
  box(keyboard, rubber, 0, 0.01143, 0.094, 0.372, 0.00035, 0.134)
  mesh(keyboard, keycaps(), keys)
  for (const side of [-1, 1]) {
    mesh(base, hinge, graphite, side * 0.134, 0.0156, 0.009).rotation.z = Math.PI / 2
    const collar = mesh(base, hinge, bright, side * 0.19, 0.0156, 0.009)
    collar.rotation.z = Math.PI / 2
    collar.scale.set(1.01, 0.034, 1.01)
    for (const z of [0.055, 0.081, 0.161]) {
      mesh(base, portTrim, graphite, side * 0.2298, 0.006, z)
      box(base, rubber, side * 0.2304, 0.006, z, 0.00028, 0.0034, 0.012)
      box(base, bright, side * 0.23055, 0.0059, z, 0.00023, 0.0006, 0.0098)
    }
    for (let j = 0; j < 14; j++)
      box(base, graphite, side * 0.23, 0.0037, 0.171 + j * 0.0038, 0.00022, 0.0023, 0.0014)
    mesh(base, jack, rubber, side * 0.23, 0.0058, 0.115).rotation.z = Math.PI / 2
    plane(base, speaker, side * 0.204, 0.01139, 0.094, 0.022, 0.135).rotation.x = -Math.PI / 2
    for (const edge of [0.025, 0.252])
      box(base, rubber, side * 0.189, 0.0006, edge, 0.039, 0.0013, 0.009, true)
  }
  mesh(base, pad, graphite, 0, 0.01144, 0.215)
  const trackpad = mesh(base, pad, touch, 0, 0.01154, 0.215)
  trackpad.scale.set(0.989, 1, 0.977)
  box(base, graphite, 0, 0.007, 0.2748, 0.088, 0.0025, 0.00056, true)
  const webcam = mesh(lid, lens, graphite, 0, lidHeight - 0.0036, 0.00923)
  webcam.rotation.x = Math.PI / 2
  webcam.scale.set(1.55, 1, 1.55)
  mesh(lid, lens, bright, 0, lidHeight - 0.0036, 0.00943).rotation.x = Math.PI / 2
  mesh(lid, lens, rubber, 0, lidHeight - 0.0036, 0.00964).rotation.x = Math.PI / 2
}
