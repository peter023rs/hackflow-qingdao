import * as T from 'three'
import { box, group, mesh, texture, type Parent } from '../geometry'
import { trim, alloy } from './materials'
import { desk, tables, team } from './layout'
import roster from './roster.json'

// Reserve both halves of the first paired desk for the LocalMind cast.
// The remaining 78 desks take the other entries in slide order, including
// the two separate appearances of 111. All name cards share one draw call.
export function nameCards(parent: Parent) {
  const names = roster.flat().filter((name) => name !== team.name)
  const cols = 8,
    rows = Math.ceil(names.length / cols)
  const atlas = texture(cols * 480, rows * 160, (ctx) => {
    names.forEach((name, i) => {
      ctx.save()
      ctx.translate((i % cols) * 480, Math.floor(i / cols) * 160)
      const ink = ctx.createLinearGradient(0, 0, 461, 161)
      ink.addColorStop(0, '#0f1d34')
      ink.addColorStop(1, '#263a5c')
      ctx.fillStyle = ink
      ctx.fillRect(0, 0, 480, 160)
      ctx.fillStyle = '#ffbc74'
      ctx.fillRect(10, 12, 4, 136)
      ctx.font = '600 17px Arial'
      ctx.fillText('HackFlows   /   S1', 32, 39)
      ctx.fillStyle = '#c2ccdf'
      ctx.textAlign = 'right'
      ctx.fillText('QINGDAO', 451, 39)
      ctx.fillStyle = '#fff8ee'
      ctx.textAlign = 'center'
      ctx.font = '600 54px Arial, "PingFang SC", sans-serif'
      if (ctx.measureText(name).width > 595) {
        const middle = Math.ceil(name.length / 2)
        ctx.font = '600 40px Arial, "PingFang SC", sans-serif'
        ctx.fillText(name.slice(0, middle), 240, 89, 425)
        ctx.fillText(name.slice(middle), 240, 134, 425)
      } else ctx.fillText(name, 240, 117, 419)
      ctx.restore()
    })
  })
  const geometry = new T.BufferGeometry()
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  let i = 0
  for (const t of tables) {
    for (let j = 0; j < t.count; j++) {
      if (t.local && j === 0) continue
      for (const side of [-1, 1]) {
        const x = t.x - t.width / 2 + (j + 0.5) * desk.width
        const card = group(parent, x, desk.height, t.z + side * 0.06)
        card.rotation.y = (side === 1 ? 0 : Math.PI) - side * t.side * 0.14
        box(card, trim, 0, 0.004, 0, 0.134, 0.008, 0.063)
        box(card, alloy, 0, 0.042, 0, 0.009, 0.078, 0.008)
        box(card, trim, 0, 0.102, 0, 0.279, 0.096, 0.007)
        card.updateMatrix()
        // Offset the face from the frame and inset UVs to avoid atlas bleed.
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const v = new T.Vector3(0.134 * a, 0.102 + 0.044 * b, 0.004).applyMatrix4(card.matrix)
          positions.push(v.x, v.y, v.z)
          uv.push(
            ((i % cols) + 0.5 + 0.49 * a) / cols,
            1 - (Math.floor(i / cols) + 0.5 - 0.48 * b) / rows,
          )
        }
        const k = i++ * 4
        indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  mesh(parent, geometry, new T.MeshBasicMaterial({ map: atlas, color: new T.Color(0.77, 0.78, 0.83) }))
}
