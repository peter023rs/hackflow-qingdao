import * as T from 'three'
import { texture } from '../geometry'
import { team } from './layout'
import wallpaper from '../research/home-bg.png'

type Paint = (c: CanvasRenderingContext2D) => void
const art = import.meta.glob<string>('./art/*.jpg', {
  query: '?url&no-inline',
  eager: true,
  import: 'default',
})
export function print(name: string, w: number, h: number, draw: Paint) {
  const map = texture(w, h, draw)
  map.anisotropy = 8
  const material = new T.MeshBasicMaterial({ map, toneMapped: false })
  const url = art['./art/' + name + '.jpg']
  if (url)
    new T.TextureLoader().load(url, (image) => {
      // Printed vinyl and the cut-metal sign share this texture object.
      map.image.getContext('2d')!.drawImage(image.image, 0, 0, w, h)
      map.needsUpdate = true
    })
  return material
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function text(
  c: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  px: number,
  weight = 500,
  fill = '#fff',
  max = 4096,
) {
  c.fillStyle = fill
  c.font = weight + ' ' + px + 'px Arial, "PingFang SC", "Microsoft YaHei", sans-serif'
  c.fillText(s, x, y, max)
}
function wordmark(c: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.textAlign = 'left'
  c.fillStyle = '#fff'
  c.fill(
    new Path2D(
      'M0 0L0 -32L10 -32L10 -21L29 -21L29 -32L53 -32L45 -24L37 -24L37 -20L46 -20L39 -13L37 -13L37 0L28 0L28 -13L10 -13L10 0Z',
    ),
  )
  text(c, 'HackFlows', 61, 0, 43, 650)
  c.restore()
}

export const stagePrint = print('stage', 3072, 820, (c) => {
  // The curved, blue rim of the planet on the opening slide.
  const g = c.createLinearGradient(0, 0, 3000, 180)
  g.addColorStop(0, '#0e192f')
  g.addColorStop(0.6, '#101c35')
  g.addColorStop(1, '#03081a')
  c.fillStyle = g
  c.fillRect(0, 0, 3072, 820)
  const rand = random(52)
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = 'rgba(211,230,255,' + rand() * 0.7 + ')'
    c.fillRect(rand() * 3072, rand() * 820, rand() * 3, rand() * 3)
  }
  const rim = c.createRadialGradient(1450, 1530, 0, 1450, 1530, 1520)
  for (const [r, col] of [
    [0, '#071126'],
    [0.75, '#111e37'],
    [0.85, '#17365c'],
    [0.87, '#658cc6'],
    [0.873, '#d2f5ff'],
    [0.875, '#5cafff'],
    [0.88, '#2057ba'],
    [0.9, '#1c498099'],
    [1, '#00163200'],
  ] as const)
    rim.addColorStop(r, col)
  c.save()
  c.beginPath()
  c.rect(1450, 0, 1622, 820)
  c.clip()
  c.fillStyle = rim
  c.fillRect(1450, 0, 1622, 820)
  c.restore()
  const wash = c.createLinearGradient(1220, 0, 2300, 0)
  wash.addColorStop(0, '#0f1b33')
  wash.addColorStop(1, '#101e3400')
  c.fillStyle = wash
  c.fillRect(1350, 0, 950, 820)
  const flare = c.createRadialGradient(2540, 802, 3, 2540, 802, 390)
  flare.addColorStop(0, '#fff')
  flare.addColorStop(0.13, '#ffddbf')
  flare.addColorStop(0.35, '#ff957862')
  flare.addColorStop(1, '#e44e1900')
  c.fillStyle = flare
  c.fillRect(2100, 0, 970, 820)
  wordmark(c, 155, 98, 0.84)
  text(c, '千帆竞发  |  致敬敢于向前的勇气', 158, 325, 81, 650)
  text(c, 'HackFlows S1   ·   与创造者同行', 162, 416, 36, 500, '#cfdcf4')
  text(c, '2026.12.18 - 20     /     中国 · 青岛', 164, 738, 27, 500, '#93a8cd')
})
function seascape(c: CanvasRenderingContext2D, horizon: number) {
  const { width: w, height: h } = c.canvas
  const sky = c.createLinearGradient(0, 0, 0, horizon)
  for (const [r, col] of [
    [0, '#122055'],
    [0.34, '#364d88'],
    [0.64, '#9eacc1'],
    [0.88, '#ebbe6b'],
    [1, '#ef9250'],
  ] as const)
    sky.addColorStop(r, col)
  c.fillStyle = sky
  c.fillRect(0, 0, w, horizon)
  const sea = c.createLinearGradient(0, horizon, 0, h)
  sea.addColorStop(0, '#c48868')
  sea.addColorStop(0.44, '#73574e')
  sea.addColorStop(1, '#1c283b')
  c.fillStyle = sea
  c.fillRect(0, horizon, w, h - horizon)
  const rand = random(613)
  for (let i = 0; i < 14500; i++) {
    const x = rand() * w,
      y = rand(),
      fy = horizon + (h - horizon) * y
    const sw = (0.13 + y) * 142 * rand() + 7
    c.strokeStyle = rand() < 0.55 ? '#1c273f2a' : '#ffdc9d21'
    c.lineWidth = 0.4 + rand() * y * 3
    c.beginPath()
    c.moveTo(x, fy)
    c.quadraticCurveTo(x + sw * 0.5, fy + rand() * 7 * y, x + sw, fy - 2 * y)
    c.stroke()
  }
}
export const standee = print('poster', 600, 1680, (c) => {
  seascape(c, 1070)
  c.textAlign = 'center'
  wordmark(c, 196, 130, 0.74)
  text(c, 'HackFlows S1', 300, 565, 75, 550)
  text(c, '千  帆  竞  发', 300, 638, 31)
  text(c, '与 创 造 者 同 行', 300, 690, 20)
  text(c, '2026.12.18 - 20   /   中国 · 青岛', 300, 1500, 21)
})
export const signature = print('entrance', 2560, 1024, (c) => {
  seascape(c, 751)
  wordmark(c, 1136, 96, 1)
  c.textAlign = 'center'
  text(c, 'HackFlows·S1', 1280, 402, 149, 550)
  c.fillStyle = '#c8242d'
  c.fillRect(1778, 381, 20, 22)
  text(c, '千 帆 竞 发    ·    与 创 造 者 同 行', 1280, 493, 43)
  text(c, '2026.12.18 - 20    ·    中国 · 青岛', 1280, 552, 32)
  // Suggest marker signatures without reproducing participants' names.
  const rand = random(224)
  for (let i = 0; i < 174; i++) {
    const x = rand() * 2420 + 18,
      y = 95 + rand() * 597
    if (x > 610 && x < 1850 && y > 232 && y < 593) continue
    c.save()
    c.translate(x, y)
    c.rotate(rand() * 0.4 - 0.33)
    c.strokeStyle = y < 350 ? '#efe7de88' : '#25314b59'
    c.lineWidth = 0.63 + rand() * 1.15
    c.lineCap = 'round'
    c.scale(0.6 + rand() * 0.68, 0.7 + rand() * 0.64)
    c.transform(1, 0, rand() * 0.53 - 0.59, 1, 0, 0)
    for (let k = 0; k < 3; k++) {
      c.save()
      c.translate(k * 31, rand() * 8 - 3)
      for (let j = 0; j < 7; j++) {
        const sx = rand() * 23 - 5,
          sy = rand() * 29 - 18
        c.beginPath()
        c.moveTo(sx, sy)
        if (j % 3 === 0) c.quadraticCurveTo(sx + 7, sy - 1, 25, sy - 4)
        if (j % 3 === 1) c.quadraticCurveTo(sx - 4, sy + 12, sx + rand() * 10 - 4, 16)
        if (j % 3 === 2) c.bezierCurveTo(sx + 13, sy - 7, sx + 6, sy + 11, -3 + rand() * 25, 15)
        c.stroke()
      }
      c.restore()
    }
    if (rand() > 0.68) {
      c.beginPath()
      c.moveTo(-7, 26)
      c.quadraticCurveTo(46, 15, 109, 20)
      c.stroke()
    }
    c.restore()
  }
  c.fillStyle = '#13172c88'
  c.beginPath()
  c.roundRect(565, 788, 1430, 190, 22)
  c.fill()
  text(
    c,
    'HackFlows        CloudBase        AStudio        小智码        青岛城市学院',
    1280,
    861,
    35,
    600,
  )
  text(c, 'ASUS       OpenBuild        知乎科技       腾讯云开发者先锋       AI 大学堂', 1280, 934, 29)
})
export const messageWall = print('partners', 2048, 960, (c) => {
  seascape(c, 711)
  text(c, 'Bonjour!', 58, 102, 56, 700)
  text(c, '和创造者们，交个朋友', 59, 175, 29)
  wordmark(c, 1768, 77, 0.8)
  const rand = random(31)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 13 - j * 2; i++) {
      if (j === 2 && rand() < 0.35) continue
      c.save()
      c.translate(425 + i * 106 + rand() * 16, 178 + j * 138 + rand() * 38)
      c.rotate(rand() * 0.32 - 0.16)
      c.shadowColor = '#061124aa'
      c.shadowBlur = 8
      c.shadowOffsetY = 9
      c.fillStyle = '#e0e4eb'
      c.fillRect(0, 0, 95, 122)
      c.shadowBlur = c.shadowOffsetY = 0
      c.fillStyle = '#39405d'
      c.fillRect(7, 9, 48, 6)
      for (let n = 0; n < 10; n++) c.fillRect(8, 25 + 8 * n, rand() * 51 + 23, 1.5)
      c.restore()
    }
})
export const wayfinding = print('entry', 512, 680, (c) => {
  seascape(c, 420)
  wordmark(c, 32, 56, 0.54)
  text(c, '大会厅入口', 40, 222, 61, 500)
  text(c, 'HackFlows S1  /  青岛', 41, 274, 23)
  c.fillStyle = '#fff'
  c.fill(new Path2D('M75 470H410L339 400H370L457 484L370 568H339L410 497H75Z'))
  text(c, '请由此进入', 309, 620, 23)
})
export const receptionArrow = print('reception-arrow', 512, 724, (c) => {
  c.fillStyle = '#ecebe6'
  c.fillRect(0, 0, 512, 724)
  c.fillStyle = '#262731'
  c.fillRect(42, 67, 36, 8)
  text(c, 'HackFlows   /   S1', 44, 110, 19, 650, '#292a32')
  text(c, '签到处', 40, 262, 76, 600, '#252732')
  text(c, 'REGISTRATION', 44, 314, 22, 500, '#30323b')
  c.fillStyle = '#242631'
  c.fill(new Path2D('M63 523H389L316 453H356L443 539L356 621H316L389 549H63Z'))
})
export const address = print('address', 2048, 288, (c) => {
  c.textAlign = 'center'
  text(c, '青岛工业互联网会展中心', 1024, 168, 177, 700, '#eeeef1', 2010)
  text(
    c,
    'QINGDAO INDUSTRIAL INTERNET CONVENTION AND EXHIBITION CENTER',
    1024,
    254,
    55,
    650,
    '#f6f6f7',
    2012,
  )
})
export const exit = print('exit', 256, 92, (c) => {
  c.fillStyle = '#074334'
  c.fillRect(0, 0, 256, 92)
  text(c, '↖  安全出口', 12, 52, 38, 700, '#6bffad')
  text(c, 'E M E R G E N C Y   E X I T', 68, 76, 12, 600, '#75ffbc')
})
export const exhibit = print('exhibit', 512, 1200, (c) => {
  c.fillStyle = '#204698'
  c.fillRect(0, 0, 512, 1200)
  wordmark(c, 32, 88, 0.64)
  text(c, 'AI 开发者社区', 32, 218, 62, 650)
  text(c, '与创造者同行', 32, 290, 34)
  for (let i = 0; i < 3; i++) {
    c.fillStyle = '#e9f4ff'
    c.fillRect(29, 380 + 230 * i, 454, 202)
    for (let j = 0; j < 9; j++) {
      c.fillStyle = '#8399ba'
      c.fillRect(60, 420 + 230 * i + 15 * j, 330 + (j % 3) * 26, 4)
    }
  }
})
export const tableSign = (name: string) =>
  print(name === team.name ? 'team' : name, 1024, 384, (c) => {
    c.fillStyle = '#0d2247'
    c.fillRect(0, 0, 1024, 384)
    c.fillStyle = '#ff9e43'
    c.fillRect(0, 0, 20, 384)
    wordmark(c, 61, 91, 1.1)
    text(c, 'QINGDAO   /   S1', 664, 89, 32, 550, '#a2c7ff')
    text(c, name, 47, 313, 183, 650, '#fff', 932)
  })
// Match the laptop's splash screen to the workspace it opens.
const background = new Image()
function paintDesktop(c: CanvasRenderingContext2D) {
  c.fillStyle = '#edf2fa'
  c.fillRect(0, 0, 1536, 864)
  if (background.naturalWidth) c.drawImage(background, 0, 0, 1536, 864)
  c.textAlign = 'center'
  text(c, 'ResearchVault', 768, 466, 100, 750, '#16264d')
  text(c, 'L O C A L M I N D', 768, 542, 32, 600, '#1d4fc4')
}
const desktopMap = texture(1536, 864, paintDesktop)
desktopMap.anisotropy = 8
export const desktop = new T.MeshBasicMaterial({ map: desktopMap, toneMapped: false })
background.onload = () => {
  paintDesktop(desktopMap.image.getContext('2d')!)
  desktopMap.needsUpdate = true
}
background.src = wallpaper
