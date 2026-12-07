import { expect, mock, test } from 'claude-code/testing'

import { parseAvatarArgs, senderOf } from '../hooks/avatars'
import { CLAUDES, MINE, portraitSvg } from '../hooks/portraits'

const typed = (args: string) => ({
  command: 'avatar',
  args,
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})

const MINE_ROW = {
  plugin: 'gilded-tavern',
  component: 'UserMessage',
  requestId: 'msg_1',
  props: { text: 'hello', origin: { kind: 'sdk' }, isExpanded: true },
} as const

const REPLY = (isFirstOfReply: boolean) =>
  ({
    plugin: 'gilded-tavern',
    component: 'AssistantMessage',
    requestId: `msg_${isFirstOfReply ? 'a' : 'b'}`,
    props: { text: 'Greetings, traveler.', isFirstOfReply },
  }) as const

test('every portrait is plain vector, small, with no pictures', () => {
  for (const id of [...MINE, ...CLAUDES]) {
    const svg = portraitSvg(id, 36)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg.length).toBeLessThan(4000)
    expect(svg).not.toContain('<image')
    expect(svg).not.toContain('href')
  }
})

test('who a row is from, and what /avatar asks', () => {
  expect(senderOf({ origin: { kind: 'composer' } })).toBe('mine')
  expect(senderOf({ origin: { kind: 'sdk' } })).toBe('mine')
  expect(senderOf({ origin: { kind: 'task-notification' } })).toBeUndefined()
  expect(senderOf({ origin: { kind: 'peer' }, from: { name: 'scout' } })).toBe('agent')

  expect(parseAvatarArgs('')).toBe('show')
  expect(parseAvatarArgs('rogue')).toEqual({ isDefault: false, whose: 'mine', id: 'rogue' })
  expect(parseAvatarArgs('default claude raven')).toEqual({ isDefault: true, whose: 'claude', id: 'raven' })
  expect(parseAvatarArgs('Claude None')).toEqual({ isDefault: false, whose: 'claude', id: 'none' })
  expect('error' in (parseAvatarArgs('claude wizard') as object)).toBe(true)
  expect('error' in (parseAvatarArgs('dragon') as object)).toBe(true)
})

test('your messages wear the wizard by default, and /avatar changes it for this chat', async ($, on) => {
  mock.store(on)

  const before = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  expect((await before.find({ type: 'Svg' })) !== undefined).toBe(true)
  await before.unmount()

  const out = await $.command.run(typed('rogue'))
  expect(out.text).toContain('Rogue')

  const after = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  const svg = await after.find({ type: 'Svg' })
  expect(JSON.stringify(svg)).toContain('Rogue portrait')
  await after.unmount()

  await $.command.run(typed('none'))
  const hidden = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  expect(await hidden.find({ type: 'Svg' })).toBeUndefined()
  await hidden.unmount()
})

test("Claude's owl sits only beside the first block of a reply", async ($, on) => {
  mock.store(on)

  const first = await $.ui.mount({ ...REPLY(true), surface: 'desktop' })
  expect(JSON.stringify(await first.find({ type: 'Svg' }))).toContain('Owl familiar portrait')
  await first.unmount()

  const later = await $.ui.mount({ ...REPLY(false), surface: 'desktop' })
  expect(await later.find({ type: 'Svg' })).toBeUndefined()
  await later.unmount()

  await $.command.run(typed('claude oracle'))
  const oracle = await $.ui.mount({ ...REPLY(true), surface: 'desktop' })
  expect(JSON.stringify(await oracle.find({ type: 'Svg' }))).toContain('Crystal oracle portrait')
  await oracle.unmount()
})

test('no portraits on the terminal, or with the look off', async ($, on) => {
  mock.store(on, { enabled: false })

  const off = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  expect(await off.find({ type: 'Svg' })).toBeUndefined()
  await off.unmount()

  const terminal = await $.ui.mount({ ...REPLY(true), surface: 'terminal' })
  expect(await terminal.find({ type: 'Svg' })).toBeUndefined()
  await terminal.unmount()
})

test('with no portrait picked, you wear the portrait of the class this chat plays', async ($, on) => {
  mock.store(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))

  await $.command.run({ ...typed('class bard'), command: 'sheet' })
  const row = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  expect(JSON.stringify(await row.find({ type: 'Svg' }))).toContain('Bard portrait')
  await row.unmount()

  // A portrait picked for the chat still wins.
  await $.command.run(typed('druid'))
  const picked = await $.ui.mount({ ...MINE_ROW, surface: 'desktop' })
  expect(JSON.stringify(await picked.find({ type: 'Svg' }))).toContain('Druid portrait')
  await picked.unmount()
})
