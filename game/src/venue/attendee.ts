import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { badgeFor, makeHead, type Member } from './actor'
import { complexion } from './portrait'
import { footPlant } from './footPlant'
import { performanceMixer, type Performance } from './performance'
import model from './people/attendee.glb?url&no-inline'
import team from './team.json'

// A single Blender armature and motion library serve the entire cast. The
// existing portrait atlas, facial morphs, glasses and names stay per-person.
const template = await new GLTFLoader().loadAsync(model)
for (const clip of template.animations) {
  // Blender exports constant scales and bind positions even on rigid links.
  clip.tracks = clip.tracks.filter(
    (track) => track.name.endsWith('.quaternion') || track.name === 'Hips.position',
  )
}
const uniforms = { Shell: new T.Color('#a14560'), Skin: new T.Color('#dba382') }
function tint(mat: T.MeshStandardMaterial, swatch: T.Color, color: T.Color) {
  const result = mat.clone()
  result.color.setRGB(color.r / swatch.r, color.g / swatch.g, color.b / swatch.b)
  return result
}

export function attendee(parent: T.Object3D, member: Member, visitor?: { coat: string; en: string }) {
  const root = clone(template.scene)
  const seed = visitor ? parseInt(visitor.coat.slice(1), 16) : 13 * Object.keys(team).indexOf(member)
  const outfit = new T.Color(visitor?.coat ?? team[member].coat)
  if (visitor) outfit.lerp(new T.Color('#515963'), 0.32).multiplyScalar(0.9)
  const style = team[member]
  let shared: T.Skeleton | undefined
  root.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return
    // All material primitives share one skeleton and one bone texture per actor.
    shared ??= node.skeleton
    node.skeleton = shared
    node.boundingSphere = new T.Sphere(new T.Vector3(0, 0.88, 0), 1.23)
    const material = node.material
    switch (material.name) {
      case 'Shell':
        node.material = tint(material, uniforms.Shell, outfit)
        break
      case 'Skin':
        node.material = tint(material, uniforms.Skin, new T.Color(style.skin))
        break
      case 'Credential':
        node.material = badgeFor(visitor?.en ?? 'LocalMind')
        node.material.map.flipY = false
        break
    }
  })
  const plant = visitor ? footPlant(root) : undefined
  const mixer = performanceMixer(root, template.animations, !visitor, seed)
  const bone = root.getObjectByName('Head')!
  const { head, face } = makeHead(bone, member, false, visitor ? seed % 256 : 0)
  head.position.set(0, 0.041, -0.015)
  // A soft reflected fill keeps the eyes readable against the backlit stage.
  const skin = complexion.clone()
  skin.emissiveMap = skin.map
  skin.emissive.setHex(0xfff4ed)
  face.material = skin
  root.scale.x = (member === 'near' || member === 'aisle' ? 0.94 : 1.02) + (seed % 5) * 0.013
  if (visitor) root.scale.y = 0.965 + (seed % 11) * 0.008
  parent.add(root)

  function pose(time: number, frame: Performance) {
    const { look, attention, smile } = mixer.pose(time, frame)
    if (frame.gait) plant?.(frame.gait)
    const jaw = frame.cue?.mouth
    skin.emissiveIntensity = 0.045 + attention * 0.105
    const blink = (time + (seed % 29) * 0.27) % (3.25 + (seed % 8) * 0.29)
    const expression = face.morphTargetInfluences!
    expression[0] = jaw ?? 0
    expression[1] = 1 - T.MathUtils.smoothstep(Math.abs(blink - 0.094), 0.012, 0.09)
    expression[2] = Math.min(1, 0.08 + attention * 0.16 + smile * 0.73)
    head.rotation.set(visitor ? 0.033 * attention : 0.11 * Math.abs(look), look, 0, 'YXZ')
  }
  return { root, head, pose, reset: mixer.reset }
}
