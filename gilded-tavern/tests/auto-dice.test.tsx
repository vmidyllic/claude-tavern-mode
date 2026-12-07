import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { chooseByDice, pick, rollsFor } from '../hooks/d20'

const OPTIONS = ['Postgres', 'SQLite', 'MongoDB']
const QUESTIONS = [
  {
    header: 'Database',
    question: 'Which database should we use?',
    multiSelect: false,
    options: OPTIONS.map(label => ({ label, description: label })),
  },
]
const ASK = { tool: 'AskUserQuestion', questions: QUESTIONS } as never

test('the dice answer each question with the option their roll lands on', () => {
  const choice = chooseByDice('toolu_x', QUESTIONS)!
  const expected = OPTIONS[pick(rollsFor('toolu_x', 1)[0]!, 3)]!
  expect(choice.answers).toEqual({ 'Which database should we use?': expected })
  expect(choice.lines[0]).toContain(`“${expected}”`)
  // A question the dice can't answer (free text) leaves the whole card to the person.
  expect(chooseByDice('toolu_x', [...QUESTIONS, { header: 'Name', question: 'What name?', kind: 'text', options: [] }])).toBeUndefined()
})

const sheet = (args: string) => ({
  command: 'tavern',
  args,
  origin: { kind: 'composer' as const },
  presentation: { isFullscreen: false, columns: 80 },
})

// Stands in for the engine: the card the person answers is the test's
// tool.call hook, which counts how often it opens.
function table(on: On, store: Record<string, unknown>) {
  mock.store(on, store)
  const clock = mock.clock(on, { now: 1000 })
  on('audio.play', () => ({ value: undefined }))
  on('model.complete', () => {
    throw new Error('offline')
  })
  on('ui.log', () => ({ value: undefined }))
  const opened: number[] = []
  on('tool.call', () => {
    opened.push(1)

    return { result: { questions: QUESTIONS, answers: { 'Which database should we use?': 'SQLite' } } }
  })

  return { clock, opened }
}

test('manual dice is the default: the person answers in the card', async ($, on) => {
  const { clock, opened } = table(on, {})
  const ran = await $.tool.call(ASK)
  await clock.advance(2000)
  expect(opened.length).toBe(1)
  expect(ran).toMatchObject({ result: { answers: { 'Which database should we use?': 'SQLite' } } })
})

test('auto dice answers for the person and tells Claude so', async ($, on) => {
  const { clock, opened } = table(on, { diceMode: 'auto' })
  const ran = (await $.tool.call(ASK)) as { result?: { answers: Record<string, string> }; context?: string[] }
  await clock.advance(2000)
  expect(opened.length).toBe(0)
  expect(OPTIONS).toContain(ran.result!.answers['Which database should we use?'])
  expect(ran.context?.[0]).toContain('a d20 roll chose each one')
})

test('/tavern dice auto and /tavern dice manual switch who answers', async ($, on) => {
  const { clock, opened } = table(on, {})
  const auto = await $.command.run(sheet('dice  Auto'))
  expect(auto).toMatchObject({ text: expect.stringContaining('the d20 answers') })
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(opened.length).toBe(0)

  const manual = await $.command.run(sheet('dice manual'))
  expect(manual).toMatchObject({ text: expect.stringContaining('you pick the answer yourself') })
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(opened.length).toBe(1)
})

test('auto dice leaves the card alone with the look off', async ($, on) => {
  const { clock, opened } = table(on, { diceMode: 'auto', enabled: false })
  await $.tool.call(ASK)
  await clock.advance(2000)
  expect(opened.length).toBe(1)
})

test("the question's row shows what the dice chose", async ($, on) => {
  const { clock } = table(on, { diceMode: 'auto' })
  const id = 'toolu_fate1'
  const ran = (await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS, tool_use_id: id } as never)) as { result?: { answers: Record<string, string> } }
  await clock.advance(2000)
  const chosen = ran.result!.answers['Which database should we use?']!
  const roll = rollsFor(id, 1)[0]!
  expect(chosen).toBe(OPTIONS[pick(roll, 3)])

  const row = {
    plugin: 'gilded-tavern',
    component: 'ToolUse',
    requestId: id,
    props: { tool_use_id: id, tool: 'AskUserQuestion', input: { questions: QUESTIONS }, isRunning: false, isErrored: false, isInterrupted: false },
  } as const
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...row, surface })
    expect(await ui.find({ type: 'Text', text: new RegExp(`the dice chose “${chosen}”|fate is fate: “${chosen}”`) })).toBeDefined()
    await ui.unmount()
  }

  // Another question, answered by hand, shows no dice.
  const other = await $.ui.mount({ ...row, requestId: 'toolu_hand', props: { ...row.props, tool_use_id: 'toolu_hand' }, surface: 'desktop' })
  expect(await other.find({ type: 'Text', text: /The dice have chosen/ })).toBeUndefined()
  await other.unmount()
})
