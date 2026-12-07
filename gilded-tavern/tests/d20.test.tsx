import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { NAT1_SOUND, NAT20_SOUND, bands, diceSounds, diceSvg, parseQuestions, pick, rollsFor, verdict } from '../hooks/d20'

const QUESTIONS = [
  {
    header: 'Database',
    question: 'Which database should we use?',
    multiSelect: false,
    options: [
      { label: 'Postgres', description: 'Relational' },
      { label: 'SQLite', description: 'Embedded' },
      { label: 'MongoDB', description: 'Documents' },
    ],
  },
]

const DIALOG = {
  plugin: 'gilded-tavern',
  component: 'AskUserQuestion',
  requestId: 'toolu_01AbCdEf',
  props: { tool: 'AskUserQuestion', questions: QUESTIONS, tool_use_id: 'toolu_01AbCdEf' },
} as const

test('every face belongs to exactly one option, for 2 to 4 options', () => {
  for (const count of [2, 3, 4]) {
    const owners = Array.from({ length: 20 }, (_, i) => pick(i + 1, count))
    expect(owners.every(owner => owner >= 0 && owner < count)).toBe(true)
    expect(new Set(owners).size).toBe(count)
    expect(bands(count)[0]![0]).toBe(1)
    expect(bands(count)[count - 1]![1]).toBe(20)
  }
  expect(bands(3)).toEqual([[1, 6], [7, 13], [14, 20]])
})

test('rolls are 1 to 20, fixed per question, and spread over every face', () => {
  expect(rollsFor('toolu_x', 2)).toEqual(rollsFor('toolu_x', 2))
  const counts = new Array(21).fill(0)
  for (let i = 0; i < 4000; i++) {
    for (const roll of rollsFor(`toolu_${i.toString(36)}`, 2)) {
      expect(Number.isInteger(roll) && roll >= 1 && roll <= 20).toBe(true)
      counts[roll]++
    }
  }
  // 8000 rolls: each face expects 400; a fair die stays well inside 300..500.
  for (let face = 1; face <= 20; face++) {
    expect(counts[face]).toBeGreaterThan(300)
    expect(counts[face]).toBeLessThan(500)
  }
})

test('questions are read defensively, and the verdict names the option', () => {
  const questions = parseQuestions([...QUESTIONS, null, { header: 'x', options: [{ label: 'only one' }] }])
  expect(questions).toEqual([{ header: 'Database', text: 'Which database should we use?', options: ['Postgres', 'SQLite', 'MongoDB'] }])
  expect(verdict(questions[0]!, 20)).toContain('Natural 20')
  expect(verdict(questions[0]!, 20)).toContain('MongoDB')
  expect(verdict(questions[0]!, 1)).toContain('Natural 1')
  expect(verdict(questions[0]!, 9)).toContain('SQLite')
  expect(diceSvg([17, 3, 20, 1])).toContain('>17<')
  expect(diceSvg([17, 3, 20, 1]).length).toBeLessThan(131072)
})

test('desktop: the dice roll by themselves above the question, no button', async ($, on) => {
  mock.store(on)
  const ui = await $.ui.mount({ ...DIALOG, surface: 'desktop' })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Rolled|Natural/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1–6 Postgres · 7–13 SQLite · 14–20 MongoDB/ })).toBeDefined()
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('terminal: no picture, still a roll', async ($, on) => {
  mock.store(on)
  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /Rolled|Natural/ })).toBeDefined()
  await ui.unmount()
})

test('with the look off (/tavern off), the dialog is left alone', async ($, on) => {
  mock.store(on, { enabled: false })
  const ui = await $.ui.mount({ ...DIALOG, surface: 'desktop' })

  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Rolled|Natural/ })).toBeUndefined()
  await ui.unmount()
})

// The first id (toolu_s0, toolu_s1, ...) whose single roll is `face`.
function idRolling(face: number): string {
  for (let i = 0; ; i++) {
    const id = `toolu_s${i}`
    if (rollsFor(id, 1)[0] === face) {
      return id
    }
  }
}

test('each die rattles as it tumbles in, and a 20 or a 1 adds its cue as it lands', () => {
  const plain = idRolling(11)
  expect(diceSounds(plain, 1)).toEqual([{ atMs: 0, asset: expect.stringMatching(/^sounds\/d20-roll-[123]\.wav$/) }])

  const crit = diceSounds(idRolling(20), 1)
  expect(crit.length).toBe(2)
  expect(crit[1]).toEqual({ atMs: 820, asset: NAT20_SOUND })
  expect(diceSounds(idRolling(1), 1)[1]).toEqual({ atMs: 820, asset: NAT1_SOUND })

  const three = diceSounds('toolu_three', 3).filter(sound => sound.asset.includes('d20-roll'))
  expect(three.map(sound => sound.atMs)).toEqual([0, 200, 400])
  expect(diceSounds(undefined, 2).map(sound => sound.asset).every(asset => asset.includes('d20-roll'))).toBe(true)
})

const ANSWERED = { questions: QUESTIONS, answers: { 'Which database should we use?': 'SQLite' } }

// Stands in for the engine around a choice question and keeps what was played.
function listen(on: On, store: Record<string, unknown>) {
  mock.store(on, store)
  const clock = mock.clock(on, { now: 1000 })
  const played: string[] = []
  on('audio.play', (_, e) => {
    played.push('asset' in e.clip && e.clip.asset !== undefined ? e.clip.asset : '?')

    return { value: undefined }
  })
  on('model.complete', () => {
    throw new Error('offline')
  })
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', () => ({ result: ANSWERED }))

  return { clock, played }
}

const ASK = { tool: 'AskUserQuestion', questions: QUESTIONS } as never

test('the dice rattle when a choice question appears', async ($, on) => {
  const { clock, played } = listen(on, {})
  const ran = await $.tool.call(ASK)
  expect('result' in ran).toBe(true)
  await clock.advance(2000)
  // A rattle, and a crit cue too when the die lands on 20 or 1.
  expect(played[0]).toMatch(/^sounds\/d20-roll-[123]\.wav$/)
  expect(played.slice(1).every(asset => asset === NAT20_SOUND || asset === NAT1_SOUND)).toBe(true)
  expect(played.length).toBeLessThanOrEqual(2)
})

test('/tavern dice off silences the dice, and /tavern dice on brings them back', async ($, on) => {
  const { clock, played } = listen(on, {})
  const command = (args: string) => ({
    command: 'tavern',
    args,
    origin: { kind: 'composer' as const },
    presentation: { isFullscreen: false, columns: 80 },
  })

  const off = await $.command.run(command('dice off'))
  expect(off.text).toContain('silently')
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(played).toEqual([])

  const back = await $.command.run(command('dice  ON'))
  expect(back.text).toContain('rattle again')
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(played.filter(asset => asset.includes('d20-roll')).length).toBe(1)
})

test('the dice are silent while the look is off', async ($, on) => {
  const { clock, played } = listen(on, { enabled: false })
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(played).toEqual([])
})
