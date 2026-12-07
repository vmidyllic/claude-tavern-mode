import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { newCharacter } from '../hooks/character'
import { MERGE_XP, QUEST_XP, beginQuest, completeQuest, isMergeCommand, pullRequestCreated, stateOf, titleOf } from '../hooks/quests'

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

const CREATE = 'gh pr create --base main --title "Dice that rattle" --body "$(cat <<\'EOF\'\nSounds.\nEOF\n)"'
const CREATED = { stdout: 'https://github.com/someone/tavern/pull/7\n', stderr: 'Creating pull request for dice into main\n', interrupted: false }

test('a pull request is read from gh pr create and its output', () => {
  expect(pullRequestCreated(CREATE, CREATED.stdout)).toEqual({
    url: 'https://github.com/someone/tavern/pull/7',
    repo: 'someone/tavern',
    number: 7,
    title: 'Dice that rattle',
  })
  // Other commands, and gh runs that opened nothing, are no quest.
  expect(pullRequestCreated('gh pr view 7', CREATED.stdout)).toBeUndefined()
  expect(pullRequestCreated('gh pr create --web', 'Opening github.com/... in your browser.')).toBeUndefined()
  expect(pullRequestCreated('git push -u origin dice', '')).toBeUndefined()
  // With no title given, the PR still counts.
  expect(pullRequestCreated('cd repo && gh pr create --fill', CREATED.stdout)?.title).toBeUndefined()

  expect(titleOf("gh pr create -t 'Single quoted'")).toBe('Single quoted')
  expect(titleOf('gh pr create --title=Bare --body x')).toBe('Bare')
  expect(titleOf('gh pr create --title "Say \\"hi\\""')).toBe('Say "hi"')
})

test('a quest gives XP and a deed when begun, and more when complete', () => {
  const pr = pullRequestCreated(CREATE, CREATED.stdout)!
  const begun = beginQuest(newCharacter(), pr, 5)
  expect(begun.xp).toBe(QUEST_XP)
  expect(begun.deeds[0]).toEqual({ at: 5, header: 'Quest begun', answer: '#7 Dice that rattle', reason: `+${QUEST_XP} XP · someone/tavern`, isQuest: true })
  const done = completeQuest(begun, pr, 9)
  expect(done.xp).toBe(QUEST_XP + MERGE_XP)
  expect(done.deeds[0]).toEqual({ at: 9, header: 'Quest complete', answer: '#7 Dice that rattle', reason: `+${MERGE_XP} XP · merged into someone/tavern`, isQuest: true, isMerged: true })
  expect(done.deeds[1]).toEqual(begun.deeds[0])
})

test('merges and PR states are read', () => {
  expect(isMergeCommand('gh pr merge 7 --squash --delete-branch')).toBe(true)
  expect(isMergeCommand('cd repo && gh pr merge --auto')).toBe(true)
  expect(isMergeCommand('gh pr view 7')).toBe(false)
  expect(stateOf('{"state":"MERGED"}\n')).toBe('MERGED')
  expect(stateOf('{"state":"OPEN"}')).toBe('OPEN')
  expect(stateOf('{"state":"DRAFT"}')).toBeUndefined()
  expect(stateOf('not json')).toBeUndefined()
})

// Stands in for the engine around shell commands.
function shell(on: On, store: Record<string, unknown>, answer: () => unknown) {
  mock.store(on, store)
  const clock = mock.clock(on, { now: 1000 })
  const logs: string[] = []
  on('ui.log', (_, e) => {
    logs.push(JSON.stringify(e))

    return { value: undefined }
  })
  on('tool.call', answer as never)
  on('ui.open', () => ({ value: { isPlaced: true } }))

  return { clock, logs }
}

test('each new pull request earns the chat hero XP, once', async ($, on) => {
  const { clock, logs } = shell(on, {}, () => ({ result: CREATED }))

  for (let i = 0; i < 3; i++) {
    const ran = await $.tool.call({ tool: 'Bash', command: CREATE } as never)
    expect('result' in ran).toBe(true)
    await clock.advance(50)
  }
  expect(logs).toEqual([])

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 2 Wizard/ })).toBeDefined()
  // Counted once: three times would be 300 XP, level 3.
  expect(await ui.find({ type: 'Text', text: /Quest begun: #7 Dice that rattle/ })).toBeDefined()
  await ui.unmount()
})

test('a failed gh pr create earns nothing', async ($, on) => {
  // gh says so on stderr, with the address of the PR that already exists.
  const { clock } = shell(on, {}, () => ({
    result: { stdout: '', stderr: 'a pull request for branch "dice" into branch "main" already exists:\nhttps://github.com/someone/tavern/pull/7', interrupted: false },
  }))
  await $.tool.call({ tool: 'Bash', command: CREATE } as never)
  await clock.advance(50)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 1 Wizard/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /No deeds yet/ })).toBeDefined()
  await ui.unmount()
})

test('no quest while the look is off', async ($, on) => {
  const sets: string[] = []
  on('store.get', (_, e) => ({ value: e.key === 'enabled' ? false : undefined }))
  on('store.set', (_, e) => {
    sets.push(e.key)

    return { value: { isSet: true, version: 1 } }
  })
  const clock = mock.clock(on, { now: 1000 })
  on('tool.call', () => ({ result: CREATED }))

  await $.tool.call({ tool: 'Bash', command: CREATE } as never)
  await clock.advance(50)
  expect(sets).toEqual([])
})

const PR7 = 'https://github.com/someone/tavern/pull/7'

// Stands in for GitHub as gh reports it: every PR is in `gh.state`. A path in
// `missing` can't be started, as gh off the app's PATH.
function github(on: On, gh: { state: string; missing?: string }) {
  const calls: string[][] = []
  on('process.run', (_, e) => {
    if (e.argv[0] === gh.missing) {
      return { deny: 'not found' }
    }
    calls.push([...e.argv])

    return { value: { exitCode: 0, stdout: `${JSON.stringify({ state: gh.state })}\n`, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })

  return calls
}

const sheet = (args: string) => ({
  command: 'sheet',
  args,
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})

test('a merged pull request completes the quest for the hero who opened it, once', async ($, on) => {
  const { clock, logs } = shell(on, {}, () => ({ result: CREATED }))
  const gh = { state: 'OPEN' }
  const calls = github(on, gh)

  await $.tool.call({ tool: 'Bash', command: CREATE } as never)
  await clock.advance(50)
  // The chat moves on to another hero before the PR is merged.
  await $.command.run(sheet('class rogue'))

  // Opening the sheet looks for merges, at most once a minute.
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls).toEqual([['gh', 'pr', 'view', PR7, '--json', 'state']])

  gh.state = 'MERGED'
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls.length).toBe(1)
  await clock.advance(60 * 1000)
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls.length).toBe(2)

  // Once complete, the PR is not looked up again.
  await clock.advance(60 * 1000)
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls.length).toBe(2)

  const party = await $.command.run(sheet('class'))
  expect(party).toMatchObject({ text: expect.stringContaining('Wizard level 3') })
  expect(party).toMatchObject({ text: expect.stringContaining('Rogue (new) ← this chat') })

  await $.command.run(sheet('class wizard'))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Quest complete: #7 Dice that rattle/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Quest begun: #7 Dice that rattle/ })).toBeDefined()
  await ui.unmount()
  expect(logs).toEqual([])
})

test('gh pr merge looks for completed quests at once', async ($, on) => {
  const { clock, logs } = shell(on, {}, () => ({ result: CREATED }))
  const gh = { state: 'OPEN', missing: 'gh' }
  const calls = github(on, gh)

  await $.tool.call({ tool: 'Bash', command: CREATE } as never)
  await clock.advance(50)
  gh.state = 'MERGED'
  await $.tool.call({ tool: 'Bash', command: 'gh pr merge 7 --squash --delete-branch' } as never)
  await clock.advance(5000)
  expect(logs).toEqual([])
  // gh was found in its Homebrew home.
  expect(calls).toEqual([['/opt/homebrew/bin/gh', 'pr', 'view', PR7, '--json', 'state']])

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 3 Wizard/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Quest complete: #7 Dice that rattle/ })).toBeDefined()
  await ui.unmount()
})

test('a PR closed without a merge is let go, with no XP', async ($, on) => {
  const { clock } = shell(on, {}, () => ({ result: CREATED }))
  const gh = { state: 'CLOSED' }
  const calls = github(on, gh)

  await $.tool.call({ tool: 'Bash', command: CREATE } as never)
  await clock.advance(50)
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls.length).toBe(1)

  gh.state = 'MERGED'
  await clock.advance(60 * 1000)
  await $.command.run(sheet(''))
  await clock.advance(50)
  expect(calls.length).toBe(1)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 2 Wizard/ })).toBeDefined()
  await ui.unmount()
})
