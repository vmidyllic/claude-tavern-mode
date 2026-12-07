import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { iconTitle, plainTitle, textOf, titleIn } from '../hooks/title'

test('the class icon goes in front of the title, once', () => {
  expect(iconTitle('Fix the login bug', 'rogue')).toBe('🗡️ Fix the login bug')
  expect(iconTitle('🧙 Fix the login bug', 'rogue')).toBe('🗡️ Fix the login bug')
  expect(iconTitle('🗡 Fix the login bug', 'rogue')).toBe('🗡️ Fix the login bug')
  expect(iconTitle('🎻 Fix the login bug', undefined)).toBe('Fix the login bug')
  expect(plainTitle('⚔️ Duel')).toBe('Duel')
  // A title that merely starts with another emoji keeps it.
  expect(plainTitle('🚀 Launch')).toBe('🚀 Launch')
  expect(titleIn(textOf([{ type: 'text', text: '{"title":"Fix the login bug","state":"idle"}' }]))).toBe('Fix the login bug')
  expect(titleIn('not json')).toBeUndefined()
})

const sheet = (args: string) => ({
  command: 'sheet',
  args,
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})

// Stands in for the desktop app's session tools.
function app(on: On, session: { title: string; declines?: boolean }) {
  const renames: string[] = []
  on('tool.call', { tool: 'mcp__ccd_session_mgmt__get_session' }, () => ({
    result: [{ type: 'text', text: JSON.stringify({ sessionId: 'local_1', title: session.title }) }],
  }))
  on('tool.call', { tool: 'mcp__ccd_session_mgmt__set_session_title' }, (_, e) => {
    const asked = (e as { title: string }).title
    renames.push(asked)
    if (session.declines === true) {
      return { result: [{ type: 'text', text: 'The user declined the new title.' }] }
    }
    session.title = asked

    return { result: [{ type: 'text', text: `Renamed to "${asked}".` }] }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))

  return renames
}

test("picking a class marks the chat's name with its icon", async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: 1000 })
  const session = { title: 'Fix the login bug' }
  const renames = app(on, session)

  await $.command.run(sheet('class rogue'))
  await clock.advance(50)
  expect(session.title).toBe('🗡️ Fix the login bug')

  await $.command.run(sheet('class bard'))
  await clock.advance(50)
  expect(session.title).toBe('🎻 Fix the login bug')
  expect(renames).toEqual(['🗡️ Fix the login bug', '🎻 Fix the login bug'])
})

test('a declined rename is not asked again for the same title', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on, { now: 1000 })
  const session = { title: 'My own name', declines: true }
  const renames = app(on, session)

  await $.command.run(sheet('class druid'))
  await clock.advance(50)
  await $.command.run(sheet('class ranger'))
  await clock.advance(50)
  expect(renames).toEqual(['🌿 My own name'])
  expect(session.title).toBe('My own name')
})
