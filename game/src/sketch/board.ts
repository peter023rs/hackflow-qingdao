import { drawings, type Topic } from './drawings'
import stories from './stories.json'

export type Language = 'en' | 'zh'
const colors = ['#ffd66a', '#a6ceff', '#ffd66a', '#d6b9ff', '#a6ceff', '#8de3be']
const notes = {
  privacy: [
    ['on device', '仅限本机'],
    ['local key', '密钥留在本机'],
    ['masked reply', '脱敏回复'],
  ],
  citations: [
    ['local index', '本机索引'],
    ['local search', '本机检索'],
    ['open the PDF', '打开原文'],
  ],
  science: [
    ['local data', '本机数据'],
    ['subtract', '逐行相减'],
    ['check MAE', '复核 MAE'],
  ],
}
export function board(topic: Topic, lang: Language, narrow: boolean) {
  const story = stories[topic][lang]
  const places = narrow
    ? [
        [141, 89],
        [459, 89],
        [459, 359],
        [141, 359],
        [141, 629],
        [459, 629],
      ]
    : [
        [184, 95],
        [560, 95],
        [936, 95],
        [936, 376],
        [560, 376],
        [184, 376],
      ]
  const [w, h] = narrow ? [600, 784] : [1120, 534]
  const text = notes[topic].map((pair) => pair[lang === 'zh' ? 1 : 0])
  const steps = places
    .map(([x, y], i) => {
      const [px, py] = places[Math.max(i - 1, 0)]
      const turn = x === px,
        right = x > px
      const direction = turn ? (x > w / 2 ? 1 : -1) : right ? 1 : -1
      const horizontal = narrow
        ? 'M0 0Q50 -26 103 -2m-15 -18l17 19 -24 7'
        : i === 2 || i === 5
          ? 'M0 0C43 46 95 5 72 -15C51 -32 38 30 154 0m-21 -10l23 9 -14 20'
          : 'M0 0Q67 -43 154 1m-16 -19l18 20 -25 5'
      const bend = narrow
        ? 'M0 0C52 29 50 101 9 137m1 -25l-3 28 26 -6'
        : 'M0 0C57 28 65 144 6 191m1 -25l-4 28 26 -4'
      const fromX = px + direction * (turn ? (narrow ? 87 : 108) : narrow ? 107 : 110)
      const fromY = py + (turn ? 38 : 0)
      const arrow =
        i === 0
          ? ''
          : `<g id="${topic}-arrow-${i}"><title>${story.labels[i - 1]} → ${story.labels[i]}</title>
     <path class="arrow" transform="translate(${fromX} ${fromY}) scale(${direction} 1)" d="${turn ? bend : horizontal}" fill="none" stroke="#243859" stroke-width="4.5"/></g>`
      const jot = i === 1 ? text[0] : i === 2 ? text[1] : i === 4 ? text[2] : ''
      const note =
        !narrow && jot
          ? `<text class="jot" transform="translate(${i === 4 ? 188 : -188} -44) rotate(-4)">${jot}</text>`
          : ''
      const title = story.labels[i]
      const size = lang === 'zh' ? 24 : narrow ? 23 : 26
      return `<g data-step="${i}" id="${topic}-step-${i + 1}">
     <title>${title} · ${story.details[i]}</title>${arrow}
     <g transform="translate(${x} ${y})">
       <g class="drawing" id="ink-${topic}-${i}">${drawings[topic][i]}</g>
       ${note}
       <g transform="translate(${topic === 'citations' && i === 3 ? -50 : -103} -61) rotate(-8)"><path d="M-17 0C-16 -22 18 -24 17 1C15 21 -19 23 -17 0Z" stroke="#223353" stroke-width="2.9" fill="${colors[i]}"/><text y="8" font-size="21">${i + 1}</text></g>
       <text font-size="${size}" y="102">${title}</text>
       <text class="detail" y="129">${story.details[i]}</text>
     </g>
   </g>`
    })
    .join('')
  return `<svg class="sheetArt" role="img" aria-label="${story.labels.map((label, i) => label + ' · ' + story.details[i]).join(' → ')}" viewBox="0 0 ${w} ${h}" fill="#1c3051" text-anchor="middle" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${steps}</svg>`
}
