import { Euler, MathUtils, Vector3 } from 'three'
import { yardElevation } from './forecourt'
import { blocked } from './layout'

const { clamp, damp } = MathUtils
const pace = 2.1
const stepLength = 0.72 // Matches the audible footfalls.
const eyeHeight = 1.59

// The collision point stays on the floor. Motion of the mount is measured
// relative to it and never contributes distance to navigation or sound.
export function bodyCamera(reduced: boolean) {
  const eye = new Vector3()
  const stance = new Vector3()
  const direction = new Vector3()
  const orientation = new Euler(0, 0, 0, 'YXZ')
  let yaw = 0,
    tilt = 0,
    targetYaw = 0,
    targetTilt = 0
  let vx = 0,
    vz = 0,
    distance = 0,
    weight = 0,
    lean = 0

  function reset(heading = 0, pitch = 0) {
    yaw = targetYaw = heading
    tilt = targetTilt = pitch
    vx = vz = distance = weight = lean = 0
  }

  function look(dx: number, dy: number) {
    targetYaw -= dx * 0.004
    targetTilt = clamp(targetTilt - dy * 0.004, -Math.PI * 0.495, 1.33)
  }

  function advance(position: Vector3, dx: number, dz: number, dt: number) {
    const speed = pace / Math.max(1, Math.hypot(dx, dz))
    const steps = Math.max(1, Math.ceil(dt * 60))
    const h = dt / steps
    // Solve first-order drag over the frame rather than moving a fixed
    // fraction per tick. Short substeps also keep corners solid on slow GPUs.
    const response = dx || dz ? 12 : 19
    const blend = reduced ? 1 : 1 - Math.exp(-response * h)
    const coast = reduced ? 0 : blend / response
    for (let i = 0; i < steps; i++) {
      yaw = reduced ? targetYaw : damp(yaw, targetYaw, 42, h)
      tilt = reduced ? targetTilt : damp(tilt, targetTilt, 42, h)
      const s = Math.sin(yaw),
        c = Math.cos(yaw)
      const tx = speed * (dx * c + dz * s)
      const tz = speed * (dz * c - dx * s)
      let x = tx * h + (vx - tx) * coast
      let z = tz * h + (vz - tz) * coast
      vx += (tx - vx) * blend
      vz += (tz - vz) * blend
      if (x && blocked(position.x + x, position.z)) x = vx = 0
      position.x += x
      if (z && blocked(position.x, position.z + z)) z = vz = 0
      position.z += z
      const moved = Math.hypot(x, z)
      distance += moved
      if (!reduced && h > 0) {
        weight = damp(weight, moved / (h * pace), 15, h)
        const lateral = (vx * c - vz * s) / pace
        const bank = clamp((targetYaw - yaw) * 0.18, -0.012, 0.012)
        lean = damp(lean, bank - 0.006 * lateral, 13, h)
      }
    }

    // Heel strike compresses the body twice per stride. Sideways travel,
    // pitch and roll move at different phases as weight crosses between feet.
    const phase = (distance * Math.PI) / stepLength
    const sway = weight * Math.sin(phase)
    const lift = -weight * Math.cos(2 * phase)
    eye.copy(position)
    eye.x += Math.cos(yaw) * sway * 0.019
    eye.z -= Math.sin(yaw) * sway * 0.019
    eye.y = eyeHeight + 0.012 * lift + 0.002 * sway
    // The feet trail the eyes by 14 cm. Leaning forward stays within the
    // walking radius, even at the asphalt curb or close to a parked car.
    stance.copy(position)
    stance.x += Math.sin(yaw) * 0.14
    stance.z += Math.cos(yaw) * 0.14
    const leanIn = MathUtils.smootherstep(-tilt, 0.48, 1.55)
    eye.x -= Math.sin(yaw) * leanIn * 0.144
    eye.z -= Math.cos(yaw) * leanIn * 0.144
    eye.y += yardElevation(position.x, position.z) - leanIn * 0.041
    const nod = weight * (0.0019 * Math.sin(2 * phase - 0.6) - 0.004)
    const roll = lean + 0.0052 * sway
    orientation.set(tilt + nod, yaw + 0.0023 * sway, 0)
    direction.set(0, 0, -1).applyEuler(orientation)
    return { eye, stance, direction, roll, distance }
  }
  return {
    reset,
    look,
    advance,
    get yaw() {
      return yaw
    },
    get distance() {
      return distance
    },
  }
}
