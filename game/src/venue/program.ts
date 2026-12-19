import { MeshBasicMaterial } from 'three'
import { scan } from './materials'
import { tr } from '../ui'
import roster from './roster.json'

// The same slide drives the auditorium wall and the readable program view.
const files = ['opening', 'welcome', 'teams47', 'teams48', 'teams49']
const pages = files.map((file) => scan(file, 1, 1, false, 'art'))
export const stagePrint = new MeshBasicMaterial({ map: pages[0] })
stagePrint.color.setRGB(2.1, 2.3, 2.6)
const program = document.querySelector<HTMLDialogElement>('#program')!
const screen = program.querySelector('img')!
const find = program.querySelector('input')!
const results = program.querySelector('ol')!
const indicator = program.querySelector('output')!
const title = program.querySelector('h2')!
const previous = program.querySelector<HTMLButtonElement>('#previous')!
const next = program.querySelector<HTMLButtonElement>('#next')!
const close = program.querySelector<HTMLButtonElement>('#close-program')!
let index = 0

export function openProgram(redraw: () => void) {
  const titles = [
    tr('Opening ceremony', '开幕式'),
    tr('Welcome to Qingdao', '青岛见'),
    ...roster.map((_, i) => tr('Teams', '参赛队伍') + '   0' + (i + 1) + ' / 03'),
  ]
  close.ariaLabel = tr('Close program', '关闭会刊')
  previous.ariaLabel = tr('Previous slide', '上一页')
  next.ariaLabel = tr('Next slide', '下一页')
  find.placeholder = tr('Find a team', '搜索队名')
  find.ariaLabel = find.placeholder
  program.querySelector('small')!.textContent = tr('On the stage screen', '主舞台大屏')
  find.value = ''
  function show(i: number) {
    index = (i + pages.length) % pages.length
    title.textContent = titles[index]
    indicator.textContent = index + 1 + ' / ' + pages.length
    const photo = pages[index].image as HTMLImageElement | HTMLCanvasElement
    if (photo instanceof HTMLImageElement) screen.src = photo.src
    screen.hidden = photo instanceof HTMLCanvasElement
    screen.alt = titles[index]
    stagePrint.map = pages[index]
    results.replaceChildren()
    const query = find.value.trim().toLowerCase()
    roster.forEach((column, page) => {
      if (!query && index !== page + 2) return
      for (const name of column) {
        if (!name.toLowerCase().includes(query)) continue
        const item = document.createElement('li')
        if (query) {
          const button = document.createElement('button')
          button.textContent = name
          button.onclick = () => {
            find.value = ''
            show(page + 2)
            for (const row of results.children) if (row.textContent === name) row.classList.add('found')
          }
          item.append(button)
        } else item.textContent = name
        results.append(item)
      }
    })
    if (query && !results.children.length) {
      const empty = document.createElement('li')
      empty.textContent = tr('No matching team', '没有找到队伍')
      results.append(empty)
    }
    if (results.children.length) results.removeAttribute('hidden')
    else results.hidden = true
    results.scrollTop = 0
    redraw()
  }
  function step(direction: number) {
    find.value = ''
    show(index + direction)
  }
  previous.onclick = () => step(-1)
  next.onclick = () => step(1)
  close.onclick = () => program.close()
  find.oninput = () => show(index)
  program.onkeydown = (event) => {
    if (event.target === find) return
    if (event.key === 'ArrowLeft') step(-1)
    if (event.key === 'ArrowRight') step(1)
  }
  show(index)
  program.showModal()
}
