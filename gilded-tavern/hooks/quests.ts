import type { EngineInterface } from 'claude-code'

import { MAX_DEEDS, currentClass, isClassId, updateCharacter } from './character'
import type { Character, ClassId } from './character'
import { isEnabled } from './enabled'
import { bumpTick } from './sheet'

// Quests: each pull request Claude opens is a quest begun, worth XP for the
// hero the chat plays, and the quest is complete when the PR is merged, worth
// more XP for that same hero. A run of `gh pr create` counts when it succeeds
// and prints the new PR's address; each PR counts once, whichever chat saw it.
// Merges happen on GitHub, so open quests are looked up with `gh pr view` now
// and then: as a chat starts, at most every few minutes as turns start, when
// the sheet is opened, and right after Claude runs `gh pr merge`.

export const QUEST_XP = 100
export const MERGE_XP = 200

const REWARDED_KEY = 'questsRewarded'
const OPEN_KEY = 'questsOpen'
const CHECKED_KEY = 'questsCheckedAt'
const MAX_REMEMBERED = 500
const MAX_OPEN = 50

// How often turns may look for merges, and how long a PR is watched.
export const CHECK_EVERY_MS = 10 * 60 * 1000
const WATCH_FOR_MS = 90 * 24 * 60 * 60 * 1000

export type PullRequest = { url: string; repo: string; number: number; title?: string }

// A PR that was opened and is not merged yet, with the hero who opened it.
export type OpenQuest = PullRequest & { classId: ClassId; at: number }

const PR_URL = /https?:\/\/[^\s/]+\/([^\s/]+\/[^\s/]+)\/pull\/(\d+)/

// The title given with --title or -t, quoted or not.
export function titleOf(command: string): string | undefined {
  const m = /(?:^|\s)(?:--title|-t)(?:\s+|=)(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\s"']+))/.exec(command)
  const raw = m?.[1] ?? m?.[2] ?? m?.[3]
  const title = raw?.replace(/\\(.)/g, '$1').trim()

  return title === undefined || title === '' ? undefined : title
}

// The pull request a shell command opened, or undefined when it opened none.
export function pullRequestCreated(command: string, stdout: string): PullRequest | undefined {
  if (!/\bgh\s+pr\s+create\b/.test(command)) {
    return undefined
  }
  const m = PR_URL.exec(stdout)
  if (m === null) {
    return undefined
  }
  const title = titleOf(command)

  return { url: m[0], repo: m[1]!, number: Number(m[2]), ...(title !== undefined ? { title } : {}) }
}

// Whether a shell command merged, or asked GitHub to merge, a pull request.
export function isMergeCommand(command: string): boolean {
  return /\bgh\s+pr\s+merge\b/.test(command)
}

const named = (pr: PullRequest) => `#${pr.number}${pr.title !== undefined ? ` ${pr.title}` : ''}`.slice(0, 80)

// The hero with a quest begun: XP, and a deed on the sheet.
export function beginQuest(c: Character, pr: PullRequest, now: number): Character {
  return {
    ...c,
    xp: c.xp + QUEST_XP,
    deeds: [{ at: now, header: 'Quest begun', answer: named(pr), reason: `+${QUEST_XP} XP · ${pr.repo}`, isQuest: true as const }, ...c.deeds].slice(0, MAX_DEEDS),
  }
}

// The hero with a quest complete: the PR was merged.
export function completeQuest(c: Character, pr: PullRequest, now: number): Character {
  return {
    ...c,
    xp: c.xp + MERGE_XP,
    deeds: [{ at: now, header: 'Quest complete', answer: named(pr), reason: `+${MERGE_XP} XP · merged into ${pr.repo}`, isQuest: true as const, isMerged: true as const }, ...c.deeds].slice(0, MAX_DEEDS),
  }
}

// What `gh pr view --json state` says of a PR.
export type PullRequestState = 'OPEN' | 'MERGED' | 'CLOSED'

export function stateOf(stdout: string): PullRequestState | undefined {
  try {
    const state = (JSON.parse(stdout) as { state?: unknown } | null)?.state

    return state === 'OPEN' || state === 'MERGED' || state === 'CLOSED' ? state : undefined
  } catch {
    return undefined
  }
}

function openQuestsIn(raw: unknown): OpenQuest[] {
  if (!Array.isArray(raw)) {
    return []
  }

  return raw.filter(
    (q): q is OpenQuest =>
      typeof q === 'object' &&
      q !== null &&
      typeof q.url === 'string' &&
      typeof q.repo === 'string' &&
      typeof q.number === 'number' &&
      (q.title === undefined || typeof q.title === 'string') &&
      isClassId(q.classId) &&
      typeof q.at === 'number',
  )
}

// Changes the open quests in one versioned write; answers what the change
// answered, or false when the list kept changing under it.
async function changeOpen($: EngineInterface, change: (open: OpenQuest[]) => OpenQuest[] | undefined): Promise<boolean> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = await $.store.get(OPEN_KEY, { isVersioned: true })
    const next = change(openQuestsIn(held.value))
    if (next === undefined) {
      return false
    }
    const written = await $.store.set(OPEN_KEY, next.slice(0, MAX_OPEN), { ifVersion: held.version })
    if (written.isSet) {
      return true
    }
  }

  return false
}

function watch($: EngineInterface, quest: OpenQuest): Promise<boolean> {
  return changeOpen($, open => (open.some(q => q.url === quest.url) ? undefined : [quest, ...open]))
}

// Takes a quest off the open list; true for the one caller that took it, so a
// merge is rewarded once even when two chats look at the same time.
function unwatch($: EngineInterface, url: string): Promise<boolean> {
  return changeOpen($, open => (open.some(q => q.url === url) ? open.filter(q => q.url !== url) : undefined))
}

// Marks a PR as rewarded for opening; false when it already was.
async function claim($: EngineInterface, url: string): Promise<boolean> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = await $.store.get(REWARDED_KEY, { isVersioned: true })
    const urls = Array.isArray(held.value) ? held.value.filter((u): u is string => typeof u === 'string') : []
    if (urls.includes(url)) {
      return false
    }
    const written = await $.store.set(REWARDED_KEY, [url, ...urls].slice(0, MAX_REMEMBERED), { ifVersion: held.version })
    if (written.isSet) {
      return true
    }
  }

  return false
}

async function recordQuest($: EngineInterface, classId: ClassId, pr: PullRequest): Promise<void> {
  try {
    if (!(await claim($, pr.url))) {
      return
    }
    const now = await $.clock.now()
    await watch($, { ...pr, classId, at: now })
    await updateCharacter($, classId, c => beginQuest(c, pr, now))
    await bumpTick($)
  } catch (error) {
    $.ui.log(`gilded-tavern: the quest for ${pr.url} was not recorded: ${String(error)}`)
  }
}

// After a shell command: if it opened a pull request, the quest is recorded in
// the background, so the command's result is never held up. If it merged one,
// the open quests are looked up a moment later.
export async function rewardPullRequest($: EngineInterface, command: string, result: unknown): Promise<void> {
  if (isMergeCommand(command)) {
    lookForMerges($, { minGapMs: 0, delayMs: 3000 })

    return
  }
  const stdout = typeof result === 'object' && result !== null ? (result as { stdout?: unknown }).stdout : undefined
  const pr = pullRequestCreated(command, typeof stdout === 'string' ? stdout : '')
  if (pr === undefined || !(await isEnabled($))) {
    return
  }
  const classId = await currentClass($)
  $.clock.after(1, () => {
    void recordQuest($, classId, pr)
  })
}

// gh may not be on the app's own PATH, so its usual homes are tried too.
const GH = ['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh']

async function stateOnGitHub($: EngineInterface, url: string): Promise<PullRequestState | undefined> {
  for (const gh of GH) {
    let ran
    try {
      ran = await $.process.run([gh, 'pr', 'view', url, '--json', 'state'], { timeoutMs: 20000 })
    } catch {
      continue
    }

    return ran.exitCode === 0 ? stateOf(ran.stdout) : undefined
  }

  return undefined
}

// One look at a time in this chat; a look asked for meanwhile runs after it.
let isLooking = false
let gapAskedMeanwhile: number | undefined

// Looks up the open quests on GitHub and rewards the merged ones, at most once
// every `minGapMs` across all chats. Closed PRs, and PRs watched for longer
// than three months, are let go.
export async function checkQuests($: EngineInterface, minGapMs = CHECK_EVERY_MS): Promise<void> {
  if (!(await isEnabled($))) {
    return
  }
  const open = await $.store.get(OPEN_KEY)
  const quests = openQuestsIn(open)
  if (quests.length === 0) {
    return
  }
  const now = await $.clock.now()
  const last = await $.store.get(CHECKED_KEY)
  if (typeof last === 'number' && now - last < minGapMs) {
    return
  }
  await $.store.set(CHECKED_KEY, now)

  let isRewarded = false
  for (const quest of quests) {
    const state = await stateOnGitHub($, quest.url)
    if (state === 'MERGED') {
      if (await unwatch($, quest.url)) {
        await updateCharacter($, quest.classId, c => completeQuest(c, quest, now))
        isRewarded = true
      }
    } else if (state === 'CLOSED' || (state !== 'OPEN' && now - quest.at > WATCH_FOR_MS)) {
      await unwatch($, quest.url)
    }
  }
  if (isRewarded) {
    await bumpTick($)
  }
}

function look($: EngineInterface, minGapMs: number): void {
  if (isLooking) {
    gapAskedMeanwhile = Math.min(gapAskedMeanwhile ?? minGapMs, minGapMs)

    return
  }
  isLooking = true
  void checkQuests($, minGapMs)
    .catch(error => {
      $.ui.log(`gilded-tavern: merged pull requests could not be looked up: ${String(error)}`)
    })
    .finally(() => {
      isLooking = false
      const again = gapAskedMeanwhile
      gapAskedMeanwhile = undefined
      if (again !== undefined) {
        look($, again)
      }
    })
}

// Starts a look for merges in the background, so nothing waits on GitHub.
export function lookForMerges($: EngineInterface, { minGapMs = CHECK_EVERY_MS, delayMs = 1 }: { minGapMs?: number; delayMs?: number } = {}): void {
  $.clock.after(delayMs, () => {
    look($, minGapMs)
  })
}
