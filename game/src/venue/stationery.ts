import * as T from 'three'
import { texture } from '../geometry'

// All screens use fictional, local content. One texture per activity is shared
// across the room and remains legible down to the scale of a single key.
function screen(draw: (ctx: CanvasRenderingContext2D) => void) {
  return new T.MeshBasicMaterial({ map: texture(768, 480, draw), toneMapped: false })
}

function editor(c: CanvasRenderingContext2D, light: boolean) {
  const background = light ? '#edece6' : '#18202e'
  const ink = light ? '#33485d' : '#a3b0c5'
  c.fillStyle = background
  c.fillRect(0, 0, 768, 480)
  c.fillStyle = light ? '#d3d7db' : '#101826'
  c.fillRect(0, 0, 158, 480)
  c.fillRect(0, 0, 768, 30)
  c.fillStyle = ink
  c.font = '14px monospace'
  c.fillText('EXPLORER', 15, 21)
  c.fillText('×   workspace.ts      README.md', 174, 21)
  const files = [
    '⌄  workspace',
    '  ›  public',
    '  ⌄  src',
    '     index.ts',
    '     app.ts',
    '     view.ts',
    '     types.ts',
    '     workspace.ts',
    '     main.css',
    '  ›  tests',
    '  README.md',
    '  index.html',
  ]
  files.forEach((file, row) => c.fillText(file, 12, 58 + 21 * row))
  const source = [
    'import { trace } from "./scene"',
    'import { Vector3 } from "three"',
    '',
    'export function intersect(ray: Ray, boxes: Bounds[]) {',
    '  let nearest = Infinity',
    '  let hit = null',
    '  for (const box of boxes) {',
    '    const distance = trace(ray, box)',
    '    if (distance >= 0 && distance < nearest) {',
    '      nearest = distance',
    '      hit = box',
    '    }',
    '  }',
    '  return { hit, nearest }',
    '}',
    '',
    'export const up = new Vector3(0, 1, 0)',
  ]
  source.forEach((line, row) => {
    const y = row * 19 + 54
    c.fillStyle = ink
    c.fillText(String(row + 1), 170, y)
    let x = 203
    for (const part of line.split(/(import|export|const|let|for|of|from|function|return|if|".*?")/g)) {
      c.fillStyle =
        part[0] === '"'
          ? light
            ? '#227359'
            : '#ace597'
          : /^[a-z]+$/.test(part)
            ? light
              ? '#862b66'
              : '#d394d6'
            : ink
      c.fillText(part, x, y)
      x += c.measureText(part).width
    }
  })
  c.fillStyle = light ? '#e2e4e6' : '#101826'
  c.fillRect(158, 390, 610, 90)
  c.fillStyle = ink
  c.fillText('PROBLEMS     OUTPUT     TERMINAL', 174, 409)
  c.fillText('$ npm run build', 174, 436)
  c.fillStyle = light ? '#0b7756' : '#49ca96'
  c.fillText('✓  compiled successfully', 174, 456)
  c.fillStyle = '#336a98'
  c.fillRect(0, 468, 768, 12)
}

function slides(c: CanvasRenderingContext2D) {
  c.fillStyle = '#c9cdd4'
  c.fillRect(0, 0, 768, 480)
  c.fillStyle = '#fafafc'
  c.fillRect(0, 0, 768, 46)
  c.fillStyle = '#4d5563'
  c.font = '14px sans-serif'
  c.fillText(
    '  File      Edit      View      Insert      Slide      Arrange      Tools      Help',
    12,
    27,
  )
  const sky = c.createLinearGradient(191, 60, 438, 426)
  sky.addColorStop(0, '#303c60')
  sky.addColorStop(0.74, '#778db5')
  sky.addColorStop(1, '#f7b47c')
  c.fillStyle = sky
  c.fillRect(145, 82, 600, 338)
  c.fillStyle = '#ffffff'
  c.font = 'bold 51px Arial'
  c.fillText('HackFlows S1', 188, 232)
  c.font = '19px Arial'
  c.fillText('Qingdao    /    2026', 192, 273)
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i === 0 ? '#63789b' : '#fff'
    c.fillRect(11, 62 + i * 78, 110, 62)
    c.fillStyle = i === 0 ? '#fff' : '#8c99b9'
    for (let j = 0; j < 4; j++) c.fillRect(25, 73 + i * 78 + j * 10, j === 0 ? 65 : 50, j === 0 ? 5 : 2)
  }
}

function skyline(c: CanvasRenderingContext2D) {
  const gradient = c.createLinearGradient(0, 0, 420, 480)
  gradient.addColorStop(0, '#542751')
  gradient.addColorStop(0.64, '#e78358')
  gradient.addColorStop(1, '#f5c98e')
  c.fillStyle = gradient
  c.fillRect(0, 0, 768, 480)
  c.fillStyle = '#ffe3c4'
  c.beginPath()
  c.arc(560, 267, 51, 0, Math.PI * 2)
  c.fill()
  for (let row = 0; row < 3; row++) {
    c.fillStyle = ['#a3485a', '#713957', '#322645'][row]
    for (let x = 0; x < 768; x += 21)
      c.fillRect(x, 295 + 59 * row + Math.sin(x / 67 + row) * 30 - Math.cos(x * 0.81) * 17, 22, 240)
  }
  c.fillStyle = '#fff'
  c.font = '60px sans-serif'
  c.fillText('10:26', 304, 170)
  c.font = '16px sans-serif'
  c.fillText('Saturday, December 19', 301, 199)
}
export const screens = [
  screen((c) => editor(c, false)),
  screen(slides),
  screen((c) => editor(c, true)),
  screen(skyline),
]

type Key = [string, number]
const row = (names: string): Key[] => names.split(' ').map((name) => [name, 1])
export const keyLayout: Key[][] = [
  [['esc', 1.5], ...row('F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12'), ['●', 1.5]],
  [...row('` 1 2 3 4 5 6 7 8 9 0 - ='), ['delete', 2]],
  [['tab', 1.5], ...row('Q W E R T Y U I O P [ ]'), ['\\', 1.5]],
  [['caps lock', 1.85], ...row("A S D F G H J K L ; '"), ['return', 2.15]],
  [['shift', 2.35], ...row('Z X C V B N M , . /'), ['shift', 2.65]],
  [['fn', 1], ['ctrl', 1], ['opt', 1], ['cmd', 1.25], [' ', 5.5], ['cmd', 1.25], ...row('opt ◀ ▲ ▶')],
]
export const keys = new T.MeshStandardMaterial({
  map: texture(1500, 600, (c) => {
    c.fillStyle = '#0f1014'
    c.fillRect(0, 0, 1500, 600)
    keyLayout.forEach((keys, j) => {
      let x = 0
      for (const [name, size] of keys) {
        const y = j * 100
        c.fillStyle = '#626469'
        c.beginPath()
        c.roundRect(x + 4, y + 3, size * 100 - 8, 91, 10)
        c.fill()
        const face = c.createLinearGradient(0, y + 6, 0, y + 96)
        face.addColorStop(0, '#34373d')
        face.addColorStop(0.8, '#2c2d30')
        face.addColorStop(1, '#191a1d')
        c.fillStyle = face
        c.beginPath()
        c.roundRect(x + 4, y + 6, size * 100 - 8, 90, 10)
        c.fill()
        c.fillStyle = '#f0f2f4'
        c.font = (name.length > 1 ? 19 : 30) + 'px Arial'
        c.textAlign = 'center'
        c.fillText(name, x + size * 50, y + 57)
        x += size * 100
      }
    })
  }),
  roughness: 0.57,
})

export const notes = new T.MeshStandardMaterial({
  roughness: 0.87,
  map: texture(480, 660, (c) => {
    c.fillStyle = '#fffcef'
    c.fillRect(0, 0, 480, 660)
    c.fillStyle = '#becbd7'
    for (let y = 80; y < 648; y += 32) c.fillRect(14, y, 453, 1.7)
    c.fillStyle = '#214777'
    c.font = 'italic 31px serif'
    c.fillText('Demo    /    Saturday', 43, 73)
    c.font = 'italic 25px serif'
    c.fillText('1   draft', 40, 145)
    c.fillText('2   source  +  page', 40, 180)
    c.fillText('3   check figures', 40, 210)
    c.fillText('30%   →   13% ?', 80, 300)
    c.strokeStyle = '#af4b34'
    c.lineWidth = 3
    c.beginPath()
    c.ellipse(236, 292, 46, 23, -0.12, 0, 2 * Math.PI)
    c.stroke()
    c.fillStyle = '#818eae'
    for (let i = 0; i < 6; i++) c.fillRect(37 + i * 53, 538 - 12 * i, 37, 36 + 12 * i)
  }),
})
