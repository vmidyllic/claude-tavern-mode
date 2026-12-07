import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// Stands for the engine: records theme calls and command registrations.
function engine(on: On, { refuseCommands = false } = {}) {
  const record = {
    sets: [] as Record<string, unknown>[],
    clears: 0,
    logs: [] as string[],
    commands: [] as string[],
    store: new Map<string, unknown>(),
  }
  on('store.get', (_, e) => ({ value: record.store.get(e.key) }))
  on('store.set', (_, e) => {
    record.store.set(e.key, e.value)

    return { value: { isSet: true, version: 1 } }
  })
  on('theme.set', (_, e) => {
    record.sets.push(e as unknown as Record<string, unknown>)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('theme.clear', () => {
    record.clears += 1

    return { value: { isDrawn: false, reason: 'cleared' } }
  })
  on('ui.log', (_, e) => {
    record.logs.push(JSON.stringify(e))

    return { value: undefined }
  })
  on('command.register', (_, e) => {
    if (refuseCommands) {
      throw new Error('name taken')
    }
    record.commands.push((e as { name: string }).name)

    return { value: { command: (e as { name: string }).name } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  return record
}

// A slash command as the person types it in the composer.
const typed = (args?: string) => ({
  command: 'tavern',
  args: args ?? '',
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})

test('the whole look is accepted, with style and sound, no fallback', async ($, on) => {
  const record = engine(on)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(record.logs).toEqual([])
  expect(record.commands).toEqual(['tavern', 'avatar', 'sheet'])
  expect(record.sets.length).toBe(1)
  const look = record.sets[0]!
  expect(look.style).toBeDefined()
  expect(look.sound).toBeDefined()
  expect((look.backdrop as { scene: string }).scene).toBe('tavern')
})

test('/tavern off clears the look and keeps it off in a new chat; /tavern on brings it back', async ($, on) => {
  const record = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const off = await $.command.run(typed('off'))
  expect(off.text).toContain('off')
  expect(record.clears).toBe(1)
  expect(record.store.get('enabled')).toBe(false)

  // A new chat starts with the look off.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(record.sets.length).toBe(1)

  const onAgain = await $.command.run(typed('on'))
  expect(onAgain.text).toContain('is on')
  expect(record.sets.length).toBe(2)

  // Bare /tavern switches.
  await $.command.run(typed())
  expect(record.clears).toBe(2)

  const bad = await $.command.run(typed('maybe'))
  expect(bad.text).toContain('Usage')
})

test('the backdrop draws the tavern scene on desktop', async $ => {
  const ui = await $.ui.mount({
    plugin: 'gilded-tavern',
    surface: 'desktop',
    component: 'Backdrop',
    props: { scene: 'tavern', plugin: 'gilded-tavern' },
  } as never)

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('after a reload with no session.start, the first turn applies the look once', async ($, on) => {
  const record = engine(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))

  await $.turn.start({ text: 'hello', turnId: 't1' })
  expect(record.commands).toEqual(['tavern', 'avatar', 'sheet'])
  expect(record.sets.length).toBe(1)

  await $.turn.start({ text: 'again', turnId: 't2' })
  expect(record.sets.length).toBe(1)

  // A subagent's turn does not count.
  await $.turn.start({ text: 'sub', turnId: 't3', agentId: 'a1' })
  expect(record.sets.length).toBe(1)
})

test('a refused command name never keeps the look off', async ($, on) => {
  const record = engine(on, { refuseCommands: true })
  on('ui.toast', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(record.sets.length).toBe(1)
})
