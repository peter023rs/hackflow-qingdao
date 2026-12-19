import visitors from './visitors.json' with { type: 'json' }
import type { Member } from './actor'

export type Visitor = keyof typeof visitors
export type Teammate = Exclude<Member, 'player'>
export const ids = Object.keys(visitors) as Visitor[]
export { visitors }
