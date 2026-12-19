import { box, group, lit, plane, type Parent } from '../geometry'
import { attendee } from './attendee'
import { station, table } from './furniture'
import { print } from './graphics'
import { judgeDesk } from './layout'
import { shadow, trim, alloy, graphite } from './materials'

export function judgeStand(parent: Parent) {
  const root = group(parent, judgeDesk.x, 0, judgeDesk.z)
  const judge = attendee(root, 'aisle', { en: 'Lan', coat: '#264fa6' })
  judge.root.rotation.y = Math.PI
  shadow(judge.root, 0, 0, 0.88, 0.72)
  const counter = group(root, 0, 0, 0.62)
  table(counter, 1.94, 0.62, true)
  station(group(counter, 0.42, 0.75, -0.09), 11, false, true)

  const banner = print('practice-judge', 640, 1600, (c) => {
    const blue = c.createLinearGradient(0, 0, 640, 1600)
    blue.addColorStop(0, '#122342')
    blue.addColorStop(1, '#2259b4')
    c.fillStyle = blue
    c.fillRect(0, 0, 640, 1600)
    c.fillStyle = '#ffcf94'
    c.font = 'bold 32px monospace'
    c.fillText('HACKFLOWS  /  S1', 52, 112)
    c.fillStyle = '#ffffff'
    c.font = 'bold 132px Arial'
    c.fillText('AStudio', 43, 330)
    c.font = '42px Arial'
    c.fillText('Practice judge', 52, 410)
    c.fillText('模拟评委', 52, 480)
    for (let i = 0; i < 32; i++) {
      c.strokeStyle = 'rgba(157,219,255,0.63)'
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(-20, 815 + i * 21)
      c.bezierCurveTo(220, 680 + i * 35, 310, 1560 - i * 28, 670, 970 - i * 10)
      c.stroke()
    }
  })
  box(root, trim, -0.77, 1.12, -0.25, 0.89, 2.24, 0.06)
  plane(root, banner, -0.77, 1.12, -0.215, 0.88, 2.22)
  // Same print on the reverse, with a brushed cassette, rails and short
  // stabilizers visible when walking up from the auditorium.
  plane(root, banner, -0.77, 1.12, -0.285, 0.88, 2.22).rotation.y = Math.PI
  for (const side of [-1, 1]) {
    box(root, graphite, -0.77 + side * 0.448, 1.119, -0.25, 0.015, 2.232, 0.072)
    box(root, alloy, -0.77 + side * 0.31, 0.019, -0.25, 0.042, 0.036, 0.456, true)
    box(root, trim, -0.77 + side * 0.31, 0.013, -0.457, 0.05, 0.026, 0.045, true)
    shadow(root, -0.77 + side * 0.31, -0.25, 0.41, 0.694)
  }
  box(root, alloy, -0.77, 0.064, -0.25, 0.956, 0.104, 0.144, true)
  box(root, alloy, -0.77, 2.23, -0.25, 0.91, 0.026, 0.083, true)
  shadow(root, -0.77, -0.25, 1.42, 0.53)
  box(root, lit(0xffcf94), -0.77, 2.24, -0.25, 0.89, 0.013, 0.065)
  box(counter, trim, 0, 0.39, 0.29, 1.91, 0.67, 0.025)
  plane(
    counter,
    print('judge-counter', 1200, 400, (c) => {
      c.fillStyle = '#152c53'
      c.fillRect(0, 0, 1200, 400)
      c.fillStyle = '#ffcf94'
      c.font = 'bold 52px monospace'
      c.fillText('J  /  RESEARCH', 80, 122)
      c.fillStyle = '#fff'
      c.font = 'bold 134px Arial'
      c.fillText('AStudio', 70, 300)
    }),
    0,
    0.39,
    0.305,
    1.9,
    0.65,
  )
  return { root, judge }
}
