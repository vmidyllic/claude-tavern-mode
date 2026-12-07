import type { EngineInterface, On } from 'claude-code'

import { isEnabled } from './enabled'

// A d20 above Claude's multiple-choice questions: each option gets a share of
// the die's faces, one die per question, and the dice suggest an answer. In
// manual mode (the default) the person still picks in the app's own card. In
// auto mode (/tavern dice auto) the dice answer for them: the card never opens,
// the question's row in the chat shows the dice and what they chose, and
// Claude is told the dice chose.
//
// The dice roll by themselves as the question appears: each roll comes from
// the question's own random tool call id, so it is fixed for that question,
// unknown before it is asked, and needs no click or stored state.
//
// The dice are heard as well as seen: as the question appears they rattle on
// the table in step with their tumble, with a chime on a natural 20 and a dull
// knell on a natural 1. The sounds are the mod's own files, made from numbers
// by tools/make-sounds.py; /tavern dice off silences them.

// `text` is the question itself, which its answer is filed under.
export type Question = { header: string; text?: string; options: string[] }

const GOLD = '#c9a24a'
const PARCHMENT = '#f1e5c9'
const BLOOD = '#c0472f'

// The questions as the dialog will draw them, read defensively: the prop is
// whatever the model sent.
export function parseQuestions(raw: readonly unknown[]): Question[] {
  const out: Question[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      continue
    }
    const q = item as { header?: unknown; question?: unknown; options?: unknown }
    const options = Array.isArray(q.options)
      ? q.options
          .map(o => (typeof o === 'object' && o !== null ? (o as { label?: unknown }).label : o))
          .filter((label): label is string => typeof label === 'string' && label.trim() !== '')
      : []
    if (options.length < 2) {
      continue
    }
    const header = typeof q.header === 'string' && q.header !== '' ? q.header : typeof q.question === 'string' ? q.question : 'Choice'
    out.push({ header, options, ...(typeof q.question === 'string' && q.question !== '' ? { text: q.question } : {}) })
  }

  return out
}

// The faces each option owns, split as evenly as 20 allows: 2 options are
// 1-10 and 11-20, 3 are 1-6, 7-13 and 14-20, 4 are 1-5, 6-10, 11-15, 16-20.
export function bands(count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => [Math.floor((20 * i) / count) + 1, Math.floor((20 * (i + 1)) / count)])
}

// Which option a roll lands on.
export function pick(roll: number, count: number): number {
  return bands(count).findIndex(([low, high]) => roll >= low && roll <= high)
}

// A well-mixed 32-bit hash (FNV-1a, then a murmur finalizer).
function hash32(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16

  return h >>> 0
}

// One roll per question, from the dialog's id.
export function rollsFor(id: string, count: number): number[] {
  return Array.from({ length: count }, (_, i) => (hash32(`${id}#d20#${i}`) % 20) + 1)
}

export const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

// One die: a d20 outline with its front facet and the number on it. It
// tumbles in once; its resting state is the plain markup, so a still drawing
// shows the result too.
function dieMarkup(index: number, roll: number): string {
  const label = String(roll)
  const ink = roll === 20 ? GOLD : roll === 1 ? BLOOD : PARCHMENT
  const glow = roll === 20 ? `<circle cx="32" cy="32" r="30" fill="${GOLD}" fill-opacity="0.18"/>` : ''

  return `<g transform="translate(${index * 72} 0)">${glow}<g class="tumble t${index}">
<path d="M32 3L57 17.5V46.5L32 61L7 46.5V17.5Z" fill="#2a1f15" stroke="${GOLD}" stroke-width="2" stroke-linejoin="round"/>
<path d="M32 16L50 45H14Z" fill="#33271b" stroke="${GOLD}" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M32 3V16M7 17.5L32 16L57 17.5M7 17.5L14 45L7 46.5M57 17.5L50 45L57 46.5M14 45L32 61L50 45" fill="none" stroke="${GOLD}" stroke-opacity="0.55" stroke-width="1"/>
</g><text class="reveal r${index}" x="32" y="39" text-anchor="middle" font-family="Georgia, serif" font-size="${label.length > 1 ? 13 : 15}" font-weight="bold" fill="${ink}">${label}</text></g>`
}

export function diceSvg(rolls: readonly number[]): string {
  const width = rolls.length * 72 - 8
  const delays = rolls
    .map((_, i) => `.t${i} { animation-delay: ${i * 0.2}s; } .r${i} { animation-delay: ${0.8 + i * 0.2}s; }`)
    .join('\n')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="64" viewBox="0 0 ${width} 64">
<style>
.tumble { transform-box: fill-box; transform-origin: center; animation: tumble 1s cubic-bezier(0.2, 0.7, 0.3, 1) backwards; }
.reveal { animation: reveal 0.35s ease-out backwards; }
${delays}
@keyframes tumble { from { transform: rotate(-540deg) scale(0.55); } }
@keyframes reveal { from { opacity: 0; } }
</style>
${rolls.map((roll, i) => dieMarkup(i, roll)).join('\n')}
</svg>`
}

// What one roll says, in words.
export function verdict(question: Question, roll: number): string {
  const choice = question.options[pick(roll, question.options.length)] ?? question.options[0]!
  if (roll === 20) {
    return `Natural 20! Critical success: the dice favor “${choice}”.`
  }
  if (roll === 1) {
    return `Natural 1… critical fail. The dice mutter “${choice}”, but maybe trust your gut.`
  }

  return `Rolled ${roll}: the dice favor “${choice}”.`
}

// What the dice chose, in words, when they answered for the person.
export function fateLine(question: Question, roll: number): string {
  const choice = question.options[pick(roll, question.options.length)] ?? question.options[0]!
  if (roll === 20) {
    return `Natural 20! Critical success: the dice chose “${choice}”.`
  }
  if (roll === 1) {
    return `Natural 1… critical fail, but fate is fate: “${choice}”.`
  }

  return `Rolled ${roll}: the dice chose “${choice}”.`
}

export const DICE_SOUND_KEY = 'diceSound'
export const DICE_MODE_KEY = 'diceMode'

// The questions the dice answered in this chat, so their rows show the dice.
const DICE_ANSWERED = { plugin: 'gilded-tavern', key: 'diceAnswered' } as const
const MAX_ANSWERED = 100

export async function isAutoDice($: EngineInterface): Promise<boolean> {
  return (await $.store.get(DICE_MODE_KEY)) === 'auto'
}

export type DiceChoice = { answers: Record<string, string>; lines: string[] }

// The answers the dice give, one roll per question; undefined unless every
// question is a choice the dice can make.
export function chooseByDice(id: string, raw: readonly unknown[]): DiceChoice | undefined {
  const questions = parseQuestions(raw)
  if (questions.length === 0 || questions.length !== raw.length || questions.some(q => q.text === undefined)) {
    return undefined
  }
  const rolls = rollsFor(id, questions.length)
  const answers: Record<string, string> = {}
  const lines: string[] = []
  questions.forEach((question, i) => {
    const roll = rolls[i]!
    const choice = question.options[pick(roll, question.options.length)]!
    answers[question.text!] = choice
    lines.push(`${question.header}: rolled ${roll}, so “${choice}”`)
  })

  return { answers, lines }
}

export type AutoAnswer = { result: { questions: unknown[]; answers: Record<string, string> }; context: string[] }

// In auto mode, the question's answer as the dice give it; undefined when the
// person answers it themselves.
export async function autoAnswer($: EngineInterface, id: string | undefined, raw: readonly unknown[]): Promise<AutoAnswer | undefined> {
  if (id === undefined || !(await isEnabled($)) || !(await isAutoDice($))) {
    return undefined
  }
  const choice = chooseByDice(id, raw)
  if (choice === undefined) {
    return undefined
  }
  const { value: answered = [] } = await $.state.get(DICE_ANSWERED)
  await $.state.set(DICE_ANSWERED, [id, ...answered.filter(a => a !== id)].slice(0, MAX_ANSWERED), { lasts: 'transcript' })

  return {
    result: { questions: [...raw], answers: choice.answers },
    context: [
      `The person has Gilded Tavern's auto dice mode on, so they did not pick these answers by hand: a d20 roll chose each one (${choice.lines.join('; ')}). They can switch back with /tavern dice manual.`,
    ],
  }
}

export type AutoRoll = { questions: Question[]; rolls: number[] }

// The dice behind a question the dice answered, for its row in the chat.
export async function autoRollFor($: EngineInterface, id: string, input: unknown): Promise<AutoRoll | undefined> {
  const { value: answered = [] } = await $.state.get(DICE_ANSWERED)
  if (!answered.includes(id)) {
    return undefined
  }
  const raw = typeof input === 'object' && input !== null ? (input as { questions?: unknown }).questions : undefined
  const questions = parseQuestions(Array.isArray(raw) ? raw : [])

  return questions.length === 0 ? undefined : { questions, rolls: rollsFor(id, questions.length) }
}

const ROLL_SOUNDS = ['sounds/d20-roll-1.wav', 'sounds/d20-roll-2.wav', 'sounds/d20-roll-3.wav']
export const NAT20_SOUND = 'sounds/nat20.wav'
export const NAT1_SOUND = 'sounds/nat1.wav'

// In step with diceSvg: each die starts 0.2 s after the one before, and its
// number shows 0.8 s after it starts.
const DIE_STAGGER_MS = 200
const LANDS_MS = 820

export type DiceSound = { atMs: number; asset: string }

// What to play for one question dialog, and when: a rattle per die, and a crit
// cue where a die lands on 20 or 1. Without the dialog's id the rolls are
// unknown, so only the rattles play.
export function diceSounds(id: string | undefined, count: number): DiceSound[] {
  const rolls = id === undefined ? undefined : rollsFor(id, count)
  const out: DiceSound[] = []
  for (let i = 0; i < count; i++) {
    const start = i * DIE_STAGGER_MS
    const variant = id === undefined ? i : hash32(`${id}#sound#${i}`)
    out.push({ atMs: start, asset: ROLL_SOUNDS[variant % ROLL_SOUNDS.length]! })
    const roll = rolls?.[i]
    if (roll === 20) {
      out.push({ atMs: start + LANDS_MS, asset: NAT20_SOUND })
    } else if (roll === 1) {
      out.push({ atMs: start + LANDS_MS, asset: NAT1_SOUND })
    }
  }

  return out
}

export async function isDiceSoundOn($: EngineInterface): Promise<boolean> {
  return (await $.store.get(DICE_SOUND_KEY)) !== false
}

async function playDiceSound($: EngineInterface, asset: string, gain: number): Promise<void> {
  try {
    await $.audio.play({ asset }, { gain })
  } catch (error) {
    $.ui.log(`gilded-tavern: a dice sound did not play: ${String(error)}`)
  }
}

// Rattles the dice as a choice question appears. It only schedules the
// sounds, so the question is never kept waiting for them.
export async function rollAloud($: EngineInterface, id: string | undefined, raw: readonly unknown[]): Promise<void> {
  const questions = parseQuestions(raw)
  if (questions.length === 0 || !(await isEnabled($)) || !(await isDiceSoundOn($))) {
    return
  }
  // Several dice at once would be loud together: each plays a little softer.
  const gain = questions.length > 1 ? 0.75 : 1
  for (const sound of diceSounds(id, questions.length)) {
    $.clock.after(Math.max(1, sound.atMs), () => {
      void playDiceSound($, sound.asset, gain)
    })
  }
}

export function registerD20(on: On) {
  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const node = await next(e)
    const questions = parseQuestions(e.props.questions)
    if (questions.length === 0 || !(await isEnabled($))) {
      return node
    }

    const rolls = rollsFor(e.props.tool_use_id ?? e.requestId, questions.length)
    const many = questions.length > 1

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          <Text color={GOLD} bold>
            d20: the dice have spoken (the choice is still yours)
          </Text>
          {questions.map((question, i) => (
            <Text>
              {many ? `${short(question.header, 14)}: ` : ''}
              {verdict(question, rolls[i]!)}
            </Text>
          ))}
          {node}
        </Box>
      )
    }

    const { Box, Text, Svg } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="row" alignItems="center" gap="md">
          <Svg source={diceSvg(rolls)} alt={`${many ? 'Dice' : 'A d20'} showing ${rolls.join(', ')}`} />
          <Box flexDirection="column" flexShrink={1} gap="xs">
            <Text color={GOLD} weight="semibold">
              The dice have spoken
            </Text>
            {questions.map((question, i) => {
              const roll = rolls[i]!
              const table = bands(question.options.length)
                .map(([low, high], j) => `${low}–${high} ${short(question.options[j]!, 32)}`)
                .join(' · ')

              return (
                <Box flexDirection="column">
                  <Text color={roll === 20 ? GOLD : roll === 1 ? BLOOD : undefined}>
                    {many ? `${short(question.header, 20)}: ` : ''}
                    {verdict(question, roll)}
                  </Text>
                  <Text size="footnote" dimColor>
                    {table}
                  </Text>
                </Box>
              )
            })}
            <Text size="caption" dimColor>
              A suggestion only: pick your answer below.
            </Text>
          </Box>
        </Box>
        {node}
      </Box>
    )
  })
}
