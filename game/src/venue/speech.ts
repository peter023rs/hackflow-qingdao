const takes = import.meta.glob<string>(['./voices/*.mp3', './cast/*.mp3'], {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})

export function recording(language: 'en' | 'zh', cue: string) {
  const file = language + '-' + cue + '.mp3'
  return takes['./voices/' + file] ?? takes['./cast/' + file]
}

// Only the local server can issue a token for an approved, generated line.
// Never treat a model response as an audio URL or send chat text for playback.
export function replyAudio(token: unknown) {
  if (typeof token === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(token))
    return '/mission/venue-speech/' + token
}

type Utterance = { line: string; language: 'en' | 'zh'; profile: number }
type Take = { url?: string; reply?: Utterance; lastTime: number; stalled: number }

// One shared channel keeps the table, visitors and their replies mutually exclusive.
export class NpcSpeech {
  readonly audio = new Audio()
  private hidden = document.hidden
  private current?: Take
  private system?: SpeechSynthesisUtterance
  private started = false
  private word = 0

  get usingSystemVoice() {
    return !!this.system
  }

  get systemMouth() {
    return this.started ? Math.max(0, 1 - (performance.now() - this.word) / 175) * 0.72 : 0
  }

  get speaking() {
    if (this.system) return this.started && !this.hidden
    return !!this.current && !this.audio.paused && !this.audio.ended && this.audio.currentTime > 0
  }

  setMuted(muted: boolean) {
    this.audio.muted = muted
    if (muted) this.stop()
  }

  setHidden(hidden: boolean) {
    this.hidden = hidden
    if (this.system) {
      if (hidden) speechSynthesis.pause()
      else speechSynthesis.resume()
    } else if (hidden) this.audio.pause()
    else if (this.current && !this.audio.ended) this.start(this.current)
  }

  stop() {
    this.current = undefined
    if (this.system) {
      this.system = undefined
      this.started = false
      speechSynthesis.cancel()
      if (speechSynthesis.paused) speechSynthesis.resume()
    }
    if (this.audio.hasAttribute('src')) {
      this.audio.pause()
      this.audio.removeAttribute('src')
      this.audio.load()
    }
  }

  play(url?: string, reply?: Utterance) {
    this.stop()
    if ((!url && !reply) || this.audio.muted) return
    this.current = { url, reply, lastTime: 0, stalled: 0 }
    if (!this.hidden) this.start(this.current)
  }

  private start(take: Take) {
    if (!take.url) return this.localVoice(take)
    if (!this.audio.hasAttribute('src')) this.audio.src = take.url
    void this.audio.play().catch(() => {
      // A subsequent pause/load can reject an earlier play promise.
      if (this.current === take && !this.hidden && !this.system) this.localVoice(take)
    })
  }

  // If a voice pack is missing or an audio request fails, use only an installed
  // device voice. Never allow the browser to pick a remote synthesis service.
  private localVoice(take: Take) {
    this.stop()
    if (!take.reply || this.audio.muted || !('speechSynthesis' in window)) return
    const { line, language, profile } = take.reply
    const voices = speechSynthesis
      .getVoices()
      .filter((v) => v.localService && v.lang.toLowerCase().startsWith(language))
    const voice =
      voices.find(
        (v) => v.name === (language === 'zh' ? 'Tingting' : profile >= 58 ? 'Daniel' : 'Samantha'),
      ) ?? voices[0]
    if (!voice) return
    const utterance = new SpeechSynthesisUtterance(line)
    this.current = take
    this.system = utterance
    take.stalled = 0
    utterance.lang = voice.lang
    utterance.voice = voice
    utterance.onstart = () => {
      if (this.system === utterance) {
        this.started = true
        this.word = performance.now()
      }
    }
    utterance.onboundary = () => {
      if (this.system === utterance) this.word = performance.now()
    }
    utterance.onend = utterance.onerror = () => {
      if (this.system !== utterance) return
      this.system = undefined
      this.started = false
      this.current = undefined
    }
    speechSynthesis.speak(utterance)
  }

  update(dt: number) {
    const take = this.current
    if (!take) return 'silent'
    if (this.hidden) return 'waiting'
    if (this.system) {
      take.stalled += dt
      if (take.stalled > (this.started ? 30 : 3)) {
        this.stop()
        return 'silent'
      }
      return this.started ? 'speaking' : 'waiting'
    }
    if (this.audio.ended) return 'ended'
    take.stalled = this.audio.currentTime === take.lastTime ? take.stalled + dt : 0
    take.lastTime = this.audio.currentTime
    if (this.audio.error || take.stalled > (take.reply ? 15 : 6)) {
      // Do not repeat spoken words after an interruption halfway through a take.
      if (!take.lastTime) this.localVoice(take)
      else this.stop()
      return this.system ? 'waiting' : 'silent'
    }
    return this.speaking ? 'speaking' : 'waiting'
  }
}
