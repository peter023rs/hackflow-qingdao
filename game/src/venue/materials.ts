import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import reflectionUrl from './maps/canary_wharf_1k.hdr?url'
import { mesh, plane, steel, texture, type Parent } from '../geometry'

const files = import.meta.glob<string>(['./maps/*.jpg', '!./maps/park_*.jpg', './art/*.jpg'], {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})
const pending: Promise<void>[] = []
const images = new Map<string, Promise<T.Texture>>()
const loader = new T.TextureLoader()
const reflectionMap = new HDRLoader().loadAsync(reflectionUrl)
export function outdoorReflections(...materials: T.MeshStandardMaterial[]) {
  pending.push(
    reflectionMap
      .then((sky) => {
        sky.mapping = T.EquirectangularReflectionMapping
        for (const m of materials) {
          m.envMap = sky
          m.envMapIntensity = 0.62
          m.needsUpdate = true
        }
      })
      .catch(() => {
        console.warn('Using the indoor studio environment for glass')
      }),
  )
}
export function scan(name: string, repeatX = 1, repeatY = 1, normal = false, folder = 'maps') {
  const url = files['./' + folder + '/' + name + '.jpg']
  const tex = new T.Texture()
  const imageRequest = images.get(url) ?? loader.loadAsync(url)
  images.set(url, imageRequest)
  pending.push(
    imageRequest.then(
      (image) => {
        tex.image = image.image
        tex.needsUpdate = true
      },
      () => {
        const fallback = document.createElement('canvas')
        fallback.width = fallback.height = 1
        const c = fallback.getContext('2d')!
        c.fillStyle = normal ? '#8080ff' : '#8f8f8f'
        c.fillRect(0, 0, 1, 1)
        tex.image = fallback
        tex.needsUpdate = true
        console.warn('Using fallback for ' + name)
      },
    ),
  )
  if (!normal) tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 8
  return tex
}
export const surfacesReady = () => Promise.all(pending)
export const plaster = scan('white_plaster_02', 1, 1)
export const paint = steel(0xcecdca, 0.065, 0.52)
paint.userData.finish = 'enamel'
export const seam = steel(0x615f5d, 0.56, 0.38)
export const alloy = steel(0xb9b6ab, 0.82, 0.28)
export const graphite = steel(0x323237, 0.28, 0.45)
export const ceiling = steel(0x404147, 0.24, 0.77)
export const trim = steel(0x191b20, 0.45, 0.46)
export const diode = new T.MeshBasicMaterial({ color: new T.Color(5.7, 5.38, 5.14) })
export const timber = steel(0xa26743, 0.04, 0.59)
export const steelRed = steel(0x9e2119, 0.25, 0.44)
export const black = steel(0x141518, 0.03, 0.78)
export function floor(
  parent: Parent,
  x: number,
  z: number,
  w: number,
  d: number,
  name: string,
  period: number,
  level = 0,
) {
  const map = scan(name, w / period, d / period)
  const stone = name === 'terrazzo_tiles' || name === 'granite_tile_04'
  const material = new T.MeshStandardMaterial({ map, roughness: stone ? 0.47 : 0.82, metalness: 0.025 })
  material.userData.finish = name
  if (files['./maps/' + name + '_nor.jpg']) {
    material.normalMap = scan(name + '_nor', w / period, d / period, true)
    material.normalScale.setScalar(stone ? 0.22 : 0.5)
  }
  const surface = plane(parent, material, x, level, z, w, d)
  surface.rotation.x = -Math.PI / 2
  surface.userData.noShadow = true
  surface.receiveShadow = true
  return surface
}
const contact = new T.MeshBasicMaterial({
  map: texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#14101ad6')
    g.addColorStop(0.34, '#120f1854')
    g.addColorStop(1, '#100d1600')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }),
  transparent: true,
  depthWrite: false,
})
const contactQuad = new T.PlaneGeometry()
export function shadow(p: Parent, x: number, z: number, w: number, d: number) {
  const o = mesh(p, contactQuad, contact, x, 0.005, z)
  o.rotation.x = -Math.PI / 2
  o.scale.set(w, d, 1)
  return o
}
