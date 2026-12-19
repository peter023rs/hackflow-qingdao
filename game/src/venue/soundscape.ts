import type { PerspectiveCamera } from 'three'
import { Vector3 } from 'three'
import { tables } from './layout'
import room from './room.mp3?url'

// Anonymized, randomized short-time spectra from the room recordings.
// No source recording, intelligible speech or external audio service at runtime.
export class Soundscape {
  muted = localStorage.getItem('vault-sound') === 'off'
  private context?: AudioContext
  private master?: GainNode
  private crowd?: GainNode
  private filter?: BiquadFilterNode
  private early?: GainNode
  private noise?: AudioBuffer
  private nextClick = 0
  private nextShift = 0
  private side = 1
  private outdoors = false
  private active = false
  private tableIndex = 0
  private right = new Vector3()
  private level = 0
  private pan = 0

  private meter?: AnalyserNode
  private waveform = new Float32Array(1024)
  private opening = 0

  // Measure only dialogue, before it is mixed with footsteps and chatter.
  // A fast attack and slower release keep the jaw still between words.
  get mouth() {
    if (!this.meter || this.muted || !this.active) return undefined
    this.meter.getFloatTimeDomainData(this.waveform)
    let energy = 0
    for (const sample of this.waveform) energy += sample * sample
    const rms = Math.sqrt(energy / this.waveform.length)
    const target = Math.min(1, Math.max(0, (rms - 0.007) * 5.6))
    this.opening += (target - this.opening) * (target > this.opening ? 0.8 : 0.43)
    return this.opening
  }

  start(...voices: HTMLAudioElement[]) {
    if (this.context) {
      void this.context.resume()
      return
    }
    const c = (this.context = new AudioContext())
    const master = (this.master = c.createGain())
    master.gain.value = 0
    master.connect(c.destination)
    const meter = (this.meter = c.createAnalyser())
    meter.fftSize = this.waveform.length
    for (const voice of voices) c.createMediaElementSource(voice).connect(meter)
    meter.connect(master)
    this.crowd = c.createGain()
    this.filter = c.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = 1100
    this.crowd.connect(this.filter).connect(master)
    void fetch(room)
      .then((r) => r.arrayBuffer())
      .then((buffer) => c.decodeAudioData(buffer))
      .then((sample) => {
        for (const side of [-1, 1]) {
          const source = c.createBufferSource(),
            pan = c.createStereoPanner()
          source.buffer = sample
          source.loop = true
          source.playbackRate.value = 1 + side * 0.017
          pan.pan.value = side * 0.84
          source.connect(pan).connect(this.crowd!)
          source.start(0, side > 0 ? 0 : 7.34)
        }
      })
      .catch(() => {}) // The keyboard and movement layers work without the bed.
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1
    this.early = c.createGain()
    for (const [delay, gain] of [
      [0.028, 0.19],
      [0.051, 0.109],
      [0.105, 0.063],
    ]) {
      const echo = c.createDelay(),
        mix = c.createGain()
      echo.delayTime.value = delay
      mix.gain.value = gain
      this.early.connect(echo).connect(mix).connect(master)
    }
    this.noiseBurst(154, 0.042, 1, 0, 0, true)
  }
  private noiseBurst(
    hz: number,
    amplitude: number,
    seconds: number,
    pan: number,
    delay = 0,
    loop = false,
  ) {
    const c = this.context
    if (!c) return
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      stereo = c.createStereoPanner()
    const at = c.currentTime + delay
    source.buffer = this.noise!
    source.loop = loop
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = loop ? 0.68 : 1.25
    gain.gain.setValueAtTime(amplitude, at)
    stereo.pan.value = pan
    source.connect(filter).connect(gain).connect(stereo).connect(this.master!)
    source.start(at, Math.random() * 0.42)
    if (!loop) {
      stereo.connect(this.early!)
      gain.gain.exponentialRampToValueAtTime(0.00001, at + seconds)
      source.stop(at + seconds)
    }
  }
  private volume() {
    if (!this.context) return
    this.master!.gain.setTargetAtTime(
      this.muted || !this.active ? 0 : 0.82,
      this.context.currentTime,
      0.032,
    )
  }
  toggle() {
    this.muted = !this.muted
    localStorage.setItem('vault-sound', this.muted ? 'off' : 'on')
    this.volume()
  }
  play(active: boolean) {
    this.active = active
    this.volume()
  }
  step() {
    this.side *= -1
    this.noiseBurst(122 + Math.random() * 31, 0.38, 0.176, this.side * 0.115)
    this.noiseBurst(
      1760 + Math.random() * 370,
      this.outdoors ? 0.071 : 0.049,
      0.12,
      this.side * 0.135,
      0.021,
    )
    if (this.outdoors) this.noiseBurst(3150 + Math.random() * 460, 0.029, 0.124, this.side * 0.11, 0.054)
  }
  chair() {
    this.noiseBurst(378, 0.094, 0.52, -0.28)
    this.noiseBurst(205, 0.16, 0.27, -0.24, 0.14)
  }
  open() {
    this.noiseBurst(2440, 0.044, 0.13, 0.05)
    this.noiseBurst(620, 0.072, 0.096, 0.12, 0.068)
  }
  update(camera: PerspectiveCamera, dialogue: boolean) {
    const c = this.context
    if (!c || !this.active || this.muted) return
    const at = c.currentTime,
      { x, z } = camera.position
    this.outdoors = z > 36.46
    const hall = Math.max(0, Math.min(1, (18.5 - z) / 4.6))
    this.filter!.frequency.setTargetAtTime(410 + hall * 4070, at, 0.1)
    this.crowd!.gain.setTargetAtTime((0.016 + hall * 0.15) * (dialogue ? 0.47 : 1), at, 0.14)
    this.early!.gain.setTargetAtTime(z > 34 ? 0.04 : hall * 0.54 + 0.65, at, 0.2)
    if (at < this.nextClick || !hall) return
    if (Math.random() < 0.28) this.tableIndex = Math.floor(Math.random() * tables.length)
    const t = tables[this.tableIndex]
    const dist = Math.hypot(x - t.x, z - t.z)
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    this.pan = ((t.x - x) * this.right.x + (t.z - z) * this.right.z) / Math.max(1, dist)
    this.level = (hall * (dialogue ? 0.064 : 0.13)) / (1 + dist * 0.48)
    this.noiseBurst(1780 + Math.random() * 1480, this.level, 0.038, this.pan)
    this.noiseBurst(558, this.level * 0.7, 0.06, this.pan, 0.014)
    this.nextClick = at + 0.044 + Math.random() ** 3 * 0.41
    if (at > this.nextShift) {
      this.noiseBurst(437, this.level * 0.82, 0.44, -this.pan)
      this.nextShift = at + 3.1 + Math.random() * 5
    }
  }
}
