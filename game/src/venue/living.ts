import { lang, tr } from '../ui'
import type { Member } from './actor'
import team from './team.json'
import { visitors, type Visitor, type Teammate } from './projects'
import { roles, lines } from './teams.json'
import { NpcSpeech, recording, replyAudio } from './speech'
const members = Object.keys(roles) as Teammate[]

type Gesture = 'wave' | 'talk' | 'nod' | 'point'
type Speaker = Teammate | 'visitor'
type Message = { speaker: Speaker | 'player'; line: string }
type Decision = { local: true; speech?: string; gesture: Gesture; line: string; next_speaker?: Teammate }
export type LiveAction = {
  speaker: Speaker
  gesture: Gesture
  elapsed: number
  duration?: number
  mouth?: number
}

const topics = [
  ['arrival', 'aisle'],
  ['draft', 'near'],
  ['challenge', 'window'],
  ['check', 'far'],
  ['revise', 'near'],
  ['limits', 'window'],
  ['pitch', 'aisle'],
] as const

const el = (id: string) => document.getElementById(id)!
const form = el('ask-team') as HTMLFormElement
const input = el('question') as HTMLInputElement
const recipient = el('recipient') as HTMLSelectElement
const dialogue = el('dialogue')
const pin = el('speaker-pin')
const status = el('connection')
const continueTeam = el('continue-team')

function conversation(voice: NpcSpeech, visitor?: Visitor) {
  const person = visitor ? visitors[visitor] : undefined
  const role = (id: Speaker) => (id === 'visitor' ? person![lang] : tr(roles[id].en, roles[id].zh))
  let history: Message[] = []
  const questions = new Map<Speaker, Message[]>()
  let chatting = false
  let turn = 0
  let next: Teammate | undefined
  const heard = new Set<Teammate>()
  let active: LiveAction | undefined
  let request: AbortController | undefined
  let remaining = 0
  let source: 'pending' | 'model' | 'fallback' | 'recorded' = 'pending'
  let lastMessage:
    { speaker: Speaker; line: string; script?: { cue: string; en: string; zh: string } } | undefined
  let addressed: Teammate = 'aisle'
  let answering = false

  function caption(name: string, text: string, member: Member | 'visitor') {
    dialogue.style.borderColor = member === 'visitor' ? person!.coat : team[member].coat
    dialogue.querySelector('strong')!.textContent = name
    const project = dialogue.querySelector('small')!
    project.hidden = member === 'player'
    project.textContent = person ? person.project[lang] : 'LocalMind'
    dialogue.querySelector('span')!.textContent = text
    const sourceLink = el('lin-source')
    sourceLink.hidden = !!visitor || member === 'player' || (turn < 3 && !/13|十三/.test(text))
    sourceLink.textContent = tr(
      'Draft 30%  ·  Lin (2025), p. 1  13% ↗',
      '草稿 30%  ·  Lin (2025) 第 1 页  13% ↗',
    )
  }
  function controls() {
    const script = lastMessage?.script
    const displaySource =
      source === 'recorded' && (!script || !recording(lang, script.cue)) ? 'fallback' : source
    status.dataset.source = displaySource
    status.dataset.audio = ''
    status.textContent =
      displaySource === 'recorded'
        ? tr('Recorded', '预录对白')
        : displaySource === 'model'
          ? 'Spark X2.6-4B'
          : displaySource === 'fallback'
            ? tr('Scripted fallback', '预设对白')
            : tr('Connecting locally', '连接本地模型中')
    continueTeam.hidden = !!person || !chatting || answering
    continueTeam.textContent =
      turn < topics.length ? tr('Resume discussion', '继续讨论') : tr('Open demo', '进入演示')
    recipient.hidden = !!person
    recipient.setAttribute('aria-label', tr('Ask a teammate', '选择队友'))
    members.forEach((id, i) => {
      if (!recipient.options[i]) recipient.add(new Option('', id))
      recipient.options[i].text = role(id)
    })
    input.placeholder = answering
      ? tr('Waiting for a reply…', '等待回复…')
      : person
        ? tr('Say something…', '聊两句…')
        : tr('Ask a question…', '向队友提问…')
    input.setAttribute('aria-label', tr('Question', '问题'))
    el('send').setAttribute('aria-label', tr('Send', '发送'))
    ;(el('send') as HTMLButtonElement).disabled = answering
    if (!answering && lastMessage) {
      if (script && script[lang] !== lastMessage.line) {
        lastMessage.line = script[lang]
        if (active) {
          active.elapsed = 0
          active.duration = undefined
          remaining = 4
          voice.play(recording(lang, script.cue))
        }
      }
      caption(role(lastMessage.speaker), lastMessage.line, lastMessage.speaker)
    }
  }
  function cancel() {
    voice.stop()
    request?.abort()
    request = undefined
    answering = false
    active = undefined
    pin.hidden = true
  }
  function pause() {
    addressed = recipient.value as Teammate
    cancel()
  }
  function resume() {
    controls()
    recipient.value = addressed
    if (person) {
      caption(person[lang], tr('Saying hello…', '正在打招呼…'), 'visitor')
      void speak()
    } else if (!lastMessage) {
      caption('LocalMind', tr('Joining the table…', '正在入座…'), 'aisle')
      void speak()
    } else if (turn < topics.length) {
      remaining = 3
    }
  }
  async function speak(question?: string) {
    cancel()
    const controller = new AbortController()
    request = controller
    const [topic, defaultMember] = topics[turn] ?? topics[0]
    const [en, zh] = person?.hello ?? lines[turn] ?? lines[0]
    const cue = visitor ? 'hello-' + visitor : 'team-' + turn
    // Let the speaker hand off, giving everyone the floor before repeating a role.
    const candidates = members.filter((id) => !heard.has(id))
    const speaker = visitor
      ? 'visitor'
      : question
        ? (recipient.value as Teammate)
        : ([next, defaultMember, ...candidates].find(
            (id): id is Teammate => !!id && candidates.includes(id) && lastMessage?.speaker !== id,
          ) ?? candidates[0])
    source = 'pending'
    answering = !!question
    // The table shares its scripted discussion. The player's own questions
    // stay with the addressed teammate, even after changing the recipient.
    if (question && !visitor) chatting = true
    const privateTurn = question && !visitor
    const context = (privateTurn ? (questions.get(speaker) ?? history) : history).slice()
    const language =
      question && /\p{Script=Han}/u.test(question)
        ? 'zh'
        : question && /[a-z]/i.test(question)
          ? 'en'
          : lang
    if (question) {
      context.push({ speaker: 'player', line: question })
      caption(tr('You', '你'), question, 'player')
    }
    controls()
    let result: Decision | undefined
    let recorded = false
    try {
      const response = await fetch('/mission/venue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RV': 'local' },
        body: JSON.stringify({
          ...(visitor ? { visitor } : { speaker }),
          language,
          spoken: !voice.audio.muted,
          ...(!question && (!visitor || !context.length) && recording(language, cue)
            ? { recorded: true }
            : {}),
          event: question ? 'question' : topic,
          history: context.slice(-8),
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      })
      if (response.ok) {
        const data = await response.json()
        recorded = data.recorded === true && !question
        if (
          data.local &&
          typeof data.line === 'string' &&
          (visitor || members.includes(data.next_speaker))
        )
          result = data
      }
    } catch {
      // The static rehearsal also runs without a model server.
    }
    if (request !== controller) return
    request = undefined
    answering = false
    source = result ? 'model' : recorded ? 'recorded' : 'fallback'
    const actor: Speaker = visitor || result || question ? speaker : defaultMember
    const line =
      result?.line ??
      (question ? tr('I can’t answer live right now.', '暂时无法实时回答。') : tr(en, zh))
    if (!question || result) {
      const updated = context.concat({ speaker: actor, line }).slice(-8)
      if (privateTurn) questions.set(speaker, updated)
      else history = updated
    }
    // Prefer a local take only when its words and performer match the caption.
    const script =
      !question && (visitor || actor === defaultMember) && line === tr(en, zh)
        ? { cue, en, zh }
        : undefined
    lastMessage = { speaker: actor, line, script }
    voice.play(
      (script && recording(lang, script.cue)) ?? replyAudio(result?.speech),
      result && !script
        ? { line, language, profile: (person ?? roles[actor as Teammate]).voice[language] }
        : undefined,
    )

    active = {
      speaker: actor,
      gesture:
        result?.gesture ??
        (question
          ? 'talk'
          : topic === 'arrival'
            ? 'wave'
            : topic === 'challenge'
              ? 'point'
              : topic === 'revise'
                ? 'nod'
                : 'talk'),
      elapsed: 0,
    }
    remaining = Math.max(4, Math.min(9, line.length / (language === 'zh' ? 5 : 15)))
    if (!question && actor !== 'visitor') {
      turn++
      heard.add(actor)
      if (heard.size === members.length) heard.clear()
    }
    if (!question) next = result && result.next_speaker !== actor ? result.next_speaker : undefined
    controls()
  }
  function submit() {
    if (answering || !input.value.trim()) return
    const question = input.value.trim()
    input.value = ''
    void speak(question)
  }
  function resumeDiscussion() {
    if (!chatting || request || visitor) return
    cancel()
    chatting = false
    remaining = 0
    controls()
    if (turn < topics.length) void speak()
  }
  function update(dt: number) {
    if (request || remaining <= 0) return
    const playback = voice.update(dt)
    if (source === 'model') {
      const audio = playback === 'waiting' ? 'pending' : playback
      if (status.dataset.audio !== audio) {
        status.dataset.audio = audio
        status.textContent =
          'Spark X2.6-4B' + (audio === 'pending' ? tr(' · Preparing voice', ' · 生成语音中') : '')
      }
    }
    if (playback === 'waiting') return
    if (playback === 'ended') active = undefined
    if (active) {
      // Match the visible gesture to the decoded take, including delayed live
      // speech. Captions without audio still get a complete performance.
      if (playback === 'speaking' && !voice.usingSystemVoice) {
        active.elapsed = voice.audio.currentTime
        active.duration = Number.isFinite(voice.audio.duration) ? voice.audio.duration : undefined
      } else active.elapsed += dt
    }
    remaining -= dt
    if (playback === 'speaking') remaining = Math.max(0.2, remaining)
    if (remaining <= 0) {
      active = undefined
      if (!visitor && !chatting && turn < topics.length) void speak()
    }
    return active
  }
  return {
    controls,
    resumeDiscussion,
    submit,
    update,
    pause,
    resume,
    get complete() {
      return (
        !visitor &&
        !chatting &&
        turn === topics.length &&
        !request &&
        remaining <= 0 &&
        !input.value.trim()
      )
    },
  }
}

export function livingRoom() {
  const voice = new NpcSpeech()
  const encounters = new Map<Visitor, ReturnType<typeof conversation>>()
  let localMind = conversation(voice)
  let current: ReturnType<typeof conversation> | undefined

  function open(who?: 'LocalMind' | Visitor) {
    current?.pause()
    current = undefined
    input.blur()
    input.value = ''
    pin.hidden = true
    el('conversation').hidden = !who
    status.hidden = !who
    if (!who) return
    if (who === 'LocalMind') current = localMind
    else {
      current = encounters.get(who) ?? conversation(voice, who)
      encounters.set(who, current)
    }
    current.resume()
  }
  function reset() {
    open()
    encounters.clear()
    localMind = conversation(voice)
  }
  continueTeam.onclick = () => current?.resumeDiscussion()
  form.onsubmit = (event) => {
    event.preventDefault()
    current?.submit()
  }
  function address(member: Teammate) {
    recipient.value = member
    input.focus()
  }
  return {
    controls: () => current?.controls(),
    setMuted: (muted: boolean) => voice.setMuted(muted),
    setHidden: (hidden: boolean) => voice.setHidden(hidden),
    get complete() {
      return current === localMind && localMind.complete
    },
    get speaking() {
      return voice.speaking
    },
    reset,
    open,
    audio: voice.audio,
    update(dt: number, mouth?: number) {
      const action = current?.update(dt)
      if (action)
        action.mouth = voice.usingSystemVoice ? voice.systemMouth : voice.speaking ? mouth : undefined
      return action
    },
    pin,
    address,
  }
}
