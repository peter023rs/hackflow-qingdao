// Adapted from MIya131's ai-research-platform (d19910f), index.html and pages.js.
// Use the live, fixed-case services instead of the platform's sample database.
import './desk.css'
import { Science } from './science'
import { openGuide } from '../sketch/guide'
import pdfIcon from './icon-pdf.png'
import { action, labelReplay, Mission, post, type Job } from '../mission'
import { changeLanguage, esc, icon, lang, tr } from '../ui'
import type { Snapshot } from '../insights'

const app = document.createElement('div')
app.id = 'app'
document.body.replaceChildren(app)
document.querySelector('meta[name="theme-color"]')!.setAttribute('content', '#edf2fa')

type Page = 'home' | 'writing' | 'literature' | 'science' | 'library' | 'draft'
let page: Page = new URLSearchParams(location.search).get('tool') === 'science' ? 'science' : 'home'
let review = new Mission()
const science = new Science()
let library: Snapshot | undefined
let query = ''
let searching = false
const sparkle =
  '<path d="M12 2c1 5.4 4.6 9 10 10-5.4 1-9 4.6-10 10-1-5.4-4.6-9-10-10 5.4-1 9-4.6 10-10z"/>'
const pages = () => ({
  home: tr('Home', '首页'),
  writing: tr('Paper processing', '论文处理'),
  literature: tr('Citation analysis', '引用分析'),
  science: tr('Scientific analysis', '科学分析'),
  library: tr('Paper library', '文献库'),
  draft: tr('Revised draft', '修订稿'),
})

function home() {
  const stars = `<span class="sparkle-group" aria-hidden="true"><svg class="sp sp-lg" viewBox="0 0 24 24">${sparkle}</svg><svg class="sp sp-sm" viewBox="0 0 24 24">${sparkle}</svg></span>`
  const search = tr('Search papers', '检索文献')
  return `<section id="page-home" class="page active">
    <div class="home-wrap">
      <h1 class="home-title">${tr('Your ' + stars + ' AI research team', '你的 ' + stars + ' AI团队，几分钟内准备就绪')}</h1>
      <p class="home-sub">${tr('Review a manuscript, check citations or analyze measurements.', '处理论文、核验引用或分析测量数据。')}</p>
      <div class="home-panel">
        <textarea class="home-input" id="homeInput" maxlength="500" rows="4" aria-label="${search}"
          placeholder="${tr('Search the PDFs for a phrase, author or number, e.g. fatigue', '输入英文关键词、作者或数字，例如 fatigue')}">${esc(query)}</textarea>
        <div class="home-tools">
          <button class="mode-btn" data-page="library">${icon('book')}${tr('2 local PDFs', '本地文献 · 2 篇')}</button>
          <button class="home-submit" id="homeSubmit" aria-label="${search}" ${query.trim() ? '' : 'disabled'}>
            <svg viewBox="0 0 24 24"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
          </button>
        </div>
      </div>
      <div class="services">
        <button data-page="writing">${icon('lock')}<span><b>${pages().writing}</b>${tr('Mask and edit a case note', '病例脱敏与编辑')}</span>${icon('arrow')}</button>
        <button data-page="literature">${icon('book')}<span><b>${pages().literature}</b>${tr('Verify claims against PDFs', '对照原文核验两条论断')}</span>${icon('arrow')}</button>
        <button data-page="science">${icon('chart')}<span><b>${pages().science}</b>${tr('Check prediction errors', '复算预测误差并绘图')}</span>${icon('arrow')}</button>
      </div>
    </div>
  </section>`
}

function papers() {
  if (searching) return `<p role="status">${tr('Reading PDFs…', '正在读取文献…')}</p>`
  if (!library)
    return `<p role="alert">${tr('Could not read the local papers.', '无法读取本地文献。')}</p>${action('retry', tr('Retry', '重试'))}`
  const term = query.trim().toLowerCase()
  const { papers, passages } = library
  const hits = papers
    .map((paper, i) => {
      const match = passages.find((p) => p.paper === i && p.text.toLowerCase().includes(term))
      if (
        !match &&
        ![paper.title, paper.authors, paper.file].some((value) => value.toLowerCase().includes(term))
      )
        return ''
      let excerpt = ''
      if (match && term) {
        const text = match.text
        const at = text.toLowerCase().indexOf(term)
        const end = at + term.length
        const before = (at > 70 ? '…' : '') + text.slice(Math.max(0, at - 70), at)
        const after = text.slice(end, end + 100) + (text.length > end + 100 ? '…' : '')
        excerpt = `<p>${esc(before)}<mark>${esc(text.slice(at, end))}</mark>${esc(after)}</p>`
      }
      return `<a class="ha-item" href="/papers/${encodeURIComponent(paper.file)}#page=${match?.page ?? 1}" target="_blank" rel="noopener">
      <img src="${pdfIcon}" alt=""><div><h3>${esc(paper.title)} ${icon('external')}</h3>
      <span>${esc(paper.authors)} · ${esc(paper.year)} · ${esc(paper.file)}</span>${excerpt}</div></a>`
    })
    .join('')
  return `<div class="card">${term ? `<p>${tr('Results for', '检索结果')} “${esc(query)}”</p>` : ''}
    <div class="ha-list">${hits || tr('No matches. Try “fatigue” or “80”.', '没有匹配内容，请尝试 “fatigue” 或 “80”。')}</div>
    <div class="actions">${action('search', tr('New search', '重新检索'))}${term ? action('all', tr('Show all papers', '全部文献')) : ''}</div></div>`
}

function content() {
  if (page === 'home') return home()
  let body: string
  if (page === 'library') body = papers()
  else if (page === 'science') body = science.render()
  else if (page === 'draft') {
    body = `<div class="panels">${review.manuscript()}</div>${action('reset', tr('Start a new review', '重新审核'))}`
  } else {
    const next = review.locks === 2 ? 'draft' : page === 'writing' ? 'literature' : 'writing'
    const {
      title,
      body: sheets,
      replay,
      decision,
    } = review.reviewContent(action(next, pages()[next], true))
    body = `<div class="page-head"><h2>${title}</h2>
      <span class="tag ${replay ? 'tag-warn' : 'tag-blue'}">${replay ? labelReplay() : tr('Fictional case', '虚构病例')} · RV-481</span></div>
      <div class="panels">${sheets}</div>${decision}
      <a class="full" target="_blank" rel="noopener" href="http://127.0.0.1:${page === 'writing' ? 8765 : 8766}/">${page === 'writing' ? tr('Open privacy workspace', '打开隐私工作台') : tr('Open citation workspace', '打开文献工作台')}${icon('external')}</a>`
  }
  return `<div class="page-pad"><h1>${pages()[page]}</h1>${body}</div>`
}

function render() {
  document.title = pages()[page] + ' | ResearchVault'
  app.dataset.page = page
  const nav = (key: Page, symbol: string) =>
    `<button class="nav-item ${key === page ? 'active' : ''}" data-page="${key}" ${key === page ? 'aria-current="page"' : ''}>${symbol}${pages()[key]}</button>`
  const old = document.getElementById('workspace')
  const step = page + review.stage
  const scroll = old?.dataset.step === step ? old.scrollTop : 0
  app.innerHTML = `<aside id="sidebar">
    <div class="brand"><div class="brand-name"><span class="b-ai">${tr('Research', 'AI 智能')}</span><span class="b-dark">${tr('Vault', '科研平台')}</span></div></div>
    <nav id="nav">
      ${nav('home', '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/></svg>')}
      ${nav('writing', icon('lock'))}${nav('literature', icon('book'))}${nav('science', icon('chart'))}${nav('library', icon('database'))}
      ${review.locks === 2 ? nav('draft', icon('file')) : ''}
    </nav>
    <div class="side-foot"><span><i class="dot"></i>${tr('Local workspace', '本地运行')} · Spark</span>
      <button data-action="guide">${icon('book')}${tr('How it works', '功能图解')}</button>
      <button data-action="lang">${tr('中文', 'English')}</button>
      <button data-action="venue">${icon('back')}${tr('Return to venue', '返回会场')}</button>
    </div>
  </aside><main id="workspace" data-step="${step}">${content()}</main>`
  document.getElementById('workspace')!.scrollTop = scroll
  if (review.error || review.pending)
    app.querySelector('.decision')?.scrollIntoView({ block: 'nearest' })
}

async function openPage(next: Page) {
  if (next !== page) {
    review.cancel()
    review.replay = false
    page = next
    if (page === 'writing' || page === 'literature') review.open(page === 'writing' ? 0 : 1)
  }
  if (page === 'library' && !library && !searching) {
    searching = true
    render()
    try {
      library = await post<Snapshot>('inspect', {})
    } catch {
      library = undefined
    } finally {
      searching = false
    }
    if (page !== 'library') return
  }
  render()
}

async function run(job: Job) {
  const current = review
  const task = current.run(job)
  render()
  await task
  if (review === current && !current.pending && (page === 'writing' || page === 'literature')) render()
}

app.oninput = (event) => {
  const input = event.target
  if (input instanceof HTMLTextAreaElement) {
    query = input.value
    app.querySelector<HTMLButtonElement>('#homeSubmit')!.disabled = !query.trim()
  }
  if (input instanceof HTMLInputElement && input.id === 'approve')
    app.querySelector<HTMLButtonElement>('[data-action="cloud-send"]')!.disabled = !input.checked
}
app.onkeydown = (event) => {
  if (
    event.target instanceof HTMLTextAreaElement &&
    event.key === 'Enter' &&
    !event.isComposing &&
    !event.shiftKey
  ) {
    event.preventDefault()
    if (query.trim()) void openPage('library')
  }
}
app.onclick = (event) => {
  const button = (event.target as Element).closest('button')
  if (!button) return
  if (button.id === 'homeSubmit') return void openPage('library')
  if (button.dataset.page) {
    if (button.dataset.page === 'library') query = ''
    return void openPage(button.dataset.page as Page)
  }
  const id = button.dataset.action
  switch (id) {
    case 'science-run':
    case 'science-replay':
    case 'science-confirm':
      void science.run(
        id === 'science-run' ? 'live' : id === 'science-confirm' ? 'confirm' : 'replay',
        () => {
          if (page === 'science') render()
        },
      )
      return
    case 'guide':
      openGuide(
        page === 'science'
          ? 'science'
          : page === 'literature' || page === 'library'
            ? 'citations'
            : 'privacy',
        lang,
      )
      return
    case 'lang':
      changeLanguage(lang === 'en' ? 'zh' : 'en')
      break
    case 'venue':
      review.cancel()
      location.replace('/venue.html?from=game')
      return
    case 'reset':
      review = new Mission()
      query = ''
      return void openPage('home')
    case 'search':
      void openPage('home')
      app.querySelector('textarea')?.select()
      return
    case 'all':
      query = ''
      break
    case 'retry':
      return void openPage('library')
    case 'writing':
    case 'literature':
    case 'draft':
      return void openPage(id)
    case 'item':
      review.select(button.dataset.item!)
      break
    case 'claim-0':
    case 'claim-1':
      review.inspected = Number(id.at(-1))
      review.error = ''
      break
    case 'keep':
    case 'correct':
      review.decide(id === 'correct')
      break
    case 'simulate':
      review.simulate()
      break
    case 'cancel':
      review.cancel()
      break
    case 'revise':
      review.copy = undefined
      review.stage = 'select'
      break
    case 'replay':
      review.cancel()
      review.replay = true
      return void run(review.station ? 'audit' : 'scan')
    case 'cloud-send':
      if (app.querySelector<HTMLInputElement>('#approve')?.checked) void run(id)
      return
    case 'scan':
    case 'audit':
    case 'prepare':
    case 'restore':
    case 'cloud-preview':
      return void run(id)
  }
  render()
  if (id === 'item' || id?.startsWith('claim-'))
    Array.from(app.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.dataset.action === id && b.dataset.item === button.dataset.item)
      ?.focus({ preventScroll: true })
}
window.addEventListener('pagehide', () => review.cancel())
render()
