import './style.css'
import './overlays.css'
import { World } from './world'
import { Sound } from './audio'
import { ui, tools, title, toolbar, settings, tr, lang, changeLanguage, icon, brand } from './ui'
import { Mission, action, stationName, labelReplay, type Job } from './mission'
import type { Sequence } from './facility'
import { Systems } from './systems'

const sound = new Sound()
let mission = new Mission()
let panel: 'guide' | 'settings' | 'presenter' | 'copy' | 'reset' | 'quit' = 'settings'
let sceneTitle: () => string = () => ''
const loader = document.getElementById('loading')!
function createWorld() {
  try {
    return new World(document.querySelector('canvas')!)
  } catch (error) {
    loader.innerHTML =
      '<p>Protocol Zero requires WebGL 2. Enable hardware acceleration and reload. <a href="http://127.0.0.1:8765/">Privacy</a> · <a href="http://127.0.0.1:8766/">Citations</a></p>'
    throw error
  }
}
const world = createWorld()
let onResume: (() => void) | undefined
const systems = new Systems(
  () => {
    world.paused = false
    const resume = onResume
    onResume = undefined
    resume?.()
    toolbar(sound.muted)
  },
  sound,
  () => {
    changeLanguage(lang === 'en' ? 'zh' : 'en')
    render()
  },
)
function showSystems(database = false) {
  close()
  world.paused = true
  world.release()
  sound.silence()
  const active = world.view === 'terminal' ? mission.station : mission.next
  systems.open(mission, database ? 'database' : active === 1 ? 'citations' : 'privacy', world.reduced)
}
if (localStorage.getItem('vault-quality') === 'low') world.setQuality(false)
world.footstep = () => sound.step()
world.onNear = () => {
  if (world.view === 'walk') render()
}
function walk() {
  const next = mission.next,
    near = world.near === next
  const lookHint = matchMedia('(pointer: coarse)').matches
    ? tr('Swipe to look', '滑动屏幕转向')
    : tr('Move mouse to look', '移动鼠标转向')
  const hint = [
    tr('Mask the case note', '对病例脱敏'),
    tr('Check the two claims', '核查两条论断'),
    tr('Open the vault', '开启金库'),
  ][next]
  return `<div class="objective">
    <div class="micro">${tr('Clearance', '许可进度')} · ${mission.locks}/2</div>
    <strong>${hint}</strong>
    <div class="meter"><i class="${mission.restored ? 'done' : ''}"></i><i class="${mission.corrected ? 'done' : ''}"></i></div>
    ${mission.recorded || mission.replay ? '<span class="tag replay">' + labelReplay() + '</span>' : ''}
  </div>
  <div class="aim"></div>
  <div class="controls">
    <button class="primary destination" data-action="interact">
      ${icon(next === 0 ? 'lock' : next === 1 ? 'book' : 'target')}
      ${near ? tr('Access', '操作') : tr('Go to', '前往')} · ${stationName(next)} <kbd>E</kbd>
    </button>
    <div class="help"><span>${tr('WASD to move', 'WASD 移动')}</span><span>${lookHint}</span><button data-action="guide">${tr('Controls', '操作说明')}</button></div>
  </div>`
}
function finale() {
  return `${brand}<section class="result scroll">
    <div class="eyebrow">${icon('check')}${tr('Protocol Zero complete', '零号协议完成')}</div>
    <h2>${tr('Publication cleared', '获准发表')}</h2>
    <div class="metrics">
      ${[
        [mission.selected.size, tr('Identifiers masked', '隐藏的身份信息')],
        [mission.verified, tr('Claims verified', '核实的论断')],
        [mission.review!.rows.filter((r) => r.correction).length, tr('Correction applied', '已更正')],
      ]
        .map(([count, text]) => '<div><strong>' + count + '</strong><span>' + text + '</span></div>')
        .join('')}
    </div>
    <p>${tr('Original preserved locally. Nothing was published.', '原件保留在本机，未实际发布。')}</p>
    <p class="byline">${mission.cloud ? 'OpenAI' : tr('Simulated edit', '模拟编辑')} · ${mission.recorded ? labelReplay() : tr('Live Spark analysis', 'Spark 实时分析')}</p>
    <div class="actions">${action('copy', tr('View local copy', '查看本地副本'), true)}${action('restart', tr('Play again', '重新开始'))}</div>
  </section>`
}
function render() {
  systems.refresh()
  toolbar(sound.muted)
  const view = world.view
  document.body.dataset.view = view
  tools.hidden = ['flight', 'shot'].includes(view)
  if (view === 'title') title()
  else if (view === 'walk') ui.innerHTML = walk()
  else if (view === 'terminal') {
    const old = ui.querySelector('.terminal')
    const y = old?.scrollTop
    const oldStep = old?.getAttribute('data-step')
    ui.innerHTML = mission.render()
    const terminal = ui.querySelector('.terminal')!
    if (y && terminal.getAttribute('data-step') === oldStep) terminal.scrollTop = y
    if (mission.pending || mission.error)
      terminal.querySelector('.decision')?.scrollIntoView({ block: 'nearest' })
  } else if (view === 'end') ui.innerHTML = finale()
  else
    ui.innerHTML = `<div class="scene"><div class="micro">${sceneTitle()}</div><button data-action="skip">${tr('Skip', '跳过')}${icon('skip')}</button></div>`
}
function sequence(name: Sequence, complete = render) {
  const labels = {
    simulation: tr('Simulated handoff · No cloud connection', '模拟编辑流程 · 未连接云端'),
    mask: tr('Locking identifiers on this device', '正在本机封存身份信息'),
    send: tr('Approved masked copy · OpenAI', '已授权脱敏副本 · OpenAI'),
    receive: tr('Edited copy received', '已收到编辑副本'),
    restore: tr('Restoring private details locally', '正在本机还原隐私信息'),
    audit: tr('Tracing the source passages', '正在溯源'),
    correct: tr('Resolving the conflicting citation', '正在修正引用冲突'),
    finale: tr('Vault 01 · Release sequence', '一号金库 · 正在解锁'),
  }
  sceneTitle = () => labels[name]
  sound.sweep()
  world.sequence(name, complete)
  render()
}
function transit(stage: number) {
  sceneTitle = () => stationName(stage)
  sound.sweep()
}
function start() {
  sound.start()
  sound.ambient(true)
  sceneTitle = () => tr('Vault 01 · Qingdao', '一号金库 · 青岛')
  sound.sweep()
  sound.say('welcome')
  world.intro(render)
  render()
}
function dock(i: number) {
  if (i === 2) {
    if (mission.locks !== 2) return
    sound.say('finale')
    sound.clear(true)
    sequence('finale')
    return
  }
  transit(i)
  mission.open(i)
  world.dock(i, () => {
    render()
    if (mission.stage === 'scan') sound.say('privacy')
    if (mission.stage === 'audit') sound.say('archive')
  })
  render()
}
function navigate(i: number, direct = false) {
  mission.cancel()
  transit(i)
  world.approach(i, () => (direct ? dock(i) : render()))
  render()
}
function interact() {
  if (world.view !== 'walk') return
  const i = mission.next
  if (world.near === i) dock(i)
  else navigate(i)
}
function leave() {
  mission.cancel()
  sound.silence()
  transit(mission.station)
  world.undock(mission.station, () => {
    render()
    if (mission.locks === 2) sound.announce('ready')
  })
  render()
}
function reset() {
  mission.cancel()
  mission = new Mission()
  sound.silence()
  sound.ambient(false)
  world.title()
  render()
}
function finished(job: Job) {
  switch (job) {
    case 'scan':
      sound.announce('scan')
      render()
      break
    case 'cloud-preview':
      sound.announce('consent')
      render()
      break
    case 'prepare':
      sound.say('masked')
      sequence('mask')
      break
    case 'restore':
      world.cleared = [!!mission.restored, mission.corrected]
      sound.say('restored')
      sound.clear()
      sequence('restore')
      break
    case 'audit':
      sound.announce('audit')
      sequence('audit')
      break
    case 'cloud-send':
      sound.announce('received')
      sequence('receive')
      break
  }
}
async function run(job: Job) {
  const active = mission
  const task = active.run(job)
  render()
  const success = await task
  if (active !== mission || world.view !== 'terminal' || active.pending) return
  if (systems.visible) {
    systems.refresh()
    onResume = () => (success ? finished(job) : render())
    return
  }
  if (!success) {
    if (mission.error) sound.fail()
    if (mission.error === 'missing') sound.say('hold')
    if (mission.error === 'extra') sound.announce('extra')
    render()
  } else finished(job)
}
function decision(correct: boolean) {
  if (!mission.decide(correct)) {
    sound.fail()
    sound.announce('retry')
  } else sound.dismissAnnouncement()
  if (!mission.error && !mission.corrected && mission.inspected === 1) sound.say('conflict')
  if (mission.corrected) {
    world.cleared = [!!mission.restored, mission.corrected]
    sound.say('corrected')
    sound.clear()
    sequence('correct')
  } else render()
}

const workspaces = () =>
  `<div class="links"><a target="_blank" rel="noopener" href="http://127.0.0.1:8765/">${tr('Privacy workspace', '隐私工作台')}${icon('external')}</a><a target="_blank" rel="noopener" href="http://127.0.0.1:8766/">${tr('Citation workspace', '文献工作台')}${icon('external')}</a></div>`
function show(name: typeof panel) {
  panel = name
  world.paused = true
  world.release()
  let heading = '',
    content = ''
  const quit = world.view === 'title' ? '' : action('quit', tr('Quit game', '退出游戏'))
  switch (name) {
    case 'guide':
      heading = tr('How to play', '操作说明')
      content = `<p>${tr('Clear a fictional manuscript for publication. Protect the private case note, then verify two claims against their sources.', '审核一篇虚构稿件。先保护病例隐私，再对照文献核查两条论断。')}</p>
        <dl>${[
          ['W A S D', tr('Move around the facility', '在研究中心移动')],
          [
            tr('Mouse', '鼠标'),
            tr(
              'Move to look around. Double-click for unlimited turning.',
              '移动鼠标转动视角。双击锁定鼠标，可连续转向。',
            ),
          ],
          [tr('Touch', '触屏'), tr('Swipe to look around', '滑动屏幕转动视角')],
          ['E', tr('Travel to the objective, then interact', '前往目标，再次按下进行操作')],
          ['G / B', tr('System diagrams / database', '系统架构图 / 数据库')],
          [tr('Space', '空格'), tr('Skip a cinematic or voice line', '跳过动画或语音')],
          ['Esc', tr('Release mouse, exit station or pause', '释放鼠标、离开工作站或暂停')],
        ]
          .map(([key, desc]) => '<dt><kbd>' + key + '</kbd></dt><dd>' + desc + '</dd>')
          .join('')}</dl>
        <p>${tr('You can also tap the objective at the bottom of the screen to travel and interact.', '也可以点击屏幕下方的目标进行移动与操作。')}</p>${action('close', tr('Got it', '知道了'), true)}`
      break
    case 'settings':
      heading = tr('Settings', '设置')
      content = `<div class="options">
        <div><label for="narrator">${tr('ARIA voice', 'ARIA 配音')}</label>
          <select id="narrator">${Object.entries(sound.narrators)
            .map(
              ([key, name]) =>
                `<option value="${key}" ${key === sound.narrator ? 'selected' : ''}>${key === 'kokoro' ? name : 'ElevenLabs · ' + name}</option>`,
            )
            .join('')}</select>
        </div>
        ${[
          [tr('Language', '语言'), 'lang', tr('English / 中文', '中文 / English')],
          [
            tr('Vault voice', '金库播报'),
            'intercom',
            sound.intercom ? tr('Isla · On', 'Stella Gu · 开启') : tr('Off', '关闭'),
          ],
          [tr('Sound', '声音'), 'sound', sound.muted ? tr('Off', '关闭') : tr('On', '开启')],
          [
            tr('Graphics', '画质'),
            'quality',
            world.quality ? tr('Cinematic', '电影级') : tr('Performance', '性能优先'),
          ],
          [
            tr('Motion', '动画'),
            'motion',
            world.reduced ? tr('Reduced', '减少动态效果') : tr('Full', '完整'),
          ],
        ]
          .map(([key, id, value]) => '<div><span>' + key + '</span>' + action(id, value) + '</div>')
          .join('')}
      </div>${workspaces()}
      <div class="actions">${action('guide', tr('How to play', '操作说明'))}${world.view !== 'title' ? action('reset', tr('Reset mission', '重置任务')) : ''}${quit}${action('close', tr('Done', '完成'), true)}</div>`
      break
    case 'presenter':
      heading = tr('Presenter controls', '演示控制')
      content = `<p>${tr('Station jumps preserve your decisions. Both checks are required for clearance.', '跳转保留已有决定。需通过两项核验才能解锁。')}</p>
        <div class="actions">${action('jump0', '1 · ' + stationName(0))}${action('jump1', '2 · ' + stationName(1))}</div>
        <div class="actions">${action('systems', 'G · ' + tr('System diagrams', '系统架构图'))}${action('database', 'B · ' + tr('Database', '数据库'))}</div>
        <div class="options"><div><span>${tr('New scans and checks', '新扫描和核验')}</span>
        ${action('mode', mission.replay ? labelReplay() : tr('Live Spark', '实时 Spark'))}</div></div>
        <p>${tr('P opens this panel. Use 1 / 2 to jump, R to reset and Space to skip.', '按 P 打开面板，1 / 2 跳转，R 重置，空格跳过。')}</p>
        ${workspaces()}<div class="actions">${action('restart', tr('Reset now', '立即重置'))}${quit}${action('close', tr('Resume', '继续'), true)}</div>`
      break
    case 'quit':
      heading = tr('Return to the venue?', '返回会场？')
      content = `<p>${tr('You’ll leave Protocol Zero and lose this mission’s progress. Any request already sent cannot be recalled.', '退出游戏后，本次任务进度将丢失。已发送的请求无法撤回。')}</p>
        <div class="actions">${action('close', tr('Keep playing', '继续游戏'))}${action('return-venue', tr('Return to venue', '返回会场'), true)}</div>`
      break
    case 'reset':
      heading = tr('Reset the mission?', '重置任务？')
      content = `<p>${tr('This clears your local progress. Any request already sent cannot be recalled.', '本机任务进度将被清除，已经发送的请求无法撤回。')}</p><div class="actions">${action('close', tr('Cancel', '取消'))}${action('restart', tr('Reset', '重置'), true)}</div>`
      break
    case 'copy':
      heading = tr('Local copy · RV-481', '本机副本 · RV-481')
      content = mission.manuscript() + action('close', tr('Close', '关闭'), true)
  }
  settings.innerHTML = `<div class="dialogHead"><h2>${heading}</h2><button class="icon" data-action="close" aria-label="${tr('Close panel', '关闭面板')}">${icon('close')}</button></div>${content}`
  settings.setAttribute('aria-label', heading)
  if (!settings.open) settings.showModal()
  if (name === 'quit') settings.querySelector<HTMLButtonElement>('.actions [data-action=close]')!.focus()
}
settings.onchange = (event) => {
  if (event.target instanceof HTMLSelectElement && event.target.id === 'narrator')
    sound.selectNarrator(event.target.value)
}
settings.onclose = () => {
  if (!settings.open) {
    world.paused = systems.visible
    settings.replaceChildren()
  }
}
function close() {
  world.paused = false
  if (settings.open) settings.close()
}
function jump(i: number) {
  close()
  sound.start()
  sound.ambient(true)
  sound.silence()
  navigate(i, true)
}
function replay() {
  const job = mission.station === 0 ? 'scan' : 'audit'
  mission.cancel()
  mission.replay = true
  void run(job)
}
function handle(id: string, element: HTMLElement) {
  if (mission.pending && (id === 'item' || id === 'claim-1' || id === 'claim-0')) return
  switch (id) {
    case 'systems':
    case 'database':
      showSystems(id === 'database')
      return
    case 'settings':
    case 'guide':
    case 'copy':
    case 'reset':
    case 'quit':
      show(id)
      return
    case 'close':
      close()
      return
    case 'lang':
      changeLanguage(lang === 'en' ? 'zh' : 'en')
      sound.translate()
      break
    case 'intercom':
      sound.toggleIntercom()
      break
    case 'sound':
      sound.toggle()
      break
    case 'fullscreen':
      if (document.fullscreenElement) void document.exitFullscreen()
      else void document.documentElement.requestFullscreen?.().catch(() => {})
      return
    case 'quality':
      world.setQuality(!world.quality)
      localStorage.setItem('vault-quality', world.quality ? 'high' : 'low')
      break
    case 'motion':
      world.reduced = !world.reduced
      break
    case 'mode':
      mission.cancel()
      mission.replay = !mission.replay
      break
    case 'return-venue':
      mission.cancel()
      sound.silence()
      sound.ambient(false)
      location.replace('/venue.html?from=game')
      return
    case 'restart':
      close()
      reset()
      return
    case 'jump0':
    case 'jump1':
      jump(Number(id.at(-1)))
      return
    case 'start':
      start()
      return
    case 'skip':
      sound.silence()
      world.skip()
      return
    case 'interact':
      interact()
      return
    case 'leave':
      leave()
      return
    case 'item':
      mission.select(element.dataset.item!)
      break
    case 'claim-0':
    case 'claim-1':
      sound.dismissAnnouncement()
      mission.inspected = Number(id.at(-1))
      mission.error = ''
      if (mission.inspected === 1) sound.say('conflict')
      break
    case 'keep':
    case 'correct':
      decision(id === 'correct')
      return
    case 'simulate':
      mission.simulate()
      sound.announce('simulation')
      sequence('simulation')
      return
    case 'cancel':
      sound.dismissAnnouncement()
      mission.cancel()
      break
    case 'revise':
      mission.cancel()
      mission.copy = undefined
      mission.stage = 'select'
      break
    case 'replay':
      replay()
      return
    case 'cloud-send':
      if (!ui.querySelector<HTMLInputElement>('#approve')?.checked) return
      sound.dismissAnnouncement()
      void run('cloud-send')
      // Show the conduit only for an actual, explicitly approved send.
      if (mission.pending === 'cloud-send') {
        sequence('send', () => {
          if (mission.stage === 'edit') finished('cloud-send')
          else render()
        })
      }
      return
    case 'scan':
    case 'audit':
    case 'restore':
    case 'prepare':
    case 'cloud-preview':
      void run(id)
      return
  }
  render()
  if (settings.open) show(panel)
}
document.addEventListener('click', (event) => {
  const el = (event.target as Element).closest<HTMLElement>('[data-action]')
  if (!el) return
  sound.tap()
  handle(el.dataset.action!, el)
  if (el.dataset.action === 'item' || el.dataset.action?.startsWith('claim-')) {
    const next = [...ui.querySelectorAll<HTMLElement>('[data-action]')].find(
      (n) => n.dataset.action === el.dataset.action && n.dataset.item === el.dataset.item,
    )
    next?.focus({ preventScroll: true })
  }
})
ui.addEventListener('change', (event) => {
  const el = event.target as HTMLInputElement
  if (el.id === 'approve')
    ui.querySelector<HTMLButtonElement>('[data-action=cloud-send]')!.disabled = !el.checked
})
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
  if (systems.visible || (e.target as Element)?.closest?.('#systems')) return
  if ((e.code === 'KeyG' || e.code === 'KeyB') && (!settings.open || panel === 'presenter')) {
    e.preventDefault()
    showSystems(e.code === 'KeyB')
    return
  }
  if (settings.open) {
    if (panel === 'presenter') {
      if (e.code === 'Digit1' || e.code === 'Digit2') jump(e.code === 'Digit1' ? 0 : 1)
      if (e.code === 'KeyR') {
        close()
        reset()
      }
      if (e.code === 'KeyP') close()
    }
    return
  }
  if (e.code === 'KeyP') show('presenter')
  if (e.code === 'Escape' && !document.pointerLockElement) {
    if (world.view === 'terminal') leave()
    else if (world.view === 'shot' || world.view === 'flight') world.skip()
    else show('settings')
    e.preventDefault()
  }
  if (
    e.code === 'Space' &&
    !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)
  ) {
    e.preventDefault()
    sound.silence()
    world.skip()
  }
  if (e.code === 'KeyE') interact()
  if (e.code === 'Enter' && world.view === 'title' && e.target === document.body) start()
})
// The venue already supplied the introduction. Use the normal live mission.
if (new URLSearchParams(location.search).get('from') === 'venue') jump(0)
else render()
loader.remove()
