import './guide.css'
import stories from './stories.json'
import { board, type Language } from './board'
import type { Topic } from './drawings'

const topics = Object.keys(stories) as Topic[]
const glyph = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`

export function openGuide(topic: Topic, lang: Language, standalone = false) {
  if (document.getElementById('sketch')) return
  const portable = standalone && location.pathname !== '/guide.html'
  const dialog = document.createElement('dialog')
  dialog.id = 'sketch'
  dialog.classList.toggle('standalone', standalone)
  dialog.setAttribute('aria-labelledby', 'sketch-title')
  document.body.append(dialog)
  const narrow = matchMedia('(max-width: 740px) and (orientation: portrait)')
  const t = (en: string, zh: string) => (lang === 'zh' ? zh : en)
  function redraw() {
    dialog.querySelector('.picture')!.innerHTML = board(topic, lang, narrow.matches)
  }
  function render() {
    const story = stories[topic][lang]
    dialog.lang = lang === 'zh' ? 'zh-CN' : 'en'
    if (standalone) document.title = story.title + ' | ResearchVault'
    dialog.innerHTML = `<div class="notebook">
      <div class="bar">
        <b>${glyph('M4 16L16 4Q18 2 21 6L9 19L3 21ZM14 6L18 10M4 16L9 19')}ResearchVault</b>
        <nav aria-label="${t('Features', '功能')}">${topics.map((key) => `<button data-topic="${key}" aria-pressed="${topic === key}">${stories[key][lang].tab}</button>`).join('')}</nav>
        <div class="extras"><button data-do="language">${t('中文', 'EN')}</button>
        ${portable ? '' : `<button data-do="close" aria-label="${t('Close guide', '关闭图解')}">${glyph('M6 6L18 18M6 18L18 6')}</button>`}</div>
      </div>
      <div class="paper">
        <h2 id="sketch-title"><span>${story.title}</span></h2>
        <div class="picture"></div>
      </div>
    </div>`
    redraw()
  }
  dialog.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.dataset.do === 'close') return dialog.close()
    if (button.dataset.topic) topic = button.dataset.topic as Topic
    if (button.dataset.do === 'language') lang = lang === 'en' ? 'zh' : 'en'
    render()
    dialog
      .querySelector<HTMLButtonElement>(
        button.dataset.topic ? '[aria-pressed=true]' : '[data-do=language]',
      )!
      .focus()
  }
  dialog.onkeydown = (event) => event.stopPropagation()
  if (portable) dialog.oncancel = (event) => event.preventDefault()
  dialog.onclose = () => {
    narrow.removeEventListener('change', redraw)
    dialog.remove()
    if (standalone && !portable) location.replace('/?from=venue')
  }
  render()
  narrow.addEventListener('change', redraw)
  dialog.showModal()
}
