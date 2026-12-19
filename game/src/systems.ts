import './systems.css'
import { openGuide } from './sketch/guide'
import { type Mission, post } from './mission'
import { tr, icon, lang, esc } from './ui'
import type { Sound } from './audio'
import script from './dialogue.json'
import {
  type Snapshot,
  type Table,
  type Totals,
  database,
  runLog,
  flowDiagram,
  mapNodes,
  nodeDetail,
  inspectButton as btn,
} from './insights'

type Tab = 'privacy' | 'citations' | 'database' | 'log'
const tabs: Tab[] = ['privacy', 'citations', 'database', 'log']
const dialog = document.createElement('dialog')
dialog.id = 'systems'
dialog.setAttribute('aria-labelledby', 'systemsTitle')
document.body.append(dialog)

export class Systems {
  private tab: Tab = 'privacy'
  private step = 0
  private table: Table = 'libraries'
  private row = 0
  private data?: Snapshot
  private failed = false
  private totals?: Totals | 'loading' | 'error'
  private auto = false
  private mission?: Mission
  private session?: AbortController
  private currentJob?: string

  constructor(
    resume: () => void,
    private sound: Sound,
    private language: () => void,
  ) {
    dialog.onclose = () => {
      // The native close event may arrive after a quick reset and reopen.
      if (dialog.open) return
      this.stop()
      this.session?.abort()
      this.mission = undefined
      this.totals = undefined
      dialog.replaceChildren()
      resume()
    }
    dialog.onclick = (event) => {
      const key = (event.target as Element).closest<HTMLElement>('[data-inspect]')?.dataset.inspect
      if (!key) return
      this.sound.tap()
      this.act(key)
    }
    dialog.oninput = (event) => {
      const range = event.target
      if (!(range instanceof HTMLInputElement) || !this.data) return
      dialog.querySelector('output')!.textContent =
        range.value + ' · ' + this.data.passages[this.row].vector[range.valueAsNumber - 1].toFixed(6)
    }
    dialog.onkeydown = (event) => {
      if (event.metaKey || event.altKey || event.ctrlKey || event.target instanceof HTMLInputElement)
        return
      const key = event.code
      if (key === 'Escape' || key === 'KeyG') {
        event.preventDefault()
        dialog.close()
        return
      }
      if (key === 'KeyB') this.act('database')
      if (key.startsWith('Digit') && tabs[Number(key.slice(-1)) - 1])
        this.act(tabs[Number(key.slice(-1)) - 1])
      if (this.isMap && ['ArrowLeft', 'ArrowRight'].includes(key)) {
        event.preventDefault()
        this.act(key === 'ArrowLeft' ? 'prev' : 'next')
      }
    }
  }
  get visible() {
    return dialog.open
  }
  private get isMap() {
    return this.tab === 'privacy' || this.tab === 'citations'
  }
  open(mission: Mission, tab: Tab, reduced: boolean) {
    dialog.classList.toggle('reduced', reduced)
    this.stop()
    this.session?.abort()
    this.totals = undefined
    this.session = new AbortController()
    this.mission = mission
    this.tab = tab
    this.step = 0
    this.row = 0
    this.table = 'libraries'
    this.failed = false
    this.render()
    dialog.showModal()
    if (!this.data) void this.load()
  }
  refresh() {
    if (this.visible && this.currentJob !== this.mission?.pending) this.render()
  }
  private async load() {
    const signal = this.session!.signal
    try {
      const result = await post<Snapshot>('inspect', {}, signal)
      if (!signal.aborted) this.data = result
    } catch {
      if (!signal.aborted) this.failed = true
    }
    if (!signal.aborted && (this.tab === 'database' || this.tab === 'citations')) this.render()
  }
  private async countSaved() {
    const signal = this.session!.signal
    this.totals = 'loading'
    this.render()
    try {
      const result = await post<Totals>('saved-counts', { totals: true }, signal)
      if (!signal.aborted) this.totals = result
    } catch {
      if (!signal.aborted) this.totals = 'error'
    }
    if (!signal.aborted && this.tab === 'database') this.render('totals')
  }
  private stop() {
    if (this.auto) this.sound.silence()
    this.auto = false
  }
  private get line() {
    return ((this.tab === 'privacy' ? 'privacy' : 'citations') + (this.step + 1)) as keyof typeof script
  }
  private narrate() {
    this.auto = true
    this.sound.say(this.line, () => {
      if (!dialog.open) return
      if (this.step === 5) this.stop()
      else {
        this.step++
        this.narrate()
      }
      this.render()
    })
  }
  private act(key: string) {
    if (key === 'sketch') {
      this.stop()
      this.render('sketch')
      openGuide(this.tab === 'citations' ? 'citations' : 'privacy', lang)
      return
    }
    if (key === 'exit') {
      dialog.close()
      return
    }
    if (key === 'mute') {
      this.sound.toggle()
      this.render('mute')
      return
    }
    const wasPlaying = !!this.auto
    this.stop()
    if (key === 'play' && !wasPlaying) {
      if (this.step === 5) this.step = 0
      this.narrate()
    }
    if (key === 'translate') {
      this.language()
      if (wasPlaying) this.narrate()
    }
    if (key === 'retry') {
      this.failed = false
      void this.load()
    }
    if (key === 'totals') {
      if (!this.totals) {
        void this.countSaved()
        return
      }
      this.totals = undefined
    }
    if (tabs.includes(key as Tab)) {
      this.tab = key as Tab
      this.step = 0
    }
    if (key.startsWith('step-')) this.step = Number(key.slice(5))
    if (key === 'next' || key === 'prev') this.step = (this.step + (key === 'next' ? 1 : 5)) % 6
    if (key.startsWith('table-')) {
      this.table = key.slice(6) as Table
      this.row = this.table === 'claims' ? 1 : 0
      this.tab = 'database'
    }
    if (key.startsWith('row-')) this.row = Number(key.slice(4))
    if (key.startsWith('passage-')) {
      this.table = 'passages'
      this.row = Math.max(
        0,
        this.data!.passages.findIndex((p) => p.paper === Number(key.slice(8))),
      )
    }
    if (key.startsWith('vector-')) {
      this.table = 'embeddings'
      this.row = Number(key.slice(7))
    }
    this.render(key)
  }
  private render(focus?: string) {
    if (!this.mission) return
    const m = this.mission
    this.currentJob = m.pending
    const privacy = this.tab === 'privacy'
    const names = [
      tr('Privacy', '隐私架构'),
      tr('Citations', '引文架构'),
      tr('Database', '数据库'),
      tr('Run log', '运行记录'),
    ]
    const icons = ['lock', 'book', 'database', 'activity'] as const
    const heading = {
      privacy: tr('How masking works', '脱敏服务架构'),
      citations: tr('How citations are verified', '引文核验架构'),
      database: tr('Database explorer', '数据库浏览器'),
      log: tr('Mission activity', '任务活动'),
    }[this.tab]
    const wasFocused = (document.activeElement as HTMLElement)?.dataset?.inspect
    const previousScroll = dialog.scrollTop
    const recordScroll = dialog.querySelector('.records')?.scrollTop
    dialog.dataset.tab = this.tab
    let content = ''
    if (this.isMap) {
      const nodes = mapNodes(m, privacy, this.data)
      content = `<div class="blueprint">
        <div class="network">
          <div class="mapKey"><span>${tr('On device', '本机处理')}</span>${privacy ? '<span>' + tr('Optional cloud route', '可选云端路径') + '</span>' : '<span>' + tr('No cloud calls', '无云端调用') + '</span>'}</div>
          <div class="diagram">${flowDiagram(nodes, this.step)}${privacy ? '<div class="bypass"><span>' + tr('Local simulation', '本地模拟') + '</span></div>' : ''}</div>
          ${
            this.auto
              ? '<div class="ariaGuide"><b>ARIA</b>' + esc(script[this.line][lang]) + '</div>'
              : `<div class="mapFoot"><span>127.0.0.1 · ${privacy ? '8765' : '8766'}</span>
            <span>${tr('Select any stage', '点击任意步骤')} · ← →</span></div>`
          }
        </div>
        <article class="nodeDetail" aria-live="polite">${nodeDetail(nodes[this.step], this.step)}</article>
      </div>`
    } else if (this.tab === 'log') content = runLog(m)
    else if (this.data) content = database(m, this.data, this.table, this.row, this.totals)
    else
      content = this.failed
        ? `<div class="dbWait">${tr('The demo index could not be read. Restart the game server after updating.', '未能读取演示索引，更新后请重启游戏服务。')}${btn('retry', tr('Retry', '重试'))}</div>`
        : `<div class="dbWait busy" role="status"><i></i>${tr('Indexing the two demo papers locally…', '正在本机为两篇演示论文建立索引…')}</div>`
    dialog.innerHTML = `<div class="systemFrame">
      <header class="systemHeader">
        <div><img src="/vault.svg" alt=""><b>${tr('Systems', '系统架构')}</b></div>
        <nav aria-label="${tr('Systems', '系统架构')}">${tabs.map((tab, i) => btn(tab, icon(icons[i]) + names[i], `aria-pressed="${this.tab === tab}"`)).join('')}</nav>
        <div>${btn('mute', icon(this.sound.muted ? 'muted' : 'volume'), `aria-label="${this.sound.muted ? tr('Unmute guide', '打开讲解声音') : tr('Mute guide', '讲解静音')}"`)}${btn('translate', tr('中文', 'EN'))}${btn('exit', icon('close'), `aria-label="${tr('Close systems', '关闭系统架构')}"`)}</div>
      </header>
      <div class="systemHeading"><h2 id="systemsTitle">${heading}</h2>
      <div class="flowActions">${btn('sketch', icon('book') + tr('Sketch guide', '图解讲堂'))}
      ${this.isMap ? btn('play', this.auto ? icon('pause') + tr('Pause', '暂停') : icon('play') + tr('Play flow', '演示流程'), 'class="primary"') : `<span class="micro">${this.tab === 'database' ? tr('Fictional records · RV-481', '虚构数据 · RV-481') : tr('This run only', '仅本次任务')}</span>`}</div>
      </div>
      ${content}
    </div>`
    const target = focus || wasFocused
    const active = target && dialog.querySelector<HTMLButtonElement>('[data-inspect="' + target + '"]')
    if (active) active.focus({ preventScroll: true })
    else if (dialog.open)
      dialog.querySelector<HTMLButtonElement>('nav [aria-pressed=true]')?.focus({ preventScroll: true })
    dialog.scrollTop = focus && tabs.includes(focus as Tab) ? 0 : previousScroll
    const records = dialog.querySelector('.records')
    if (records && !focus && recordScroll) records.scrollTop = recordScroll
  }
}
