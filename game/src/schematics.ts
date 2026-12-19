// Isometric instruments for the two schematics. The surface and signal colours
// follow the active station, with a separate amber route for an external edit.
const stack = (y: number) =>
  `<g transform="translate(0 ${y})"><path d="M16 63 60 43 104 63V70L60 91 16 70Z" fill="#071e2d"/><path d="M16 63 60 43 104 63 60 84Z" fill="#103a4c"/><path d="M60 84V91M24 71l13 6" /></g>`
const page = `<path d="M39 15h34l10 11v45H39Z" fill="#0c2a3e"/><path d="M73 15v12h10M47 34h26M47 41h18M47 55h26M47 62h21"/><path d="M47 48h30" stroke-width="4"/>`
const check = `<circle cx="81" cy="57" r="15" fill="#072537" /><path d="m74 57 5 5 10-11" stroke-width="3"/>`
const instruments = {
  note: `<g transform="translate(-6 3) skewY(-5)">${page}</g><path d="M67 41h27v21H67z" fill="#132332"/><path d="M73 41v-6a7 7 0 0 1 14 0v6m-7 8v6" stroke-width="3"/>`,
  chip: `<path d="m25 38 35-17 35 17v13L60 68 25 51Z" fill="#082637"/><path d="m25 38 35 17 35-17M60 55v13"/><path d="m42 38 18-9 18 9-18 9Z" fill="currentColor"/>
  ${Array.from({ length: 6 }, (_, i) => `<path d="M${29 + i * 5} ${45 + i * 2.5}l-8 4v6M${91 - i * 5} ${45 + i * 2.5}l8 4v6"/>`).join('')}
  <path d="M60 24V6M50 28V15M70 28V15" stroke-dasharray="3 5"/>`,
  mask: `${page}<rect x="24" y="35" width="71" height="21" rx="4" fill="#051827"/><path d="M39 45h41" stroke-width="6" stroke-dasharray="5 4"/>`,
  gate: `<path d="M60 9c9 9 17 12 28 13v18c0 16-14 26-28 34C46 66 32 56 32 40V22c11-1 19-4 28-13Z" fill="#0c3043"/><path d="M60 17 82 27V40Q82 54 60 66 38 54 38 40V27Z" opacity=".5"/><path d="m46 41 10 9 18-21" stroke-width="4"/>`,
  cloud: `<path d="M35 55C12 55 12 25 33 25Q49-4 72 21Q90 17 94 34C108 37 104 55 92 55H35Z" fill="#332c29"/><path d="M50 71V35m-9 9 9-9 9 9M70 35v36m-9-9 9 9 9-9" stroke-width="3"/>`,
  restore: `${page}${check}`,
  books: `<path d="M22 27 58 13 98 25V60L60 75 22 62Z" fill="#092133"/><path d="M22 27 60 40 98 25M60 40V75M22 37l38 13 38-15M22 49l38 13 38-15M28 34l23 8m-23 4 23 8m-23 4 23 8"/><path d="M39 26 59 19l21 6-20 9Z" fill="currentColor"/>`,
  database: `${[44, 27, 10].map((y) => `<g transform="translate(0 ${y})"><path d="M29 12a31 11 0 1 1 62 0v11a31 11 0 0 1-62 0Z" fill="#0b2b40"/><ellipse cx="60" cy="12" rx="31" ry="10" fill="#184357"/><path d="M36 22l6 2" stroke-width="3"/></g>`).join('')}`,
  search: `<circle cx="53" cy="36" r="23" fill="#0b2833"/><path d="M70 53 88 71" stroke-width="8"/><path d="m38 33 9 11 10-16 10 8"/><circle cx="47" cy="44" r="2"/><circle cx="57" cy="28" r="2"/>`,
  compare: `<g transform="translate(-9 15) scale(.71)">${page}</g><g transform="translate(40 4) scale(.71)">${page}</g><path d="M43 47h36M43 54h36" stroke-width="3" stroke-dasharray="5 4"/>`,
  quote: `<path d="M25 16h70v42H58L40 71V58H25Z" fill="#102d40"/><path d="M40 45q0-17 13-19v6q-6 1-6 6h7v10H40zM63 45q0-17 13-19v6q-6 1-6 6h7v10H63z" fill="currentColor"/>`,
}
export type Instrument = keyof typeof instruments
export function instrument(type: Instrument) {
  return `<svg class="instrument" viewBox="0 0 120 100" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g opacity=".35">${stack(6)}</g>${stack(0)}${instruments[type]}</svg>`
}
