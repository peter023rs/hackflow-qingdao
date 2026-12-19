import { Object3D, Quaternion, Vector3 } from 'three'
import type { StridePose } from './stride'

const down = new Vector3(0, -1, 0)

// Adapt the in-place Blender stride to navmesh turns and interrupted steps.
// Work in the character's frame. The reach limit comes from the bind pose.
export function footPlant(root: Object3D) {
  const pelvis = root.getObjectByName('Hips')!
  const base = root.getObjectByName('Root')!
  const legs = (['left', 'right'] as const).map((side) => {
    const suffix = side === 'left' ? '_L' : '_R'
    const thigh = root.getObjectByName('Thigh' + suffix)!
    const shin = root.getObjectByName('Shin' + suffix)!
    const foot = root.getObjectByName('Foot' + suffix)!
    const upper = shin.position.length(),
      lower = foot.position.length()
    return {
      side,
      thigh,
      shin,
      foot,
      upper,
      lower,
      thighBind: thigh.getWorldQuaternion(new Quaternion()),
      shinBind: shin.getWorldQuaternion(new Quaternion()),
      footBind: foot.getWorldQuaternion(new Quaternion()),
      offset: new Vector3(),
      target: new Vector3(),
    }
  })
  const inverse = new Quaternion(),
    upperPose = new Quaternion(),
    lowerPose = new Quaternion(),
    knee = new Vector3(),
    line = new Vector3(),
    pole = new Vector3()

  return (pose: StridePose) => {
    inverse.copy(root.quaternion).invert()
    base.position.y = 0
    for (const leg of legs) {
      const { offset, target, thigh, side, upper, lower } = leg
      offset.copy(thigh.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      target.copy(pose.feet[side].position).sub(root.position).applyQuaternion(inverse)
      target.x /= root.scale.x
      const planar = (target.x - offset.x) ** 2 + (target.z - offset.z) ** 2
      const reach = Math.sqrt(Math.max(0, (upper + lower - 0.003) ** 2 - planar))
      // Lower both hips together before the supporting knee can lock.
      base.position.y = Math.min(base.position.y, target.y + reach - offset.y)
    }
    for (const leg of legs) {
      const { target, offset, side, upper, lower, thigh, shin, foot } = leg
      offset.y += base.position.y
      const length = line.subVectors(target, offset).length()
      line.normalize()
      const along = (upper * upper - lower * lower + length * length) / (2 * length)
      pole.set(side === 'left' ? -0.09 : 0.09, 0, -1)
      pole.addScaledVector(line, -line.dot(pole)).normalize()
      knee
        .copy(line)
        .multiplyScalar(along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)))
      line.multiplyScalar(length).sub(knee)
      upperPose.setFromUnitVectors(down, knee.normalize()).multiply(leg.thighBind)
      lowerPose.setFromUnitVectors(down, line.normalize()).multiply(leg.shinBind)
      thigh.quaternion.copy(pelvis.quaternion).invert().multiply(upperPose)
      shin.quaternion.copy(upperPose).invert().multiply(lowerPose)
      foot.quaternion
        .copy(lowerPose)
        .invert()
        .multiply(inverse)
        .multiply(pose.feet[side].rotation)
        .multiply(leg.footBind)
    }
  }
}
