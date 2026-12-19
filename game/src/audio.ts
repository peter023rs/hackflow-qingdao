import lines from './dialogue.json'
import announcements from './announcements.json'
import { lang, caption, esc } from './ui'

const overrides = import.meta.glob<string>('./voice/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
})
type Line = keyof typeof lines
type Announcement = keyof typeof announcements
const script = { ...lines, ...announcements }
const savedVoice = localStorage.getItem('vault-voice')

export class Sound {
  private ctx?: AudioContext
  private bus?: GainNode
  private ambience?: GainNode
  private voice = new Audio()
  private timeout = 0
  private side = 1
  private current?: { line: keyof typeof script; advance?: () => void }
  private pending?: Announcement
  narrator = savedVoice === 'kokoro' || savedVoice === 'alternate' ? savedVoice : 'elevenlabs'
  intercom = localStorage.getItem('vault-intercom') !== 'off'
  private ambientOn = true
  muted = localStorage.getItem('vault-sound') === 'off'

  start() {
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    this.bus = c.createGain()
    this.bus.connect(c.destination)
    this.bus.gain.value = this.muted ? 0 : 0.84
    this.ambience = c.createGain()
    this.ambience.connect(this.bus)
    for (const pitch of [55, 82.41, 110.3, 164.67, 220.23]) {
      const osc = c.createOscillator()
      osc.frequency.value = pitch
      const gain = c.createGain()
      gain.gain.value = 3.2 / pitch
      osc.connect(gain).connect(this.ambience)
      osc.start()
    }
    this.ambient(true)
  }
  ambient(on: boolean) {
    this.ambientOn = on
    if (!this.ambience || !this.ctx) return
    const narrating = this.current && !this.voice.paused
    const gain = narrating ? 0.24 : 0.63
    this.ambience.gain.setTargetAtTime(on ? gain : 0, this.ctx.currentTime, narrating ? 0.08 : 0.34)
  }
  toggle() {
    this.muted = !this.muted
    if (this.bus) this.bus.gain.value = this.muted ? 0 : 0.84
    this.voice.muted = this.muted
    localStorage.setItem('vault-sound', this.muted ? 'off' : 'on')
  }
  get narrators() {
    const custom = Object.keys(overrides).some((path) => path.startsWith('./voice/' + lang + '-'))
    return {
      elevenlabs: custom ? (lang === 'zh' ? '自定义' : 'Custom') : lang === 'zh' ? 'Serena' : 'Aria',
      alternate: lang === 'zh' ? 'Yating Lin' : 'Sloane',
      kokoro: 'Kokoro',
    }
  }
  selectNarrator(name: string) {
    if (!Object.hasOwn(this.narrators, name)) return
    this.narrator = name
    localStorage.setItem('vault-voice', name)
    if (this.current && this.current.line in lines) this.translate()
    else if (!this.muted) this.say('welcome')
  }
  toggleIntercom() {
    this.intercom = !this.intercom
    localStorage.setItem('vault-intercom', this.intercom ? 'on' : 'off')
    if (!this.intercom) this.dismissAnnouncement()
  }
  dismissAnnouncement() {
    this.pending = undefined
    if (this.current && this.current.line in announcements) this.silence()
  }
  announce(line: Announcement) {
    if (!this.intercom || this.current?.advance || this.current?.line === line) return
    // Keep only the latest status while ARIA finishes an instruction.
    if (this.current && this.current.line in lines) this.pending = line
    else this.speak(line)
  }
  silence() {
    this.pending = undefined
    this.current = undefined
    this.voice.onplaying = this.voice.onended = this.voice.onerror = null
    this.voice.pause()
    this.ambient(this.ambientOn)
    clearTimeout(this.timeout)
    caption.replaceChildren()
  }
  translate() {
    if (!this.current) return
    const pending = this.pending
    this.speak(this.current.line, this.current.advance)
    this.pending = pending
  }
  say(line: Line, advance?: () => void) {
    this.speak(line, advance)
  }
  private speak(line: keyof typeof script, advance?: () => void) {
    this.silence()
    this.current = { line, advance }
    const vault = line in announcements
    const speaker = vault ? (lang === 'zh' ? '金库' : 'VAULT') : 'ARIA'
    caption.dataset.speaker = vault ? 'vault' : 'aria'
    caption.innerHTML = '<b>' + speaker + '</b><span>' + esc(script[line][lang]) + '</span>'
    const file = lang + '-' + line + '.mp3'
    const original = '/aria/' + file
    let track = overrides['./voice/' + file] ?? '/elevenlabs/' + file
    if (vault) track = '/elevenlabs/vault/' + file
    else if (this.narrator === 'kokoro') track = original
    else if (this.narrator === 'alternate') track = '/elevenlabs/alternate/' + file
    const voice = this.voice
    voice.muted = this.muted
    voice.volume = 0.92
    const started = performance.now()
    const finishAfter = (ms: number) => {
      clearTimeout(this.timeout)
      this.timeout = window.setTimeout(() => {
        const pending = this.pending
        this.silence()
        if (pending) this.announce(pending)
        else advance?.()
      }, ms)
    }
    // Even without audio the captions and the guided tour must keep moving.
    finishAfter(6500)
    voice.onplaying = () => {
      this.ambient(this.ambientOn)
      if (Number.isFinite(voice.duration))
        finishAfter((voice.duration - voice.currentTime) * 1000 + 2000)
    }
    voice.onended = () => {
      this.ambient(this.ambientOn)
      const readingTime = advance ? 5000 : 3500
      finishAfter(Math.max(480, readingTime - (performance.now() - started)))
    }
    const play = (url: string) => {
      voice.src = url
      void voice.play().catch(() => {}) // A blocked autoplay still leaves the caption visible.
    }
    if (!vault && track !== original) {
      voice.onerror = () => {
        voice.onerror = null
        play(original)
      }
    }
    play(track)
  }
  private tone(
    hz: number,
    end: number,
    duration: number,
    volume: number,
    delay = 0,
    pan = 0,
    type: OscillatorType = 'sine',
  ) {
    if (!this.ctx || !this.bus || this.muted) return
    const c = this.ctx,
      t = c.currentTime + delay,
      osc = c.createOscillator(),
      env = c.createGain(),
      stereo = c.createStereoPanner()
    stereo.pan.value = pan
    osc.type = type
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + duration)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(volume, t + Math.min(duration * 0.2, 0.09))
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(env).connect(stereo).connect(this.bus)
    osc.start(t)
    osc.stop(t + duration)
  }
  tap() {
    this.tone(780, 980, 0.11, 0.045)
  }
  step() {
    this.side *= -1
    this.tone(129, 33, 0.26, 0.18, 0, this.side * 0.32, 'triangle')
    this.tone(371, 112, 0.091, 0.028, 0, this.side * 0.36, 'triangle')
  }
  fail() {
    this.tone(276, 134, 0.55, 0.15, 0, 0, 'triangle')
  }
  sweep() {
    this.tone(62, 27, 1.8, 0.24)
    this.tone(96, 415, 1.15, 0.068, 0.02, -0.48, 'triangle')
    this.tone(111, 638, 1.45, 0.056, 0.23, 0.47, 'triangle')
  }
  clear(final = false) {
    const notes = final ? [110, 164.81, 220, 277.18, 329.63, 440, 659.26, 880] : [329.63, 493.88, 659.26]
    notes.forEach((n, i) =>
      this.tone(
        n,
        n,
        final ? 3.95 : 1.35,
        final ? 0.109 : 0.072,
        i * (final ? 0.38 : 0.14),
        i % 2 ? 0.34 : -0.34,
      ),
    )
    if (final) this.tone(90, 36, 4, 0.31)
  }
}
