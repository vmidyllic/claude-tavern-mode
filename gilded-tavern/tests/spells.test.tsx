import { expect, mock, test } from 'claude-code/testing'

import { castingState, spellFor } from '../hooks/spells'

const ROW = (tool: string, input: unknown, state: Partial<{ isRunning: boolean; isErrored: boolean; isInterrupted: boolean }> = {}) =>
  ({
    plugin: 'gilded-tavern',
    component: 'ToolUse',
    requestId: `toolu_${tool}`,
    props: { tool_use_id: `toolu_${tool}`, tool, input, isRunning: false, isErrored: false, isInterrupted: false, ...state },
  }) as const

test('each kind of tool call casts its own spell', () => {
  expect(spellFor('Read', { file_path: 'a.ts' })).toEqual({ name: 'Scrying', school: 'Divination' })
  expect(spellFor('Edit', {}).name).toBe('Rune Scribing')
  expect(spellFor('Write', {}).name).toBe('Inscribe Scroll')
  expect(spellFor('Agent', {}).name).toBe('Summon Familiar')
  expect(spellFor('mcp__ccd_turn__update_plan', {}).name).toBe('Quest Log')
  expect(spellFor('mcp__Claude_Browser__navigate', {}).name).toBe('Crystal Gaze')
  expect(spellFor('mcp__some_server__thing', {}).name).toBe('Pact Ritual')
  expect(spellFor('SomethingNew', {}).name).toBe('Cantrip')

  expect(spellFor('Bash', { command: 'go test ./...' }).name).toBe('Trial by Fire')
  expect(spellFor('Bash', { command: 'git commit -m x' }).name).toBe('Seal the Chronicle')
  expect(spellFor('Bash', { command: 'git status' }).name).toBe('Read the Chronicle')
  expect(spellFor('Bash', { command: 'rm -rf build' }).name).toBe('Unmaking')
  expect(spellFor('Bash', { command: 'npm install' }).name).toBe('Conjure Provisions')
  expect(spellFor('Bash', { command: 'ls -la' }).name).toBe('Glimpse')
  expect(spellFor('Bash', { command: 'echo hi' }).name).toBe('Invocation')
  expect(spellFor('Bash', 'not an object').name).toBe('Invocation')
})

test('the label says how the casting went', () => {
  expect(castingState({ isRunning: true, isErrored: false, isInterrupted: false })).toContain('casting')
  expect(castingState({ isRunning: false, isErrored: true, isInterrupted: false })).toContain('fizzled')
  expect(castingState({ isRunning: false, isErrored: false, isInterrupted: true })).toContain('dispelled')
  expect(castingState({ isRunning: false, isErrored: false, isInterrupted: false })).toBe('')
})

test('desktop: a spell label sits beside the row', async ($, on) => {
  mock.store(on)

  const read = await $.ui.mount({ ...ROW('Read', { file_path: 'a.ts' }), surface: 'desktop' })
  expect(await read.find({ type: 'Text', text: /✦ Scrying/ })).toBeDefined()
  await read.unmount()

  const running = await $.ui.mount({ ...ROW('Bash', { command: 'go test ./...' }, { isRunning: true }), surface: 'desktop' })
  expect(await running.find({ type: 'Text', text: /Trial by Fire · casting/ })).toBeDefined()
  await running.unmount()
})

test('no spells on the terminal, or with the look off', async ($, on) => {
  mock.store(on, { enabled: false })
  const off = await $.ui.mount({ ...ROW('Read', {}), surface: 'desktop' })
  expect(await off.find({ type: 'Text', text: /Scrying/ })).toBeUndefined()
  await off.unmount()
})

test('the terminal keeps its own rows', async ($, on) => {
  mock.store(on)
  const terminal = await $.ui.mount({ ...ROW('Read', {}), surface: 'terminal' })
  expect(await terminal.find({ type: 'Text', text: /Scrying/ })).toBeUndefined()
  await terminal.unmount()
})
