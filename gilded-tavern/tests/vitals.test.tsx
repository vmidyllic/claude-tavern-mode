import { expect, mock, test } from 'claude-code/testing'

import { durationOf, meterOf, vitalsFrom } from '../hooks/vitals'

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

const NOW = Date.parse('2026-12-04T10:00:00Z')

test('limits are read as what is left, whole again once reset', () => {
  const vitals = vitalsFrom([
    { kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-12-04T12:14:00Z' },
    { kind: 'seven_day', percentUsed: 36, resetsAt: '2026-12-07T14:00:00Z' },
    { kind: 'spend_limit', percentUsed: 90 },
  ])
  expect(vitals).toEqual({
    fiveHour: { percentUsed: 23.5, resetsAt: '2026-12-04T12:14:00Z' },
    sevenDay: { percentUsed: 36, resetsAt: '2026-12-07T14:00:00Z' },
  })
  expect(meterOf(vitals.fiveHour, NOW)).toEqual({ left: 77, until: '2h 14m' })
  expect(meterOf(vitals.sevenDay, NOW)).toEqual({ left: 64, until: '3d 4h' })
  // Past its reset, the window is whole again.
  expect(meterOf(vitals.fiveHour, Date.parse('2026-12-04T13:00:00Z'))).toEqual({ left: 100 })
  expect(meterOf({ percentUsed: 104 }, NOW)).toEqual({ left: 0 })
  expect(meterOf(undefined, NOW)).toBeUndefined()
  expect(durationOf(30 * 1000)).toBe('1m')
})

test('the sheet shows health and mana from the last reading', async ($, on) => {
  mock.store(on, {
    vitals: {
      fiveHour: { percentUsed: 23.5, resetsAt: '2026-12-04T12:14:00Z' },
      sevenDay: { percentUsed: 36, resetsAt: '2026-12-07T14:00:00Z' },
    },
  })
  mock.clock(on, { now: NOW })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Health 64 \/ 100 · heals in 3d 4h/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Mana 77 \/ 100 · refills in 2h 14m/ })).toBeDefined()
  await ui.unmount()
})

test("a new chat's own reading is used when none is kept", async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: NOW })
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 100, resetsAt: '2026-12-04T10:20:00Z' }] },
  }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Mana 0 \/ 100 · refills in 20m/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Health \d/ })).toBeUndefined()
  await ui.unmount()
})

test('before any reading the sheet says where health and mana come from', async ($, on) => {
  mock.store(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Health and mana \(your weekly and 5-hour limits\)/ })).toBeDefined()
  await ui.unmount()
})
