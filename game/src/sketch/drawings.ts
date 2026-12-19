// Each little ink drawing shares a 200 x 150 sketch area, centered at the origin.
export type Topic = 'privacy' | 'citations' | 'science'
const navy = '#1c3051',
  gold = '#ffda68',
  mint = '#85e3c4',
  blue = '#9bcbff',
  pink = '#ffaaa3',
  violet = '#c8b2ff'
const path = (d: string, fill = 'none', width = 3.7, stroke = navy) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const dot = (x: number, y: number, r: number, fill = navy) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const label = (x: number, y: number, words: string, size = 22, color = navy, angle = 0) =>
  `<text transform="translate(${x} ${y}) rotate(${angle})" font-size="${size}" fill="${color}">${words}</text>`
const group = (x: number, y: number, angle: number, body: string, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${body}</g>`
const star = (x: number, y: number, r = 1) =>
  group(x, y, 7, path('M0 -13Q1 -2 11 0Q2 1 0 13Q-2 2 -11 0Q-1 -2 0 -13Z', gold, 2.5), r)
const rays = (x: number, y: number, turn = 0) =>
  group(x, y, turn, path('M0 0l-7 -12M8 -5l1 -15M16 1l10 -11', 'none', 3.7, '#ef7357'))
const check = (x: number, y: number, r = 1) =>
  group(
    x,
    y,
    6,
    path('M-24 0C-24 -33 24 -31 24 0S-25 32 -24 0Z', mint) + path('M-11 0l8 9L14 -10', 'none', 5),
    r,
  )
const loose = (x: number, y: number, r: number, color: string) =>
  group(
    x,
    y,
    r,
    path('M-43 -55Q-43 -61 -36 -61L37 -59Q45 -59 45 -53L44 53Q44 62 37 61L-38 60Q-44 60 -44 53Z', color),
  )
const lines = (y: number) => path(`M-28 ${y}q26 -2 53 0m-53 13q17 1 41 0`, 'none', 3)
function documentSheet(word: string, color: string, size = 21) {
  return (
    path('M-45 -55Q-45 -62 -37 -62L22 -61L46 -37L45 54Q45 63 36 62L-38 61Q-45 61 -45 54Z', '#fffef9') +
    path('M22 -60L22 -43Q21 -36 28 -37L45 -37', color, 3) +
    path('M-29 -41l29 -1M-29 -30l39 1', 'none', 3) +
    path('M-32 -1l62 -2', 'none', 19, color) +
    label(0, 6, word, size) +
    lines(28)
  )
}
function pencil(x: number, y: number, angle: number) {
  return group(
    x,
    y,
    angle,
    path('M-10 -42Q-10 -50 -3 -50H4Q11 -50 11 -42L10 32L0 53L-10 31Z', gold, 3.3) +
      path('M-10 -33H11V-43Q11 -50 3 -50H-4Q-10 -50 -10 -42Z', pink, 3) +
      path('M-10 31L0 53L10 32Z', '#fff6df', 3) +
      path('M-3 46L0 52L3 46ZM-3 -25L-3 25', navy, 2.6),
  )
}
function key(x: number, y: number) {
  return group(
    x,
    y,
    29,
    path('M-16 -6C-24 -30 -59 -17 -50 8Q-39 28 -17 8L25 9L26 -4L14 -4L14 1L6 1L6 -6Z', gold, 3.5) +
      dot(-38, 1, 5, 'white') +
      path('M-39 -3q8 -1 5 6q-5 5 -8 -1q-1 -4 3 -5', 'none', 2.4),
  )
}
function magnifier(x: number, y: number, angle = 0) {
  return group(
    x,
    y,
    angle,
    path('M20 23L45 51Q52 58 59 50Q64 45 57 39L29 14Z', gold) +
      path('M-37 -2C-35 -50 36 -50 37 0C38 49 -40 49 -37 -2Z', blue) +
      path('M-28 0C-28 -38 28 -36 28 0C28 36 -29 36 -28 0Z', '#f2fcff', 3) +
      path('M-17 -6Q-14 -15 -6 -17', 'none', 4, '#76b7ed'),
  )
}
function bot() {
  return (
    path('M-10 -42L-11 -59M-57 -18C-81 -24 -81 19 -57 15M57 -18C81 -22 83 18 57 16', blue) +
    path('M-18 -62C-17 -75 1 -72 -3 -60Q-10 -48 -18 -62Z', gold) +
    path('M-59 -13Q-59 -45 -31 -44L32 -43Q60 -43 59 -15L58 15Q55 38 32 38L-30 38Q-61 37 -59 12Z', blue) +
    path('M-43 -14Q-42 -29 -26 -28L27 -28Q44 -27 43 -8L42 8Q41 23 26 22L-26 22Q-43 22 -43 7Z', '#fff') +
    dot(-22, -6, 5) +
    dot(22, -6, 5) +
    dot(-29, 5, 5, pink) +
    dot(29, 5, 5, pink) +
    path('M-9 2Q0 15 10 2', 'none', 3.5) +
    path('M-32 39L-33 49Q-31 62 -15 61L19 60Q35 60 32 38', blue) +
    label(0, 55, 'Spark', 18) +
    star(66, -48) +
    star(83, -31, 0.57)
  )
}
const shield =
  path('M1 -65Q30 -47 58 -46Q67 32 0 67Q-62 39 -58 -46Q-27 -48 1 -65Z', mint) +
  path('M0 -49Q25 -35 46 -34Q47 21 0 52Q-42 30 -44 -34Q-20 -37 0 -49Z', '#f6fffc', 2.7) +
  path('M-23 0L-5 19L27 -17', 'none', 8, '#108567')
const cloud =
  path(
    'M-57 33C-103 22 -86 -26 -54 -25C-51 -63 -3 -73 15 -44C42 -66 69 -40 62 -16C99 -9 91 34 60 34Q5 37 -57 33Z',
    violet,
  ) +
  path('M-67 -8Q-73 0 -68 9M-34 -33Q-27 -44 -15 -42', 'none', 5, 'white') +
  label(0, 7, 'GPT / API', 24) +
  pencil(61, 19, 31) +
  star(-67, -52, 0.8)
const note =
  group(-7, -2, -6, loose(8, 2, 9, blue) + documentSheet('Maya', pink, 22)) +
  pencil(57, 7, 20) +
  rays(-63, -30, -36)
const mask = group(-9, -1, 5, documentSheet('ID-01', gold)) + key(65, 40) + star(-73, -31, 0.83)
const restored =
  group(-4, -2, -4, documentSheet('Maya', mint)) +
  check(46, 37, 1.18) +
  star(-62, -39) +
  star(-77, -17, 0.6)
const docs =
  group(-15, 0, -12, loose(-6, 0, -4, blue) + loose(9, 1, 10, mint)) +
  group(8, 3, 7, documentSheet('PDF', pink, 24)) +
  rays(68, -37, 31)
const index =
  group(
    -2,
    4,
    -4,
    path('M-73 -35Q-38 -51 0 -31Q33 -53 74 -36L73 46Q36 31 0 52Q-36 33 -73 45Z', blue) +
      path('M-65 -48Q-32 -56 0 -37Q30 -57 65 -47L64 34Q29 24 0 43Q-30 24 -65 33Z', '#fff') +
      path(
        'M0 -36V42M-49 -25l31 5M-49 -10l30 5M-48 6l22 3M15 -20l31 -7M15 -5l33 -7M15 10l25 -5',
        'none',
        3,
      ) +
      path('M24 -47L24 -16L34 -25L44 -20L44 -52Z', pink, 3),
  ) + star(-67, -55, 0.75)
const search =
  group(-25, -4, -7, documentSheet('30%', pink, 19)) +
  magnifier(29, 1, -3) +
  label(29, 11, '?', 30) +
  rays(66, -38, 36)
const compare =
  group(0, 1, 4, bot(), 0.82) +
  group(
    -72,
    -14,
    -12,
    path(
      'M-38 -22Q-27 -36 30 -26Q47 -21 37 8Q35 18 21 17L25 31L6 19Q-34 23 -39 8Q-46 -8 -38 -22Z',
      pink,
      3,
    ) + label(0, 6, '30%', 23),
    0.84,
  ) +
  group(
    72,
    16,
    7,
    path('M-37 -22Q-25 -33 30 -25Q46 -21 39 7Q36 19 6 20L-21 29L-17 17Q-48 16 -37 -22Z', mint, 3) +
      label(0, 6, '13%', 23),
    0.84,
  )
const quote =
  group(-14, 0, -5, documentSheet('Lin', mint, 20)) +
  magnifier(32, -6, 4) +
  label(32, 2, '13%', 21) +
  star(-72, -38)
const fix = group(-4, 0, -5, documentSheet('13%', mint, 25)) + pencil(53, 2, 26) + check(-46, 42, 0.94)
// Three measured / predicted pairs from the fictional hardness example in rv_visual/tables.py.
const table =
  group(
    0,
    -3,
    -4,
    path(
      'M-75 -47Q-75 -59 -63 -59L63 -58Q76 -58 76 -46L75 50Q75 60 65 60L-64 59Q-75 59 -75 47Z',
      '#fff',
    ) +
      path('M-75 -31L-75 -47Q-75 -59 -63 -59L63 -58Q76 -58 76 -46V-31Z', mint, 3) +
      path('M0 -31V59M-74 -1H75M-74 29H75', 'none', 2.4) +
      dot(-60, -45, 3.6) +
      dot(-48, -45, 3.6) +
      dot(-36, -45, 3.6) +
      label(34, -38, 'CSV', 18) +
      [
        [100, 101],
        [110, 108],
        [120, 123],
      ]
        .map(
          ([measured, predicted], i) =>
            label(-37, i * 30 - 9, String(measured), 19) + label(37, i * 30 - 9, String(predicted), 19),
        )
        .join(''),
  ) + star(91, -45, 0.85)
const errors =
  [-1, 0, 1]
    .map((n, i) =>
      group(
        n * 56,
        n === 0 ? -13 : 8,
        n * 8,
        path(
          'M-26 -34Q-26 -39 -19 -39H20Q26 -39 26 -31L25 29Q25 36 19 36L-19 37Q-26 37 -25 30Z',
          [blue, pink, gold][i],
          3,
        ) + label(0, 9, ['+1', '−2', '+3'][i], 26),
      ),
    )
    .join('') + rays(67, -42, 20)
const calculator =
  group(
    -25,
    -1,
    -7,
    path('M-45 -48Q-45 -62 -31 -62H32Q46 -62 46 -48V49Q46 62 34 62H-34Q-45 62 -45 49Z', blue) +
      path('M-31 -46H31V-14H-31Z', '#fff', 3) +
      label(0, -21, '2.00', 23) +
      [-20, 0, 20]
        .map((x) => [1, 20, 39].map((y) => dot(x, y, 6.5, x === 20 ? gold : navy)).join(''))
        .join(''),
  ) + group(59, -9, 8, label(0, 0, '1+2+3', 21) + path('M-32 5H32', 'none', 2.5) + label(0, 30, '3', 23))
const flag =
  group(
    -8,
    0,
    -5,
    path('M-60 -44Q-58 -54 -48 -54H49Q61 -54 60 -42V43Q60 54 50 54H-51Q-60 54 -60 43Z', '#fff') +
      label(0, -18, '0.15', 26) +
      path('M-34 -23L33 -30', 'none', 4, '#d54c42') +
      path('M-34 18h69', 'none', 23, mint) +
      label(0, 26, '2.00', 26),
  ) +
  check(53, 36) +
  rays(63, -38, 14)
const graph =
  group(
    -8,
    -2,
    -4,
    path('M-71 -49V50H75M-69 3H68', 'none', 3.7) +
      path('M-54 2V-17H-29V2Z', blue, 3) +
      path('M-13 4V42H12V4Z', pink, 3) +
      path('M29 2V-55H54V2Z', mint, 3) +
      label(-42, -26, '+1', 19) +
      label(1, -7, '−2', 19) +
      label(42, 27, '+3', 19),
  ) +
  star(71, -47) +
  star(86, -24, 0.6)

export const drawings: Record<Topic, string[]> = {
  privacy: [note, bot(), mask, cloud, shield + star(67, -42) + key(68, 35), restored],
  citations: [docs, index, search, compare, quote, fix],
  science: [table, bot(), errors, calculator, flag, graph],
}
