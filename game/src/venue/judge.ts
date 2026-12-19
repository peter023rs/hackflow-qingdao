import { esc, icon, lang, tr } from '../ui'
import './judge.css'

const site = 'https://agent.xfyun.cn/overview/'
const plugins = 'https://agent.xfyun.cn/studio-guide/features#插件中心'
type Message = { speaker: 'player' | 'visitor'; line: string }
type Reply = { local: boolean; line: string; sources: { title: string; url: string }[] }
type Evidence = { quote: string; sources: { file: string; page: number }[] }
export const booth = document.createElement('dialog')
booth.id = 'judge'
booth.setAttribute('aria-labelledby', 'judge-title')
document.body.append(booth)

export function visitJudge(onReply: () => void) {
  const session = new AbortController()
  const history: Message[] = []
  const prompt = tr(
    'Use the fictional example library only. What percentage of rainfall did green roofs retain during small storms? Quote the exact sentence, PDF filename and page.',
    '仅使用虚构示例库。小雨时绿色屋顶保留了多少比例的雨水？请给出英文原句、PDF 文件名和页码。',
  )
  const mac = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2
  booth.innerHTML = `
    <div class="judge-head">
      <div><small>${tr('LAN  /  PRACTICE JUDGE', '小岚  /  模拟评委')}</small>
      <h2 id="judge-title">${tr('AStudio booth', 'AStudio 展台')}</h2></div>
      <button id="judge-close" aria-label="${tr('Leave booth', '离开展台')}">${icon('close')}</button>
    </div>
    <div class="judge-switch">
      <button id="judge-chat" aria-pressed="true">${tr('Talk to Lan', '和小岚聊聊')}</button>
      <button id="judge-try" aria-pressed="false">${tr('Citation challenge', '引文挑战')}</button>
    </div>
    <section id="judge-conversation">
      <div id="judge-log" role="log">
        <p>${tr('I’m Lan, a fictional judge. Pitch your idea and I’ll ask a follow-up, or ask me about iFlytek and AStudio.', '我是模拟评委小岚。介绍一下你的项目，我会追问一个问题。也可以问我关于科大讯飞和 AStudio 的问题。')}</p>
        <div id="judge-ideas">${[tr('What is AStudio?', 'AStudio 是什么？'), tr('Who founded iFlytek?', '谁创立了科大讯飞？'), tr('How do Skills and MCP work together?', '技能和 MCP 如何配合？')].map((q) => `<button>${q}</button>`).join('')}</div>
      </div>
      <form><input maxlength="180" autofocus required autocomplete="off" aria-label="${tr('Ask Lan', '提问小岚')}" placeholder="${tr('Ask a question or pitch an idea…', '输入问题或项目简介…')}"><button class="main" aria-label="${tr('Send', '发送')}">${icon('arrow')}</button></form>
      <small>${tr('Local chat · Practice only. Keep private information out.', '本地对话 · 仅供练习，请勿输入隐私信息。')}</small>
    </section>
    <section id="judge-task" hidden>
      <div class="judge-row"><a href="http://127.0.0.1:8769/" target="_blank" rel="noopener">${tr('Try the public paper audit ↗', '核查公开论文 ↗')}</a>
      <small>${tr('Check a translation score with @researchvault-public', '用 @researchvault-public 核查翻译得分')}</small></div>
      <h3>${tr('Check the evidence', '查找证据')}</h3>
      <p>${tr('How much rainfall did green roofs retain during small storms? Find the original sentence in this fictional study.', '小雨时绿色屋顶保留了多少比例的雨水？在这篇虚构论文里找到原句。')}</p>
      <div class="judge-row"><button class="main" id="judge-run">${tr('Run ResearchVault locally', '本地运行 ResearchVault')}</button>
      <a href="/papers/Vega-2024.pdf#page=2" target="_blank" rel="noopener">Vega-2024.pdf ↗</a></div>
      <output id="judge-evidence" role="status"></output>
      <h3>${tr('Try it in AStudio Desktop', '在 AStudio 桌面端体验')}</h3>
      <p>${tr('In a new task, type @ and choose', '在新任务中输入 @ 并选择')} <b>researchvault-citations</b>${tr(' with the example library enabled. Paste this prompt and compare the evidence.', '，使用示例库。粘贴下方提示词，对比两边的证据。')}</p>
      <blockquote>${prompt}</blockquote>
      <div class="judge-row"><button id="judge-copy">${tr('Copy prompt', '复制提示词')}</button>
      ${mac ? `<button id="judge-open">${tr('Open AStudio', '打开 AStudio')} ↗</button>` : ''}</div>
      <output id="judge-status" role="status"></output>
      <div class="judge-row"><a href="${site}" target="_blank" rel="noopener">${tr('Get AStudio', '下载 AStudio')} ↗</a>
      <a href="${plugins}" target="_blank" rel="noopener">${tr('Plugin guide', '插件指南')} ↗</a></div>
    </section>`
  const get = (id: string) => booth.querySelector<HTMLElement>('#judge-' + id)!
  const form = booth.querySelector('form')!
  const input = form.querySelector('input')!
  const send = form.querySelector('button')!
  const log = get('log')
  const post = async <T>(action: string, data: object): Promise<T> => {
    const res = await fetch('/mission/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RV': 'local' },
      body: JSON.stringify(data),
      signal: AbortSignal.any([session.signal, AbortSignal.timeout(action === 'judge' ? 60000 : 25000)]),
    })
    if (!res.ok) throw Error('Unavailable')
    return res.json()
  }
  get('close').onclick = () => booth.close()
  booth.addEventListener('close', () => session.abort(), { once: true })
  function switchTo(task: boolean) {
    get('conversation').hidden = task
    get('task').hidden = !task
    get('chat').setAttribute('aria-pressed', String(!task))
    get('try').setAttribute('aria-pressed', String(task))
    if (!task) {
      input.focus()
      log.scrollTop = log.scrollHeight
    }
  }
  get('chat').onclick = () => switchTo(false)
  get('try').onclick = () => switchTo(true)
  get('ideas')
    .querySelectorAll('button')
    .forEach((button) => {
      button.onclick = () => {
        input.focus()
        input.value = button.textContent
        form.requestSubmit()
      }
    })
  form.onsubmit = async (event) => {
    event.preventDefault()
    const line = input.value.trim()
    if (!line || send.disabled) return
    const language = /\p{Script=Han}/u.test(line) ? 'zh' : /[a-z]/i.test(line) ? 'en' : lang
    input.value = ''
    send.disabled = true
    get('ideas').hidden = true
    const question = document.createElement('p')
    question.textContent = line
    question.className = 'judge-player'
    const reply = document.createElement('p')
    reply.textContent = tr('Lan is reading…', '小岚正在阅读…')
    log.append(question, reply)
    log.scrollTop = log.scrollHeight
    const message: Message = { speaker: 'player', line }
    try {
      const result = await post<Reply>('judge', { language, history: [...history, message].slice(-8) })
      if (session.signal.aborted) return
      onReply()
      reply.textContent = result.line
      const credit = document.createElement('small')
      credit.textContent = result.local
        ? 'Spark X2.6-4B'
        : tr('Offline · reference notes', '离线 · 资料摘录')
      for (const source of result.sources) {
        const link = document.createElement('a')
        link.href = source.url
        link.target = '_blank'
        link.rel = 'noopener'
        link.textContent = source.title + ' ↗'
        credit.append(link)
      }
      reply.append(credit)
      history.push(message, { speaker: 'visitor', line: result.line.slice(0, 180) })
      history.splice(0, Math.max(0, history.length - 8))
    } catch {
      reply.textContent = tr(
        'No reply. Check the game server and try again.',
        '未收到回复，请检查游戏服务并重试。',
      )
    } finally {
      log.scrollTop = log.scrollHeight
      send.disabled = false
    }
  }
  const run = get('run') as HTMLButtonElement
  const evidence = get('evidence')
  run.onclick = async () => {
    run.disabled = true
    evidence.textContent = tr('Searching the sample papers…', '正在检索示例论文…')
    try {
      const { answer } = await post<{ answer: Evidence | null }>('judge-example', {})
      const source = answer?.sources.find((s) => s.file === 'Vega-2024.pdf')
      if (!answer || !source) throw Error('No match')
      evidence.innerHTML = `<blockquote>${esc(answer.quote)}</blockquote><small>ResearchVault · Vega-2024.pdf · ${tr('Page ', '页码 ')}${source.page}</small>`
    } catch {
      evidence.textContent = tr(
        'No verified quote. Open the PDF to check page 2 or retry with Spark running.',
        '没有核实到原句。请查看 PDF 第 2 页，或启动星火后重试。',
      )
    } finally {
      run.disabled = false
    }
  }
  const status = get('status')
  get('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      status.textContent = tr(
        'Copied. Paste into a new AStudio task.',
        '已复制，请粘贴到 AStudio 新任务中。',
      )
    } catch {
      status.textContent = tr('Select and copy the prompt above.', '请手动选择并复制上方提示词。')
    }
  }
  if (mac)
    get('open').onclick = async () => {
      const result = await post<{ opened: boolean }>('open-astudio', { open: 'desktop' }).catch(
        () => null,
      )
      status.textContent = result?.opened
        ? tr('Switch to AStudio and paste the prompt.', '切换到 AStudio 并粘贴提示词。')
        : tr('Open AStudio manually or download it below.', '请手动打开 AStudio，或从下方下载。')
    }
  booth.showModal()
}
