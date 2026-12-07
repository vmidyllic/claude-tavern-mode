import { expect, mock, test } from 'claude-code/testing'

import {
  ABILITIES,
  CLASSES,
  CLASS_BASE,
  choicesFrom,
  clip,
  fallbackJudgement,
  levelOf,
  newCharacter,
  normalize,
  parseJudgements,
  primaryOf,
  record,
  score,
  xpForLevel,
} from '../hooks/character'

const QUESTIONS = [
  {
    question: 'Which database should we use?',
    header: 'Database',
    multiSelect: false,
    options: [{ label: 'Postgres (Recommended)' }, { label: 'SQLite' }],
  },
  {
    question: 'How should leveling up feel?',
    header: 'Level ups',
    multiSelect: false,
    options: [{ label: 'Quiet' }, { label: 'Toast' }],
  },
]

const ANSWERED = {
  questions: QUESTIONS,
  answers: { 'Which database should we use?': 'Postgres (Recommended)', 'How should leveling up feel?': 'Quiet' },
}

const PANE = {
  plugin: 'gilded-tavern',
  component: 'Pane',
  requestId: 'character',
  props: {
    title: 'Character',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('a wizard starts with Intelligence 17, at level 1', () => {
  const c = newCharacter()
  expect(score(c, 'INT')).toBe(17)
  expect(score(c, 'STR')).toBe(8)
  expect(levelOf(0)).toBe(1)
  expect(levelOf(99)).toBe(1)
  expect(levelOf(100)).toBe(2)
  expect(levelOf(300)).toBe(3)
  expect(xpForLevel(5)).toBe(1000)
})

test('answers are read from the result, and judged choices grow the character', () => {
  const choices = choicesFrom(ANSWERED)
  expect(choices.map(c => c.answer)).toEqual(['Postgres (Recommended)', 'Quiet'])

  let c = newCharacter()
  for (let i = 0; i < 3; i++) {
    c = record(c, choices, [{ ability: 'WIS', reason: 'careful' }, { ability: 'INT', reason: 'clever' }], i)
  }
  expect(c.points.WIS).toBe(3)
  expect(score(c, 'WIS')).toBe(13)
  expect(c.xp).toBe(150)
  expect(levelOf(c.xp)).toBe(2)
  expect(c.deeds[0]!.header).toBe('Database')
  expect(c.deeds.length).toBe(6)

  // Scores stop at 20.
  const maxed = normalize({ ...c, points: { ...c.points, INT: 99 } })
  expect(score(maxed, 'INT')).toBe(20)
})

test('the model answer is read defensively, with a rule of thumb behind it', () => {
  expect(parseJudgements('{"judgements":[{"ability":"CHA","reason":"stylish"}]}', 1)).toEqual([{ ability: 'CHA', reason: 'stylish' }])
  expect(parseJudgements('{"judgements":[{"ability":"LUCK","reason":"?"}]}', 1)).toEqual([{ reason: '?' }])
  expect(parseJudgements('not json', 1)).toBeUndefined()
  expect(parseJudgements('{"judgements":[]}', 1)).toBeUndefined()

  const [db] = choicesFrom(ANSWERED)
  expect(fallbackJudgement(db!).ability).toBe('WIS')
  expect(fallbackJudgement({ ...db!, answer: 'Something I typed' }).ability).toBe('INT')
  expect(normalize('garbage')).toEqual(newCharacter())

  const long = 'You chose restraint over clutter: the sheet waits quietly until summoned with /sheet, sparing everyone an uninvited guest'
  const cut = clip(long, 100)
  expect(cut.length).toBeLessThanOrEqual(100)
  expect(cut.endsWith('…')).toBe(true)
  expect(cut).not.toContain('gues…')
  expect(clip('Short and sweet.', 100)).toBe('Short and sweet.')
})

test('an answered question is judged in the background and shows on the sheet', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: 1000 })
  const prompts: string[] = []
  on('model.complete', (_, e) => {
    prompts.push(e.prompt)

    return {
      value: {
        isAnswered: true as const,
        text: '{"judgements":[{"ability":"WIS","reason":"You took the wise road."},{"ability":"CON","reason":"You value calm endurance."}]}',
        usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
    }
  })
  on('tool.call', () => ({ result: ANSWERED }))
  on('audio.play', () => ({ value: undefined }))
  const logs: string[] = []
  on('ui.log', (_, e) => {
    logs.push(JSON.stringify(e))

    return { value: undefined }
  })

  const ran = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as never)
  expect('result' in ran).toBe(true)

  for (let i = 0; i < 20; i++) {
    await clock.advance(5)
  }
  expect(logs).toEqual([])
  expect(prompts.length).toBe(1)
  expect(prompts[0]).toContain('Chosen: Postgres (Recommended)')

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 1 Wizard/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /You took the wise road/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Database: Postgres/ })).toBeDefined()
  await ui.unmount()
})

test('the sheet draws on the terminal too, and says when the look is off', async ($, on) => {
  mock.store(on, { enabled: false })
  const off = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await off.find({ type: 'Text', text: /tavern on/ })).toBeDefined()
  await off.unmount()
})

test('/sheet name renames the character', async ($, on) => {
  mock.store(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))

  const out = await $.command.run({
    command: 'sheet',
    args: 'name Mira the Bold',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(out.text).toContain('Mira the Bold')

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Mira the Bold/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /No deeds yet/ })).toBeDefined()
  await ui.unmount()
})

test('when the model cannot be reached, the choice is still recorded by the rule of thumb', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: 1000 })
  on('model.complete', () => {
    throw new Error('offline')
  })
  on('tool.call', () => ({ result: ANSWERED }))
  on('audio.play', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))

  await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as never)
  for (let i = 0; i < 20; i++) {
    await clock.advance(5)
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Heeded the counsel offered/ })).toBeDefined()
  await ui.unmount()
})

const sheetCommand = (args: string) => ({
  command: 'sheet',
  args,
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})

test('every class starts from the classic array with +2 on its main ability', () => {
  for (const classId of CLASSES) {
    const base = CLASS_BASE[classId]
    expect([...ABILITIES].map(a => base[a]).sort((x, y) => x - y)).toEqual([8, 10, 12, 13, 14, 17])
    expect(base[primaryOf(classId)]).toBe(17)
    expect(score(newCharacter(classId), primaryOf(classId))).toBe(17)
  }
  expect(primaryOf('wizard')).toBe('INT')
  expect(primaryOf('rogue')).toBe('DEX')
  expect(newCharacter('rogue').name).toBe('The Rogue')
  // A stored character is always read as the class it is kept under.
  expect(normalize({ ...newCharacter('wizard'), xp: 50 }, 'bard').className).toBe('Bard')
})

test('each class keeps its own progress; a chat plays the class picked for it', async ($, on) => {
  const wizard = { ...newCharacter('wizard'), name: 'Mira', xp: 225 }
  mock.store(on, { character: wizard })
  const clock = mock.clock(on, { now: 1000 })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.complete', () => {
    throw new Error('offline')
  })
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', () => ({ result: ANSWERED }))
  on('audio.play', () => ({ value: undefined }))

  // The Wizard is the default, with its progress.
  const first = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await first.find({ type: 'Text', text: /Level 2 Wizard/ })).toBeDefined()
  await first.unmount()

  const picked = await $.command.run(sheetCommand('class Rogue'))
  expect(picked.text).toContain('a level 1 Rogue')

  // Choices made while playing the Rogue count for the Rogue.
  await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as never)
  for (let i = 0; i < 20; i++) {
    await clock.advance(5)
  }
  const rogue = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await rogue.find({ type: 'Text', text: /The Rogue/ })).toBeDefined()
  expect(await rogue.find({ type: 'Text', text: /Database: Postgres/ })).toBeDefined()
  expect(await rogue.find({ type: 'Text', text: /other heroes: Wizard 2/ })).toBeDefined()
  await rogue.unmount()

  const party = await $.command.run(sheetCommand('class'))
  expect(party.text).toContain('Wizard level 2')
  expect(party.text).toContain('Rogue level 1 ← this chat')
  expect(party.text).toContain('Bard (new)')

  // Back to the Wizard: its progress is as it was, and the Rogue's deed is not its.
  await $.command.run(sheetCommand('class wizard'))
  const back = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await back.find({ type: 'Text', text: /Mira/ })).toBeDefined()
  expect(await back.find({ type: 'Text', text: /Level 2 Wizard/ })).toBeDefined()
  expect(await back.find({ type: 'Text', text: /Database: Postgres/ })).toBeUndefined()
  await back.unmount()

  const unknown = await $.command.run(sheetCommand('class paladin'))
  expect(unknown.text).toContain("don't know that class")
})
