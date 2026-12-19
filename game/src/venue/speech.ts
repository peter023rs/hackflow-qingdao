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

// One shared channel keeps the table, visitors and their replies mutually exclusive.
export class NpcSpeech {
  readonly audio = new Audio()
  private hidden = document.hidden
  private current?: { url: string; lastTime: number; stalled: number }

  get speaking() {
    return !!this.current && !this.audio.paused && !this.audio.ended && this.audio.currentTime > 0
  }

  setMuted(muted: boolean) {
    this.audio.muted = muted
    if (muted) this.stop()
  }

  setHidden(hidden: boolean) {
    this.hidden = hidden
    if (hidden) this.audio.pause()
    else if (this.current && !this.audio.ended) this.start()
  }

  stop() {
    if (!this.current) return
    this.current = undefined
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
  }

  play(url?: string) {
    this.stop()
    if (!url || this.audio.muted) return
    this.current = { url, lastTime: 0, stalled: 0 }
    if (!this.hidden) this.start()
  }

  private start() {
    const take = this.current!
    if (!this.audio.hasAttribute('src')) this.audio.src = take.url
    void this.audio.play().catch(() => {
      // Autoplay may be blocked, and pause/load can reject an earlier play().
      if (this.current === take && !this.hidden) this.stop()
    })
  }

  // A slow or undecodable clip must never block the next turn indefinitely.
  update(dt: number) {
    const take = this.current
    if (!take) return 'silent'
    if (this.audio.ended) return 'ended'
    if (this.hidden) return 'waiting'
    take.stalled = this.audio.currentTime === take.lastTime ? take.stalled + dt : 0
    take.lastTime = this.audio.currentTime
    if (this.audio.error || take.stalled > 6) {
      this.stop()
      return 'silent'
    }
    return this.speaking ? 'speaking' : 'waiting'
  }
}
