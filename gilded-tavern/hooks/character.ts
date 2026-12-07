import type { EngineInterface } from 'claude-code'

// The person's heroes: one character per class, whose abilities grow from the
// choices they make in Claude's questions. Each chat plays one of them, and
// what a class earns is kept in the store, so it carries over to every chat
// that plays that class.

export type Ability = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA'

export const ABILITIES: readonly Ability[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']

export const ABILITY_NAMES: Record<Ability, string> = {
  STR: 'Strength',
  DEX: 'Dexterity',
  CON: 'Constitution',
  INT: 'Intelligence',
  WIS: 'Wisdom',
  CHA: 'Charisma',
}

// The classes, the same as the portraits a person can wear.
export const CLASSES = ['wizard', 'rogue', 'fighter', 'cleric', 'ranger', 'bard', 'warlock', 'druid'] as const

export type ClassId = (typeof CLASSES)[number]

export const CLASS_NAMES: Record<ClassId, string> = {
  wizard: 'Wizard',
  rogue: 'Rogue',
  fighter: 'Fighter',
  cleric: 'Cleric',
  ranger: 'Ranger',
  bard: 'Bard',
  warlock: 'Warlock',
  druid: 'Druid',
}

// Each class's mark beside the chat's name in the app's list of chats, where
// only text is drawn.
export const CLASS_ICONS: Record<ClassId, string> = {
  wizard: '🧙',
  rogue: '🗡️',
  fighter: '⚔️',
  cleric: '✨',
  ranger: '🏹',
  bard: '🎻',
  warlock: '🔮',
  druid: '🌿',
}

// Each class's spread of the classic array (15, 14, 13, 12, 10, 8), with +2
// on its main ability.
export const CLASS_BASE: Record<ClassId, Record<Ability, number>> = {
  wizard: { STR: 8, DEX: 14, CON: 13, INT: 17, WIS: 12, CHA: 10 },
  rogue: { STR: 8, DEX: 17, CON: 13, INT: 14, WIS: 10, CHA: 12 },
  fighter: { STR: 17, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
  cleric: { STR: 13, DEX: 10, CON: 14, INT: 8, WIS: 17, CHA: 12 },
  ranger: { STR: 12, DEX: 17, CON: 13, INT: 10, WIS: 14, CHA: 8 },
  bard: { STR: 8, DEX: 14, CON: 13, INT: 10, WIS: 12, CHA: 17 },
  warlock: { STR: 8, DEX: 13, CON: 14, INT: 12, WIS: 10, CHA: 17 },
  druid: { STR: 8, DEX: 13, CON: 14, INT: 12, WIS: 17, CHA: 10 },
}

export const isClassId = (value: unknown): value is ClassId => typeof value === 'string' && (CLASSES as readonly string[]).includes(value)

// The ability a class leads with: its highest starting score.
export function primaryOf(classId: ClassId): Ability {
  const base = CLASS_BASE[classId]

  return ABILITIES.reduce((best, a) => (base[a] > base[best] ? a : best))
}

// Three choices that show an ability raise it by one.
export const POINTS_PER_SCORE = 3
export const XP_PER_CHOICE = 25
export const MAX_DEEDS = 30

// Where a class's character is kept. The Wizard keeps the key it had before
// there were other classes, so its progress carries on.
export function storeKey(classId: ClassId): string {
  return classId === 'wizard' ? 'character' : `character-${classId}`
}

// The class new chats start with: the one picked last.
export const DEFAULT_CLASS_KEY = 'defaultClass'

const SHEET_CLASS = { plugin: 'gilded-tavern', key: 'sheetClass' } as const

// A deed on the sheet: a judged choice, or a quest (a pull request opened).
// isQuest marks a pull request Claude opened; isMerged, one that was merged.
export type Deed = { at: number; header: string; answer: string; ability?: Ability; reason: string; isQuest?: true; isMerged?: true }

export type Character = {
  v: 1
  classId: ClassId
  name: string
  className: string
  xp: number
  points: Record<Ability, number>
  deeds: Deed[]
}

export type Choice = { question: string; header: string; options: string[]; answer: string }

export type Judgement = { ability?: Ability; reason: string }

export function newCharacter(classId: ClassId = 'wizard'): Character {
  const className = CLASS_NAMES[classId]

  return { v: 1, classId, name: `The ${className}`, className, xp: 0, points: { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 }, deeds: [] }
}

const isAbility = (value: unknown): value is Ability => typeof value === 'string' && (ABILITIES as readonly string[]).includes(value)

// What the store holds for a class, read defensively: an older or broken
// value becomes a fresh character rather than an error.
export function normalize(raw: unknown, classId: ClassId = 'wizard'): Character {
  const fresh = newCharacter(classId)
  if (typeof raw !== 'object' || raw === null) {
    return fresh
  }
  const c = raw as Partial<Character>
  const points = { ...fresh.points }
  for (const a of ABILITIES) {
    const p = c.points?.[a]
    points[a] = typeof p === 'number' && Number.isFinite(p) && p >= 0 ? Math.floor(p) : 0
  }
  const deeds = Array.isArray(c.deeds)
    ? c.deeds
        .filter((d): d is Deed => typeof d === 'object' && d !== null && typeof d.header === 'string' && typeof d.answer === 'string')
        .map(d => ({ at: typeof d.at === 'number' ? d.at : 0, header: d.header, answer: d.answer, reason: typeof d.reason === 'string' ? clip(d.reason, 100) : '', ...(isAbility(d.ability) ? { ability: d.ability } : {}), ...(d.isQuest === true ? { isQuest: true as const } : {}), ...(d.isMerged === true ? { isMerged: true as const } : {}) }))
        .slice(0, MAX_DEEDS)
    : []

  return {
    v: 1,
    classId,
    name: typeof c.name === 'string' && c.name.trim() !== '' ? c.name.slice(0, 40) : fresh.name,
    className: fresh.className,
    xp: typeof c.xp === 'number' && Number.isFinite(c.xp) && c.xp >= 0 ? Math.floor(c.xp) : 0,
    points,
    deeds,
  }
}

export function score(c: Character, a: Ability): number {
  return Math.min(20, CLASS_BASE[c.classId][a] + Math.floor(c.points[a] / POINTS_PER_SCORE))
}

export function modifier(s: number): number {
  return Math.floor((s - 10) / 2)
}

// XP to reach a level: 2 at 100, 3 at 300, 4 at 600, 5 at 1000, ...
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1)
}

export function levelOf(xp: number): number {
  let level = 1
  while (level < 20 && xp >= xpForLevel(level + 1)) {
    level++
  }

  return level
}

// The choice questions a person answered, from AskUserQuestion's result.
export function choicesFrom(result: unknown): Choice[] {
  if (typeof result !== 'object' || result === null) {
    return []
  }
  const r = result as { questions?: unknown; answers?: unknown }
  if (!Array.isArray(r.questions) || typeof r.answers !== 'object' || r.answers === null) {
    return []
  }
  const answers = r.answers as Record<string, unknown>
  const out: Choice[] = []
  for (const item of r.questions) {
    if (typeof item !== 'object' || item === null) {
      continue
    }
    const q = item as { question?: unknown; header?: unknown; options?: unknown; kind?: unknown }
    if (typeof q.question !== 'string' || (q.kind !== undefined && q.kind !== 'choice')) {
      continue
    }
    const answer = answers[q.question]
    if (typeof answer !== 'string' || answer.trim() === '') {
      continue
    }
    const options = Array.isArray(q.options)
      ? q.options
          .map(o => (typeof o === 'object' && o !== null ? (o as { label?: unknown }).label : undefined))
          .filter((label): label is string => typeof label === 'string')
      : []
    out.push({ question: q.question, header: typeof q.header === 'string' && q.header !== '' ? q.header : 'Choice', options, answer: answer.trim() })
  }

  return out
}

// When the model can't judge: a rule of thumb, or no ability at all.
export function fallbackJudgement(choice: Choice): Judgement {
  const picked = choice.answer.split(',').map(s => s.trim())
  if (!picked.some(p => choice.options.includes(p))) {
    return { ability: 'INT', reason: 'Charted a path of your own.' }
  }
  if (picked.some(p => /\(recommended\)/i.test(p))) {
    return { ability: 'WIS', reason: 'Heeded the counsel offered.' }
  }

  return { reason: 'The oracle was silent; the deed is still remembered.' }
}

export const judgeSystem = (className: string) => `You are the Dungeon Master keeping a developer's character sheet in a light-hearted fantasy theme. The developer's class is ${className}.
For each decision you are given, pick the ONE ability the developer's choice best shows:
STR: bold, decisive, ship it now, power through, big changes.
DEX: quick, nimble, minimal, lightweight, shortcuts, agility.
CON: robust, durable, reliable, long-term, maintenance, stamina.
INT: analytical, research, planning, clever design, learning.
WIS: careful, cautious, safety, testing, reviewing, good judgement, restraint.
CHA: communication, presentation, people, style, aesthetics, fun, persuasion.
Judge the choice made, compared with the options not taken. Give a playful reason: one short sentence of at most 12 words (under 80 characters), addressed to the developer as "you".
Answer only JSON: {"judgements":[{"ability":"INT","reason":"..."}]}, one judgement per decision, in order.`

export const JUDGE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    judgements: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ability: { type: 'string', enum: [...ABILITIES] },
          reason: { type: 'string' },
        },
        required: ['ability', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['judgements'],
  additionalProperties: false,
}

export function judgePrompt(choices: readonly Choice[]): string {
  return choices
    .map((c, i) => {
      const options = c.options.length > 0 ? c.options.map(o => `- ${o}`).join('\n') : '(free answer)'

      return `Decision ${i + 1}: ${c.question}\nOptions:\n${options}\nChosen: ${c.answer}`
    })
    .join('\n\n')
}

// A reason cut at a word, never mid-word, with an ellipsis when cut.
export function clip(text: string, max: number): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= max) {
    return clean
  }
  const cut = clean.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')

  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`
}

// The model's answer, or undefined when it can't be read.
export function parseJudgements(text: string, count: number): Judgement[] | undefined {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) {
    return undefined
  }
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { judgements?: unknown }
    if (!Array.isArray(parsed.judgements) || parsed.judgements.length < count) {
      return undefined
    }

    return parsed.judgements.slice(0, count).map(j => {
      const item = (typeof j === 'object' && j !== null ? j : {}) as { ability?: unknown; reason?: unknown }
      const reason = typeof item.reason === 'string' ? clip(item.reason, 100) : ''

      return isAbility(item.ability) ? { ability: item.ability, reason } : { reason }
    })
  } catch {
    return undefined
  }
}

// A character with these judged choices added: a deed each, an ability point
// each where judged, and XP for every choice.
export function record(c: Character, choices: readonly Choice[], judgements: readonly Judgement[], now: number): Character {
  const points = { ...c.points }
  const deeds: Deed[] = []
  choices.forEach((choice, i) => {
    const j = judgements[i] ?? fallbackJudgement(choice)
    if (j.ability !== undefined) {
      points[j.ability] += 1
    }
    deeds.push({ at: now, header: choice.header, answer: choice.answer.slice(0, 80), reason: j.reason, ...(j.ability !== undefined ? { ability: j.ability } : {}) })
  })

  return { ...c, points, xp: c.xp + XP_PER_CHOICE * choices.length, deeds: [...deeds, ...c.deeds].slice(0, MAX_DEEDS) }
}

// Reads, changes and writes a class's character, again if another chat wrote
// in between.
export async function updateCharacter($: EngineInterface, classId: ClassId, change: (c: Character) => Character): Promise<Character> {
  const key = storeKey(classId)
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = await $.store.get(key, { isVersioned: true })
    const next = change(normalize(held.value, classId))
    const written = await $.store.set(key, next, { ifVersion: held.version })
    if (written.isSet) {
      return next
    }
  }
  throw new Error('the character sheet kept changing under us')
}

export async function readCharacter($: EngineInterface, classId: ClassId): Promise<Character> {
  return normalize(await $.store.get(storeKey(classId)), classId)
}

// The class this chat plays: the one picked here, else the one new chats
// start with, else the Wizard.
export async function currentClass($: EngineInterface): Promise<ClassId> {
  const { value } = await $.state.get(SHEET_CLASS)
  if (isClassId(value)) {
    return value
  }
  const fallback = await $.store.get(DEFAULT_CLASS_KEY)

  return isClassId(fallback) ? fallback : 'wizard'
}

// Plays a class in this chat and makes it the one new chats start with.
export async function chooseClass($: EngineInterface, classId: ClassId): Promise<void> {
  await $.state.set(SHEET_CLASS, classId, { lasts: 'transcript' })
  await $.store.set(DEFAULT_CLASS_KEY, classId)
}

// Holds this chat to the class it started with, so picking another class in a
// different chat later doesn't change this one.
export async function pinClass($: EngineInterface): Promise<void> {
  const { value } = await $.state.get(SHEET_CLASS)
  if (!isClassId(value)) {
    await $.state.set(SHEET_CLASS, await currentClass($), { lasts: 'transcript' })
  }
}
