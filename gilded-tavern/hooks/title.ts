import type { EngineInterface } from 'claude-code'

import { CLASS_ICONS, currentClass } from './character'
import type { ClassId } from './character'
import { isEnabled } from './enabled'

// The chat's name in the app's list of chats starts with the icon of the class
// the chat plays: the app's own session tools read and rename it. With the
// look off the icon is taken away again. A title the app would not let the
// mod change (one the person typed, and declined) is left alone after that.

const TITLE_DECLINED = { plugin: 'gilded-tavern', key: 'titleDeclined' } as const

const ICONS = Object.values(CLASS_ICONS).map(icon => icon.replace(/️/g, ''))
const LEADING_ICON = new RegExp(`^(?:${ICONS.join('|')})\\uFE0F?\\s+`, 'u')

export function plainTitle(title: string): string {
  return title.replace(LEADING_ICON, '')
}

// The title with this class's icon in front, or with none.
export function iconTitle(title: string, classId: ClassId | undefined): string {
  const plain = plainTitle(title)

  return classId === undefined ? plain : `${CLASS_ICONS[classId]} ${plain}`
}

// The text of a tool's answer, however it is wrapped.
export function textOf(answer: unknown): string {
  if (typeof answer === 'string') {
    return answer
  }
  if (Array.isArray(answer)) {
    return answer.map(textOf).join('\n')
  }
  if (typeof answer === 'object' && answer !== null) {
    const a = answer as { text?: unknown; content?: unknown; result?: unknown }
    if (typeof a.text === 'string') {
      return a.text
    }
    if (a.content !== undefined) {
      return textOf(a.content)
    }
    if (a.result !== undefined) {
      return textOf(a.result)
    }
  }

  return ''
}

// The session's title out of get_session's answer.
export function titleIn(text: string): string | undefined {
  try {
    const title = (JSON.parse(text) as { title?: unknown } | null)?.title

    return typeof title === 'string' && title.trim() !== '' ? title : undefined
  } catch {
    return undefined
  }
}

const WAS_DECLINED = /declin|denied|refus|not (?:renamed|changed|approved)|unattended/i

// Where the app has no session tools (a terminal), titles are left be.
let isUnavailable = false

export async function markTitle($: EngineInterface): Promise<void> {
  if (isUnavailable) {
    return
  }
  let got
  try {
    got = await $.tool.call({ tool: 'mcp__ccd_session_mgmt__get_session', session_id: 'self' })
  } catch {
    isUnavailable = true

    return
  }
  if (got.deny !== undefined) {
    return
  }
  const title = titleIn(textOf(got.result))
  if (title === undefined) {
    return
  }
  const classId = (await isEnabled($)) ? await currentClass($) : undefined
  const wanted = iconTitle(title, classId)
  const { value: declined } = await $.state.get(TITLE_DECLINED)
  if (wanted === title || declined === title) {
    return
  }
  let isRenamed = false
  try {
    const set = await $.tool.call({ tool: 'mcp__ccd_session_mgmt__set_session_title', session_id: 'self', title: wanted })
    isRenamed = set.deny === undefined && set.isError !== true && !WAS_DECLINED.test(textOf(set.result))
  } catch {
    isRenamed = false
  }
  if (!isRenamed) {
    await $.state.set(TITLE_DECLINED, title, { lasts: 'transcript' })
  }
}

// Marks the title in the background, so nothing waits on the app.
export function retitle($: EngineInterface, delayMs = 1): void {
  $.clock.after(delayMs, () => {
    void markTitle($).catch(error => {
      $.ui.log(`gilded-tavern: the chat's title was not marked: ${String(error)}`)
    })
  })
}
