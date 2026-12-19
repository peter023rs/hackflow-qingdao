import { MathUtils, Quaternion, Vector3 } from 'three'
import { GaitController } from '../vendor/three-procedural-locomotion/GaitController'
import {
  createFootTarget,
  evaluateSwing,
  type Side,
} from '../vendor/three-procedural-locomotion/FootTarget'
import { gaitDefaults } from '../vendor/three-procedural-locomotion/config'

const up = new Vector3(0, 1, 0),
  across = new Vector3(1, 0, 0)
const sides = ['left', 'right'] as const
const { clamp, damp, smootherstep } = MathUtils
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ankle = 0.09

// Navcat owns translation. Keep the support foot in world space while the
// other foot aims for the middle of its next stance, including during turns.
export function createStride(cadence = 1) {
  const gait = new GaitController({
    ...gaitDefaults,
    stepLength: 0.63,
    stepFrequency: 2.08,
    minStepFrequency: 1.84,
  })
  gait.frequencyScale = cadence
  const feet = { left: createFootTarget('left'), right: createFootTarget('right') }
  const pose = {
    feet,
    heading: 0,
    look: 0,
    phase: 0,
    movement: 0,
    turn: 0,
    swing: 0,
    sway: 0,
    height: 0.91,
    lean: 0,
  }
  const position = new Vector3(),
    velocity = new Vector3()
  const orientation = new Quaternion(),
    pitch = new Quaternion()
  const target = new Vector3(),
    pivot = new Vector3(),
    offset = new Vector3()
  const sign = (side: Side) => (side === 'left' ? -1 : 1)
  function home(side: Side, heading: number) {
    orientation.setFromAxisAngle(up, heading)
    return target
      .set(sign(side) * 0.098, ankle, 0)
      .applyQuaternion(orientation)
      .add(position)
  }
  function reset(at: Vector3, heading: number) {
    gait.reset()
    if (cadence < 1) gait.phase += 0.5
    position.copy(at)
    velocity.set(0, 0, 0)
    Object.assign(pose, {
      heading,
      look: 0,
      phase: gait.phase,
      movement: 0,
      turn: 0,
      swing: 0,
      sway: 0,
      height: 0.91,
      lean: 0,
    })
    for (const side of sides) {
      const f = feet[side]
      f.phase = 'PLANTED'
      f.planted.copy(home(side, heading))
      f.plantedRotation.copy(orientation)
      f.position.copy(f.planted)
      f.rotation.copy(orientation)
    }
  }
  // Rotate about the actual heel or toe contact, not the ankle center.
  function roll(side: Side, radians: number) {
    const f = feet[side]
    pivot.set(0, -ankle, radians < 0 ? -0.157 : 0.079)
    f.rotation.copy(f.plantedRotation).multiply(pitch.setFromAxisAngle(across, radians))
    f.position
      .copy(f.planted)
      .add(offset.copy(pivot).applyQuaternion(f.plantedRotation))
      .sub(offset.copy(pivot).applyQuaternion(f.rotation))
  }
  function advance(at: Vector3, dt: number, facing?: number) {
    if (dt <= 0) return pose
    const raw = offset.subVectors(at, position).divideScalar(dt).clampLength(0, 1.6)
    velocity.lerp(raw, 1 - Math.exp(-20 * dt))
    position.copy(at)
    const speed = velocity.length()
    const direction = facing ?? (speed > 0.075 ? Math.atan2(-velocity.x, -velocity.z) : pose.heading)
    const delta = angle(direction - pose.heading)
    const rate = clamp(delta * 5, -2.5, 2.5)
    pose.heading += rate * dt
    pose.look = damp(pose.look, clamp(delta * 0.7, -0.68, 0.68), 12, dt)
    const moving = speed > 0.045 || Math.abs(delta) > 0.065
    const unsettled = sides.some((side) => {
      const f = feet[side]
      return (
        f.planted.distanceTo(home(side, pose.heading)) > 0.115 ||
        f.plantedRotation.angleTo(orientation) > 0.27
      )
    })
    if (moving || unsettled) gait.mode = 'walk'
    else if (gait.doubleSupport()) gait.mode = 'idle'
    // After a pivot the agent can accelerate faster than the last footfall
    // anticipated. Release that trailing foot early, without dragging the sole.
    let catchUp = 0
    for (const side of sides) {
      const phase = gait.footPhase(side)
      if (phase >= gait.duty[side]) continue
      const delta = offset.subVectors(home(side, pose.heading), feet[side].planted)
      const behind = delta.dot(velocity) / Math.max(0.1, speed)
      const expected = (phase - 0.24) * 2 * gait.config.stepLength
      catchUp = Math.max(
        catchUp,
        smootherstep(behind - expected, 0.035, 0.34) * smootherstep(behind, 0.09, 0.29),
      )
    }
    for (const event of gait.update(dt * (1 + 0.65 * catchUp), speed, rate)) {
      const f = feet[event.side],
        swing = f.swing
      if (event.type === 'liftoff') {
        swing.start.copy(f.position)
        swing.startRotation.copy(f.rotation)
        swing.startTangent.copy(velocity).multiplyScalar(0.25)
        swing.startTangent.y = 0.065
        swing.height = 0.036 + 0.022 * speed
      } else {
        f.planted.copy(swing.landing)
        f.plantedRotation.copy(swing.landingRotation)
      }
    }
    pose.phase = gait.phase
    pose.movement = damp(pose.movement, smootherstep(speed, 0.035, 0.94), 10, dt)
    pose.turn = damp(pose.turn, clamp(rate / 2.2, -1, 1), 10, dt)
    const weight = gait.supportWeight('right') - 0.5
    pose.sway = damp(pose.sway, weight * 0.066, 10, dt)
    let hips = 0.912
    for (const side of sides) {
      const f = feet[side]
      f.phase = gait.footState(side)
      const t = gait.stateProgress(side)
      if (f.phase === 'SWING') {
        const swing = f.swing
        const untilContact = ((1 - t) * (1 - gait.duty[side])) / gait.frequency
        const lead =
          untilContact + Math.min(0.32 / Math.max(0.1, speed), (0.5 * gait.duty[side]) / gait.frequency)
        const heading = pose.heading + clamp(rate * lead, -Math.abs(delta), Math.abs(delta))
        home(side, heading).addScaledVector(velocity, lead)
        const follow = t < 0.13 ? 1 : 1 - Math.exp(-dt * 27 * (1 - smootherstep(t, 0.55, 0.93)))
        swing.landing.lerp(target, follow)
        swing.landingRotation.slerp(orientation, follow)
        swing.heelStrike = 0.16 * Math.min(speed, 1)
        swing.endRotation
          .copy(swing.landingRotation)
          .multiply(pitch.setFromAxisAngle(across, swing.heelStrike))
        // Match the heel pivot at touchdown in all three axes.
        pivot.set(0, -ankle, 0.079)
        swing.end
          .copy(swing.landing)
          .add(offset.copy(pivot).applyQuaternion(swing.landingRotation))
          .sub(offset.copy(pivot).applyQuaternion(swing.endRotation))
        evaluateSwing(swing, t, swing.height, f.position, f.rotation)
      } else if (f.phase === 'LIFT') {
        roll(side, -0.46 * Math.min(speed, 1) * t * t)
      } else if (f.phase === 'PLANT') {
        roll(side, f.swing.heelStrike * (1 - smootherstep(t, 0, 1)))
      } else roll(side, 0)
      home(side, pose.heading)
      target.add(offset.set(pose.sway - 0.006 * sign(side), 0, 0).applyQuaternion(orientation))
      const planar = (f.position.x - target.x) ** 2 + (f.position.z - target.z) ** 2
      hips = Math.min(hips, f.position.y + Math.sqrt(Math.max(0, 0.837 ** 2 - planar)))
    }
    const effort = Math.min(1, speed / 1.25)
    // Damp the rise but lower the pelvis before the supporting knee locks.
    const desiredHeight = hips - 0.009 * effort * Math.cos(4 * Math.PI * gait.phase)
    pose.height = Math.max(0.815, Math.min(hips, damp(pose.height, desiredHeight, 19, dt)))
    pose.swing = damp(pose.swing, -Math.cos(2 * Math.PI * (gait.phase - 0.035)) * effort, 17, dt)
    pose.lean = damp(pose.lean, effort * 0.065, 6, dt)
    return pose
  }
  return { pose, reset, advance }
}
export type StridePose = ReturnType<typeof createStride>['pose']
