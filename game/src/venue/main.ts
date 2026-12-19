import './venue.css'
import { booth, visitJudge } from './judge'
import { cycleLighting, day, lightingMode, night, skyReady, updateDaylight } from './daylight'
import { openProgram } from './program'
import { surfacesReady } from './materials'
import { recording } from './speech'
import { Soundscape } from './soundscape'
import { changeLanguage, icon, lang, tr } from '../ui'
import type { Member } from './actor'
import { arrival, createVenue, duration } from './scene'
import { visitors, type Visitor } from './projects'
import { livingRoom } from './living'
import lines from './lines.json'
import team from './team.json'

const clips = import.meta.glob<string>('./voices/*.{mp3,m4a,wav}', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})
const byId = (id: string) => document.getElementById(id)!
const canvas = byId('venue') as HTMLCanvasElement,
  timeline = byId('timeline') as HTMLInputElement
const speech = byId('speech'),
  stick = byId('stick'),
  loading = byId('loading')
const footer = document.querySelector('footer')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const sound = new Soundscape(),
  voice = new Audio()
const keys = new Set<string>()
const cast = Object.keys(lines) as Member[]
const living = livingRoom()
living.setMuted(sound.muted)
let outdoors = false
let seated = false
let nearby: Visitor | undefined
let chatting: Visitor | undefined
const talk = byId('talk')
let mode: 'live' | 'title' | 'tour' | 'walk' | 'laptop' = 'title'
let paused = false,
  lit = true,
  near = false,
  hidden = false
let time = 0,
  playhead = 0,
  step = 0,
  last = 0,
  noticeTimer = 0
let speaker: Member | undefined
let pointer: { x: number; y: number } | undefined
let stickX = 0,
  stickY = 0

function load() {
  try {
    return createVenue(canvas)
  } catch (error) {
    loading.innerHTML =
      '<p>' +
      tr('Enable WebGL 2 and reload.', '请启用 WebGL 2 并重新加载。') +
      ' <a href="/?from=venue">ResearchVault</a></p>'
    throw error
  }
}
const scene = load()
const program = byId('program') as HTMLDialogElement
const daylight = byId('daylight')
const lightText = daylight.querySelector('span')!
let minute = -1
function showDaylight(force = false) {
  const next = updateDaylight(time)
  if (!force && next === minute) return
  minute = next
  const clock = [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':')
  const names = {
    auto: tr('Auto', '自动') + ' · ' + clock,
    golden: tr('Golden hour', '金色时刻'),
    conference: tr('Conference', '会场灯光'),
    afterlight: tr('Afterlight', '余晖'),
  }
  lightText.textContent = names[lightingMode]
  label('daylight', tr('Lighting', '灯光') + ' · ' + names[lightingMode] + ' (L)')
  daylight.classList.toggle('moon', night.value > 0.5)
  if (lightingMode === 'auto') daylight.dataset.clock = clock
  else delete daylight.dataset.clock
  document.body.style.setProperty('--day', (day.value * 100).toFixed(1) + '%')
  document.body.style.setProperty('--night', (night.value * 100).toFixed(1) + '%')
}
function showProgram() {
  if (chatting || seated || mode === 'laptop') return
  if (mode === 'tour' && !paused) pause()
  release()
  openProgram(() => draw(0))
}
let boothStart = 0
let replying = false
function showJudge() {
  if (seated || chatting || mode === 'tour' || mode === 'laptop') return
  release()
  boothStart = time
  replying = false
  visitJudge(() => {
    replying = true
    boothStart = time
    draw(0)
  })
  draw(0)
}
byId('judge-title-action').onclick = byId('judge-access').onclick = showJudge
booth.onclose = () => {
  last = performance.now()
  draw(0)
}
byId('book').onclick = showProgram
program.onclose = () => {
  last = performance.now()
  draw(0)
}
function label(id: string, name: string) {
  byId(id).setAttribute('aria-label', name)
  byId(id).title = name
}
function controls() {
  sound.play(mode !== 'title' && !paused && !document.hidden)
  document.body.dataset.mode = mode
  byId('title').hidden = mode !== 'title'
  byId('manual').hidden = !!chatting || (mode !== 'walk' && mode !== 'live')
  byId('living').hidden = mode !== 'live' && !chatting
  byId('leave').hidden = !!chatting
  byId('leave').textContent = tr('Exit venue', '退出会场')
  byId('goodbye').hidden = !chatting
  byId('goodbye').textContent = tr('Keep walking', '继续探索')
  talk.hidden = !nearby || !!chatting || seated || hidden
  if (nearby)
    talk.textContent =
      tr('Talk to ', '交谈 · ') +
      visitors[nearby][lang] +
      (matchMedia('(pointer: coarse)').matches ? '' : '  ·  T')
  document.body.classList.toggle('seated', seated)
  if (mode === 'live' || chatting) living.controls()
  byId('demo').hidden = mode === 'tour' || mode === 'laptop'
  byId('demo').textContent = chatting
    ? tr('End chat & start demo', '结束交谈，开始演示')
    : tr('Skip to demo', '跳至演示')
  footer.hidden = mode !== 'tour'
  document.body.classList.toggle('clean', hidden && mode !== 'title')
  document.body.classList.toggle('paused', paused)
  const setting =
    scene.quality === 'native'
      ? tr('Native', '原生')
      : scene.quality === 'low'
        ? tr('Low', '低')
        : tr('High', '高')
  label(
    'quality',
    tr('Graphics', '画质') + ' · ' + setting + ' · ' + canvas.width + ' × ' + canvas.height + ' (Q)',
  )
  byId('quality').innerHTML = icon('settings')
  byId('location').hidden = mode !== 'walk' || near
  byId('location').textContent = outdoors
    ? tr('Hall entrance', '主会场入口')
    : tr('Start outside', '从楼外出发')
  byId('language').textContent = tr('中文', 'EN')
  byId('sound').innerHTML = icon(sound.muted ? 'muted' : 'volume')
  label('sound', tr(sound.muted ? 'Unmute' : 'Mute', sound.muted ? '打开声音' : '静音') + ' (M)')
  showDaylight(true)
  byId('book').hidden = !!chatting || seated
  label('book', tr('Teams and slides', '参赛队伍与幻灯片') + ' (B)')
  byId('book').querySelector('span')!.textContent = tr('Teams', '队伍')
  label('light', tr('Bounced light', '反弹光') + ' (G)')
  byId('light').setAttribute('aria-pressed', String(lit))
  label('fullscreen', tr('Full screen', '全屏') + ' (F)')
  byId('place').textContent = tr('HackFlows S1   /   Qingdao', 'HackFlows S1   /   青岛')
  byId('play').querySelector('span')!.textContent = tr('Play intro', '播放开场')
  byId('live').querySelector('span')!.textContent = tr('Living venue', '互动会场')
  byId('judge-title-action').textContent = tr('AStudio judge', 'AStudio 模拟评委')
  byId('judge-access').hidden = !!chatting || seated || (mode !== 'walk' && mode !== 'live')
  byId('judge-access').textContent = tr('AStudio judge  ·  J', 'AStudio 模拟评委  ·  J')
  byId('walk').textContent = tr('Walk in', '自由探索')
  byId('assist').textContent = tr('Play route', '自动引导')
  byId('sit').textContent = tr('Sit down  ·  E', '入座  ·  E')
  byId('sit').hidden = !near || mode === 'live'
  if (mode === 'live') {
    byId('assist').textContent = seated
      ? tr('Walk around', '起身走走')
      : tr('Join LocalMind  ·  E', '加入 LocalMind  ·  E')
  }
  stick.hidden = seated || !matchMedia('(pointer: coarse)').matches
  byId('hint').textContent = near
    ? 'LocalMind'
    : stick.hidden
      ? tr('Find LocalMind  /  WASD to walk, drag to look', '寻找 LocalMind  /  WASD 移动，拖动转向')
      : tr('Find LocalMind  /  Swipe to look', '寻找 LocalMind  /  滑动转向')
  if (mode === 'live' && !seated) {
    byId('hint').textContent = stick.hidden
      ? tr('WASD to walk · T to talk to someone nearby', 'WASD 移动 · 按 T 与附近的人交谈')
      : tr('Tap a passerby to chat', '轻点附近的路人交谈')
    if (!stick.hidden) byId('assist').textContent = tr('Join LocalMind', '加入 LocalMind')
  }
  byId('pause').innerHTML = icon(paused ? 'play' : 'pause')
  label('pause', tr(paused ? 'Resume' : 'Pause', paused ? '继续' : '暂停') + ' (Space)')
  byId('restart').textContent = tr('Restart', '重播')
  byId('skip').textContent = tr('Skip to demo', '跳至演示')
  label('timeline', tr('Intro timeline', '开场进度'))
  timeline.max = String(duration)
  timeline.min = String(joined ? arrival : 0)
  timeline.value = String(playhead)
}
function announce(text: string) {
  clearTimeout(noticeTimer)
  byId('notice').textContent = text
  noticeTimer = window.setTimeout(() => (byId('notice').textContent = ''), 1600)
}

function line(sync = false) {
  const active =
    mode === 'tour'
      ? cast.find((id) => playhead >= lines[id].at && playhead < lines[id].at + 2.8)
      : undefined
  if (speaker === active && !sync) return
  voice.pause()
  speech.textContent = ''
  speaker = active
  if (!active) return
  speech.textContent = lines[active][lang]
  speech.style.borderColor = team[active].coat
  const file = Object.keys(clips).find((path) =>
    path.startsWith('./voices/' + lang + '-' + active + '.'),
  )
  const url = file ? clips[file] : recording(lang, active)
  if (!url) return
  if (voice.getAttribute('src') !== url) voice.src = url
  voice.currentTime = Math.max(0, playhead - lines[active].at)
  voice.muted = sound.muted
  if (!paused) void voice.play().catch(() => {}) // Captions stay on time if the clip cannot play.
}
function release() {
  if (document.pointerLockElement === canvas) document.exitPointerLock()
  keys.clear()
  stickX = stickY = 0
  stick.firstElementChild!.removeAttribute('style')
  pointer = undefined
}
let joined = false
function enter(next: typeof mode, fromWalk = false, outside = false) {
  release()
  living.reset()
  nearby = undefined
  chatting = undefined
  seated = false
  joined = fromWalk
  outdoors = outside
  mode = next
  // The open house route is empty. The guided and interactive routes retain the cast.
  scene.setPeople(next === 'live' || next === 'tour' || next === 'laptop')
  paused = hidden = near = false
  step = 0
  playhead = fromWalk ? arrival : 0
  if (fromWalk) scene.join()
  else scene.reset()
  if (outside) scene.street()
  if (next === 'live') scene.shuffle()
  if (next === 'live') scene.stand()
  if (next === 'tour' || next === 'walk' || next === 'live') {
    sound.start(voice, living.audio)
  }
  line(true)
  controls()
  draw(0)
}
// All entry paths end on the same laptop frame. The research workspace handles the case.
let opening = false
function openWorkspace() {
  if (opening) return
  opening = true
  sound.play(false)
  voice.pause()
  living.reset()
  requestAnimationFrame(() => location.replace('/?from=venue'))
}
function laptop() {
  if (opening || mode === 'laptop') return
  enter('laptop')
}
function pause() {
  if (mode !== 'tour') return
  paused = !paused
  hidden = false
  controls()
  line(true)
}
function draw(dt: number) {
  if (booth.open)
    return scene.booth(reduced ? boothStart : time, reduced ? 3 : time - boothStart, replying)
  if (mode === 'title') scene.title(reduced ? 0 : time)
  else if (mode === 'laptop') {
    playhead = Math.min(1, playhead + dt / (reduced ? 0.12 : 1.85))
    scene.table(time, undefined, playhead)
    if (playhead === 1) openWorkspace()
  } else if (seated) {
    const point = scene.table(time, living.update(dt, sound.mouth))
    if (living.complete) return laptop()
    living.pin.hidden = !point
    if (point) {
      living.pin.style.left = point.x + '%'
      living.pin.style.top = point.y + '%'
    }
  } else if (mode === 'walk' || mode === 'live') {
    const down = (key: string) => Number(keys.has(key))
    scene.look((down('ArrowRight') - down('ArrowLeft')) * dt * 380, 0)
    const result = scene.walk(
      down('KeyD') - down('KeyA') + stickX,
      down('KeyS') - down('KeyW') + down('ArrowDown') - down('ArrowUp') + stickY,
      dt,
      time,
      chatting,
      chatting ? living.update(dt, sound.mouth) : undefined,
    )
    if (result.nearby) {
      const { x, y } = result.nearby
      // Move beside the head when there is no space above it under the toolbar.
      const side = (y * innerHeight) / 100 < 148 ? (x > 50 ? -1 : 1) : 0
      talk.dataset.side = String(side)
      talk.style.left = 'clamp(84px, ' + ((x * innerWidth) / 100 + side * 140) + 'px, 100% - 84px)'
      talk.style.top = side ? '184px' : 'min(' + y + '%, 78%)'
    }
    if (near !== result.near || nearby !== result.nearby?.id) {
      nearby = result.nearby?.id
      near = result.near
      controls()
    }
    footstep(result.distance, dt)
  } else {
    const previous = playhead
    playhead = Math.min(duration, playhead + dt)
    timeline.value = String(playhead)
    line()
    const mouth = voice.ended ? 0 : voice.paused ? undefined : sound.mouth
    const distance = scene.tour(playhead, playhead, speaker, mouth)
    if (playhead < 12.15) footstep(distance, dt)
    if (dt > 0 && previous < 13.4 && playhead >= 13.4) sound.chair()
    if (dt > 0 && previous < 17.94 && playhead >= 17.94) sound.open()
    if (dt > 0 && playhead === duration) openWorkspace()
  }
}
function footstep(distance: number, dt: number) {
  const n = Math.floor(distance / 0.72)
  if (dt > 0 && n > step) sound.step()
  step = n
}
function tick() {
  // A queued frame can predate the last load or visibility change.
  // Sample the same clock used when resuming so time never runs backward.
  const now = performance.now()
  const dt = Math.min(0.15, (now - last) / 1000)
  last = now
  if (
    !program.open &&
    !paused &&
    !opening &&
    !((mode === 'title' || booth.open) && reduced && lightingMode !== 'auto') &&
    !document.hidden
  ) {
    time += dt
    if (lightingMode === 'auto') showDaylight()
    draw(dt)
    sound.update(scene.camera, !!speaker || living.speaking)
  }
  requestAnimationFrame(tick)
}
function toggleDaylight() {
  cycleLighting()
  controls()
  draw(0)
  announce(lightText.textContent!)
}
daylight.onclick = toggleDaylight
function toggleLight() {
  lit = !lit
  scene.bounce(lit)
  controls()
  draw(0)
  announce(lit ? tr('Bounced light on', '反弹光已开启') : tr('Bounced light off', '反弹光已关闭'))
}
function toggleSound() {
  sound.toggle()
  living.setMuted(sound.muted)
  voice.muted = sound.muted
  controls()
}
function full() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.().catch(() => {})
}
function cycleQuality() {
  const quality = scene.quality === 'high' ? 'native' : scene.quality === 'native' ? 'low' : 'high'
  scene.setQuality(quality)
  controls()
  draw(0)
  announce(byId('quality').title)
}
byId('quality').onclick = cycleQuality
byId('location').onclick = () => {
  release()
  outdoors = !outdoors
  step = 0
  scene.reset()
  if (outdoors) scene.street()
  controls()
  draw(0)
}
byId('fullscreen').hidden = !document.fullscreenEnabled
byId('fullscreen').onclick = full
byId('light').onclick = toggleLight
byId('sound').onclick = toggleSound
byId('language').onclick = () => {
  changeLanguage(lang === 'en' ? 'zh' : 'en')
  controls()
  line(true)
}
byId('walk').onclick = () => enter('walk')
byId('live').onclick = () => enter('live')
byId('leave').onclick = () => enter('title')
function chat(visitor?: Visitor) {
  release()
  hidden = false
  chatting = visitor
  nearby = undefined
  living.open(visitor)
  controls()
  draw(0)
}
talk.onclick = () => {
  if (nearby) chat(nearby)
}
byId('goodbye').onclick = () => {
  if (chatting) scene.dismissVisitor(chatting)
  chat()
}
function changeSeat() {
  if (mode !== 'live') return
  release()
  seated = !seated
  nearby = undefined
  if (!seated) scene.stand()
  living.open(seated ? 'LocalMind' : undefined)
  controls()
  draw(0)
}
byId('assist').onclick = () => (mode === 'live' ? changeSeat() : enter('tour'))
byId('restart').onclick = byId('play').onclick = () => enter('tour')
byId('sit').onclick = () => enter('tour', true)
byId('skip').onclick = byId('demo').onclick = laptop
byId('pause').onclick = pause
timeline.oninput = () => {
  playhead = timeline.valueAsNumber
  if (!paused) pause()
  draw(0)
  line(true)
}
let tap: { x: number; y: number } | undefined
canvas.onpointerup = (e) => {
  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6) {
    if (nearby && scene.pickVisitor(e.clientX, e.clientY, scene.camera, nearby)) chat(nearby)
    else if (scene.pickJudge(e.clientX, e.clientY)) showJudge()
  }
  tap = undefined
}
canvas.onpointerdown = (e) => {
  tap = undefined
  if (chatting) return
  if (hidden && e.pointerType === 'touch' && (mode === 'walk' || mode === 'live')) {
    hidden = false
    controls()
    return
  }
  if (seated) {
    const member = scene.teammate(e.clientX, e.clientY)
    if (member) living.address(member)
    return
  }
  if (mode === 'tour') {
    pause()
    return
  }
  if (mode === 'walk' || (mode === 'live' && !seated)) {
    pointer = { x: e.clientX, y: e.clientY }
    tap = pointer
    canvas.setPointerCapture(e.pointerId)
  }
}
canvas.ondblclick = () => {
  if (chatting) return
  if (mode === 'walk' || (mode === 'live' && !seated))
    void canvas.requestPointerLock?.()?.catch(() => {})
}
canvas.onpointermove = (e) => {
  if (document.pointerLockElement === canvas) {
    scene.look(e.movementX, e.movementY)
    return
  }
  if (!pointer || !canvas.hasPointerCapture(e.pointerId)) return
  scene.look(e.clientX - pointer.x, e.clientY - pointer.y)
  pointer = { x: e.clientX, y: e.clientY }
}
canvas.onlostpointercapture = () => {
  pointer = undefined
}
stick.onpointerdown = (e) => stick.setPointerCapture(e.pointerId)
stick.onpointermove = (e) => {
  if (!stick.hasPointerCapture(e.pointerId)) return
  const r = stick.getBoundingClientRect()
  const x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2
  const scale = Math.max(26, Math.hypot(x, y))
  stickX = x / scale
  stickY = y / scale
  ;(stick.firstElementChild as HTMLElement).style.transform =
    'translate(' + stickX * 26 + 'px,' + stickY * 26 + 'px)'
}
stick.onlostpointercapture = release
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
  if (opening || mode === 'laptop' || program.open || booth.open) return
  if (chatting && e.code === 'Escape') {
    chat()
    return
  }
  if (e.target === byId('question') || e.target === byId('recipient')) {
    if (e.code === 'Escape') (e.target as HTMLElement).blur()
    return
  }
  if (chatting) return
  if (nearby && e.code === 'KeyT') {
    chat(nearby)
    return
  }
  if (e.target === timeline && ['ArrowLeft', 'ArrowRight'].includes(e.code)) return
  if (e.code === 'Escape') {
    enter('title')
    return
  }
  if (e.code === 'KeyB') showProgram()
  if (e.code === 'KeyJ') {
    e.preventDefault()
    return showJudge()
  }
  if (mode === 'title' && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
    e.preventDefault()
    const choices = [byId('play'), byId('walk'), byId('live'), byId('judge-title-action'), byId('demo')]
    const i = choices.indexOf(document.activeElement as HTMLElement)
    choices[i < 0 ? 0 : (i + (e.code === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length].focus()
  }
  if (e.code === 'KeyQ') cycleQuality()
  if (e.code === 'KeyL') toggleDaylight()
  if (e.code === 'KeyG') toggleLight()
  if (e.code === 'KeyM') toggleSound()
  if (e.code === 'KeyF') full()
  if (e.code === 'KeyR') enter('tour')
  if (e.code === 'KeyE' && seated) {
    changeSeat()
    return
  }
  if (e.code === 'KeyH' && mode !== 'title') {
    hidden = !hidden
    controls()
  }
  if (e.code === 'Space' && mode === 'tour') {
    e.preventDefault()
    pause()
  }
  if (e.code === 'Enter' && e.target === document.body && mode === 'title') enter('tour')
  if (mode === 'walk' || (mode === 'live' && !seated)) {
    if (e.code === 'KeyE' && mode === 'live') changeSeat()
    else if (e.code === 'KeyE' && near) enter('tour', true)
    else keys.add(e.code)
  }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', release)
document.addEventListener('visibilitychange', () => {
  living.setHidden(document.hidden)
  if (document.hidden && mode === 'tour' && !paused) pause()
  sound.play(mode !== 'title' && !paused && !document.hidden)
  last = performance.now()
})
function resizeVenue() {
  scene.resize()
  controls()
  draw(0)
}
addEventListener('resize', resizeVenue)
// Moving between a Retina display and an external screen can change only
// pixel density. Rebind to the new value after each crossing.
function watchDensity() {
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
    'change',
    () => {
      resizeVenue()
      watchDensity()
    },
    { once: true },
  )
}
watchDensity()
await Promise.all([surfacesReady(), skyReady])
const params = new URLSearchParams(location.search)
if (params.get('judge') === '1') {
  if (params.has('lang')) changeLanguage(params.get('lang') === 'zh' ? 'zh' : 'en')
  enter('title')
  showJudge()
} else if (params.get('start') === 'outside' || params.get('start') === 'hall') {
  enter('walk', false, params.get('start') === 'outside')
  if (params.get('hud') === 'off') {
    hidden = true
    controls()
  }
  // Deep links enter without a menu gesture. Resume the browser audio
  // context only on the first actual interaction, including touch devices.
  const resume = () => {
    removeEventListener('pointerdown', resume)
    removeEventListener('keydown', resume)
    if (!sound.muted) sound.start(voice, living.audio)
  }
  addEventListener('pointerdown', resume)
  addEventListener('keydown', resume)
} else enter(params.get('from') === 'game' ? 'live' : 'title')
loading.remove()
last = performance.now()
requestAnimationFrame(tick)
