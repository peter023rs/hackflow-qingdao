import * as T from 'three'
import type { LiveAction } from './living'
import type { StridePose } from './stride'

const { clamp, damp, smootherstep: smooth } = T.MathUtils
type Cue = Pick<LiveAction, 'gesture' | 'elapsed' | 'duration' | 'mouth'>
export type Performance = {
  gait?: StridePose
  listening?: boolean
  cue?: Cue
  look?: number
  // A scrubbed shot must give the same pose regardless of the previous frame.
  timeline?: boolean
}

const standing = { wave: 'Wave', nod: 'Nod', point: 'Point', talk: 'Talk' }
const sitting = { wave: 'SeatedWave', nod: 'SeatedNod', point: 'SeatedPoint', talk: 'SeatedTalk' }

// All clips are in place. Navcat owns the route, the gait clock owns heel strikes,
// and the voice channel owns the playhead for a spoken gesture.
export function performanceMixer(
  root: T.Object3D,
  clips: T.AnimationClip[],
  seated: boolean,
  seed: number,
) {
  const mixer = new T.AnimationMixer(root)
  const actions = new Map<string, T.AnimationAction>()
  const gestures = seated ? sitting : standing
  const cadence = 0.94 + (seed % 9) * 0.015
  const pace = seed % 3 === 0 ? 'Stroll' : 'Walk'
  let lastTime = -1,
    attention = 0,
    look = 0,
    speaking = 0,
    phrase = '',
    beat = 0

  function action(name: string) {
    const existing = actions.get(name)
    if (existing) return existing
    const clip = T.AnimationClip.findByName(clips, name)
    if (!clip) throw Error('Missing Blender action ' + name)
    const a = mixer.clipAction(clip).play()
    a.paused = true
    actions.set(name, a)
    return a
  }

  function layer(name: string, weight: number, phase: number) {
    if (weight < 0.00001) return
    const a = action(name)
    a.time = clamp(phase, 0, 1) * a.getClip().duration
    a.weight = weight
  }

  function cycle(name: string, weight: number, time: number) {
    if (weight > 0.00001) layer(name, weight, (time / action(name).getClip().duration) % 1)
  }

  function reset() {
    lastTime = -1
    attention = look = speaking = beat = 0
    phrase = ''
  }

  function pose(time: number, frame: Performance) {
    for (const a of actions.values()) a.weight = 0
    const { cue, gait, timeline } = frame
    const snap = timeline || lastTime < 0 || time < lastTime
    const dt = clamp(time - lastTime, 0, 0.15)
    lastTime = time
    const engaged = frame.listening ? 1 : 0
    attention = snap ? engaged : damp(attention, engaged, 7.5, dt)
    look = snap ? (frame.look ?? 0) : damp(look, frame.look ?? 0, 12, dt)

    // A greeting and a point only happen once. On longer lines, move to a
    // quieter explanatory beat. Never loop a nod or wave on every syllable.
    if (cue) {
      let name = gestures[cue.gesture] ?? gestures.talk
      let age = cue.elapsed
      if (!seated && name === 'Talk' && seed % 2) name = 'Explain'
      let length = action(name).getClip().duration
      if (cue.duration) length = clamp(cue.duration, length * 0.78, length * 1.14)
      if (age >= length && (cue.duration ? cue.duration > length + 0.7 : cue.mouth !== undefined)) {
        age -= length
        name = !seated && name !== 'Explain' ? 'Explain' : gestures.talk
        length = action(name).getClip().duration
      }
      phrase = name
      beat = clamp(age / length, 0, 1)
      speaking = smooth(age, 0, 0.19) * (1 - smooth(beat, 0.82, 1))
      if (cue.duration) speaking *= smooth(cue.duration - cue.elapsed, 0, 0.26)
    } else if (snap) speaking = 0
    else {
      // A player can interrupt at any time, including the apex of a wave.
      speaking = damp(speaking, 0, 12, dt)
    }
    const walk = gait?.movement ?? 0
    const pivot = (1 - walk) * Math.abs(gait?.turn ?? 0)
    const talking = speaking * (1 - walk - pivot)
    const rest = 1 - walk - pivot - talking
    const clock = time * cadence + (seed % 37) * 0.43
    cycle(seated ? 'Seated' : 'Idle', rest * (1 - attention), clock)
    cycle(seated ? 'SeatedListen' : 'Listen', rest * attention, clock)
    if (gait) {
      layer(pace, walk, gait.phase)
      layer(gait.turn > 0 ? 'TurnLeft' : 'TurnRight', pivot, gait.phase)
    }
    layer(phrase, talking, beat)
    mixer.update(0)
    return { look, attention, smile: phrase.endsWith('Wave') ? talking : talking * 0.35 }
  }
  return { pose, reset }
}
