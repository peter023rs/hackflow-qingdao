export const ui = document.querySelector<HTMLElement>('#ui')!
export const tools = document.querySelector<HTMLElement>('#tools')!
export const settings = document.querySelector<HTMLDialogElement>('#settings')!
export const caption = document.querySelector<HTMLElement>('#caption')!
export let lang: 'en' | 'zh' = localStorage.getItem('vault-lang') === 'zh' ? 'zh' : 'en'
export function changeLanguage(language: 'en' | 'zh') {
  lang = language
  localStorage.setItem('vault-lang', lang)
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
}
changeLanguage(lang)
export const tr = (en: string, zh: string) => (lang === 'en' ? en : zh)
export const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icons = {
  systems:
    '<path d="m12 2 4 2.3v4.5L12 11 8 8.8V4.3L12 2ZM5 14l4 2.3v4L5 22l-4-1.7v-4L5 14Zm14 0 4 2.3v4L19 22l-4-1.7v-4l4-2.3ZM12 11v3m-7 0v-2h14v2"/>',
  database:
    '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  chart: '<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V8"/>',
  activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  back: '<path d="M21 12H4m6-6-6 6 6 6"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  settings:
    '<path d="M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  fullscreen: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  exit: '<path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  play: '<path d="m6 4 13 8-13 8z" fill="currentColor"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  book: '<path d="M12 6c-4-3-6-2-10-2v14c4 0 6-1 10 2 4-3 6-2 10-2V4c-4 0-6-1-10 2v14"/>',
  target: '<circle cx="12" cy="12" r="8"/><path d="M2 12h6m8 0h6M12 2v6m0 8v6"/>',
  skip: '<path d="m5 5 11 7-11 7zM19 5v14"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v5h5M8 12h8m-8 4h5"/>',
  external: '<path d="M13 4h7v7M9 15 20 4M9 5H4v15h15v-5"/>',
}
export const icon = (name: keyof typeof icons) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name] +
  '</svg>'
const control = (name: keyof typeof icons, title: string, action: string) =>
  '<button data-action="' +
  action +
  '" class="icon" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  icon(name) +
  '</button>'
export function toolbar(muted: boolean) {
  const quit = tr('Quit game', '退出游戏')
  tools.innerHTML = `<button class="systemsBtn" data-action="systems" aria-label="${tr('Systems', '系统架构')}" title="${tr('System diagrams and database', '架构图与数据库')} (G)">${icon('systems')}<span>${tr('Systems', '系统架构')}</span><kbd>G</kbd></button>
  <button class="language" data-action="lang" title="English / 简体中文">${tr('中文', 'EN')}</button>
  ${control(muted ? 'muted' : 'volume', muted ? tr('Unmute', '打开声音') : tr('Mute', '静音'), 'sound')}
  ${control('fullscreen', tr('Full screen', '全屏'), 'fullscreen')}
  ${control('settings', tr('Settings', '设置'), 'settings')}
  <button class="icon quitGame" data-action="quit" aria-label="${quit}" title="${quit}">${icon('exit')}<span>${tr('Quit', '退出')}</span></button>`
}
export const brand = '<div class="brand"><img src="/vault.svg" alt="">ResearchVault</div>'
export function title() {
  document.body.dataset.view = 'title'
  ui.innerHTML = `${brand}<section class="intro">
    <div class="eyebrow"><i></i>${tr('Vault 01  /  Research facility', '一号金库  /  研究中心')}</div>
    <h1>PROTOCOL<br><span>ZERO</span></h1>
    <p>${tr('Protect the data. Verify the truth.', '守护数据，验证真相。')}</p>
    <button class="primary launch" data-action="start">${icon('play')}${tr('Start mission', '开始任务')}${icon('arrow')}</button>
    <button class="guide" data-action="guide">${tr('How to play', '操作说明')}</button>
  </section>
  <footer><span class="status"><i></i>${tr('Local facility', '本机演示')}</span>
  <a class="venueLink" href="/venue.html">${tr('Meet LocalMind', '走进会场')}${icon('arrow')}</a>
  <span>${tr('Fictional research data', '虚构研究数据')}</span></footer>`
}
