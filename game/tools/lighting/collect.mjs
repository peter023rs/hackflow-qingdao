// Extract the exact browser meshes, including normalized glTF attributes and
// batched transforms. Run from game/ with a temporary JSON destination.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const file = process.argv[2]
if (!file) throw new Error('Pass the output JSON path')
const server = await createServer({
  configFile: false,
  server: {
    host: '127.0.0.1',
    port: 0,
    hmr: false,
    fs: { allow: [process.cwd(), resolve('node_modules')] },
  },
  logLevel: 'error',
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  await server.listen()
  const page = await browser.newPage()
  page.on('pageerror', console.error)
  await page.route('**/src/venue/main.ts', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: '' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'venue.html')
  const yard = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { entrance } = await import('/src/venue/entrance.ts')
    const { approach } = await import('/src/venue/forecourt.ts')
    const { surfacesReady } = await import('/src/venue/materials.ts')
    const { outside } = entrance(new T.Scene())
    await surfacesReady()
    outside.updateWorldMatrix(true, true)
    const worldToLocal = new T.Matrix4().makeTranslation(-approach.x, 0, -approach.z)
    const shapes = new Map(),
      colorSamples = new Map()
    const batches = []
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    function reflectance(mat, geo) {
      const color = mat.color.clone()
      if (mat.map?.image) {
        const image = mat.map.image
        if (!colorSamples.has(image)) {
          ctx.clearRect(0, 0, 32, 32)
          ctx.drawImage(image, 0, 0, 32, 32)
          const rgba = ctx.getImageData(0, 0, 32, 32).data
          const mean = new T.Color(0, 0, 0)
          for (let k = 0; k < rgba.length; k += 4)
            mean.add(
              new T.Color().setRGB(
                rgba[k] / 255,
                rgba[k + 1] / 255,
                rgba[k + 2] / 255,
                T.SRGBColorSpace,
              ),
            )
          colorSamples.set(image, mean.multiplyScalar(1 / 1024))
        }
        color.multiply(colorSamples.get(image))
      }
      const c = geo.getAttribute('color')
      if (c && mat.vertexColors) {
        const mean = new T.Color(0, 0, 0)
        for (let i = 0; i < c.count; i++) mean.add(new T.Color().setRGB(c.getX(i), c.getY(i), c.getZ(i)))
        color.multiply(mean.multiplyScalar(1 / c.count))
      }
      return color
        .multiplyScalar(1 - 0.47 * (mat.metalness ?? 0))
        .toArray()
        .map((v) => Math.min(0.84, Math.max(0.017, v)))
    }
    const meshes = []
    outside.traverseVisible((o) => {
      if (
        !o.isMesh ||
        o.material.transparent ||
        o.material.isShaderMaterial ||
        o.material.alphaTest > 0.01
      )
        return
      for (let n = o; n; n = n.parent) if (n.name === 'ArrivalLeft' || n.name === 'ArrivalRight') return
      const { geometry: g, material: m } = o
      if (!shapes.has(g)) {
        const a = g.attributes.position
        const points = Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)])
        const faces = g.index ? Array.from(g.index.array) : Array.from({ length: a.count }, (_, i) => i)
        shapes.set(g, meshes.length)
        meshes.push({ points, faces })
      }
      const base = new T.Matrix4().multiplyMatrices(worldToLocal, o.matrixWorld)
      const matrix = new T.Matrix4()
      const transforms = []
      if (o.isInstancedMesh)
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, matrix)
          transforms.push(matrix.premultiply(base).toArray())
        }
      else transforms.push(base.toArray())
      batches.push({ mesh: shapes.get(g), transforms, albedo: reflectance(m, g) })
    })
    return { meshes, batches }
  })
  await writeFile(file, JSON.stringify(yard))
  console.log(yard.meshes.length, 'meshes in', yard.batches.length, 'groups')
} finally {
  await browser.close()
  await server.close()
}
