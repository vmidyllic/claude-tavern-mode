import type { EngineInterface, On } from 'claude-code'

import { currentClass } from './character'
import { isEnabled } from './enabled'
import { CLAUDES, MINE, PORTRAITS, portraitSvg } from './portraits'

// Portraits beside the conversation: the person's beside their messages,
// Claude's beside the first block of each reply, and a raven beside messages
// other agents send. Each chat keeps its own choice; a default covers new chats.
// With neither, the person wears the portrait of the class the chat plays.

const AVATAR_MINE = { plugin: 'gilded-tavern', key: 'avatarMine' } as const
const AVATAR_CLAUDE = { plugin: 'gilded-tavern', key: 'avatarClaude' } as const

const DEFAULT_MINE_KEY = 'avatarDefaultMine'
const DEFAULT_CLAUDE_KEY = 'avatarDefaultClaude'

export const NONE = 'none'
const SIZE = 36

const mineIds: readonly string[] = MINE
const claudeIds: readonly string[] = CLAUDES

// Who sent a user-role row: the person, another agent, or nobody to draw for.
export function senderOf(props: { origin: { kind: string }; from?: unknown }): 'mine' | 'agent' | undefined {
  if (props.from !== undefined) {
    return 'agent'
  }

  return ['composer', 'sdk', 'bridge', 'unclassified'].includes(props.origin.kind) ? 'mine' : undefined
}

async function myPortrait($: EngineInterface): Promise<string> {
  const { value } = await $.state.get(AVATAR_MINE)
  if (value !== undefined && (value === NONE || mineIds.includes(value))) {
    return value
  }
  const fallback = await $.store.get(DEFAULT_MINE_KEY)
  if (typeof fallback === 'string' && (fallback === NONE || mineIds.includes(fallback))) {
    return fallback
  }

  return currentClass($)
}

async function claudePortrait($: EngineInterface): Promise<string> {
  const { value } = await $.state.get(AVATAR_CLAUDE)
  if (value !== undefined && (value === NONE || claudeIds.includes(value))) {
    return value
  }
  const fallback = await $.store.get(DEFAULT_CLAUDE_KEY)

  return typeof fallback === 'string' && (fallback === NONE || claudeIds.includes(fallback)) ? fallback : 'owl'
}

const HELP = `Portraits: /avatar <${[...MINE, NONE].join('|')}> sets yours in this chat; /avatar claude <${[...CLAUDES, NONE].join('|')}> sets Claude's; put "default" first to set it for new chats too (/avatar default rogue).`

// What /avatar was asked to do, or why it can't.
export function parseAvatarArgs(args: string): { isDefault: boolean; whose: 'mine' | 'claude'; id: string } | { error: string } | 'show' {
  const words = args.trim().toLowerCase().split(/\s+/).filter(w => w !== '')
  if (words.length === 0) {
    return 'show'
  }
  let isDefault = false
  if (words[0] === 'default') {
    isDefault = true
    words.shift()
  }
  let whose: 'mine' | 'claude' = 'mine'
  if (words[0] === 'claude') {
    whose = 'claude'
    words.shift()
  }
  const id = words[0]
  const allowed = whose === 'mine' ? mineIds : claudeIds
  if (id === undefined || words.length > 1 || (id !== NONE && !allowed.includes(id))) {
    return { error: `I don't know that portrait. ${HELP}` }
  }

  return { isDefault, whose, id }
}

const nameOf = (id: string) => (id === NONE ? 'no portrait' : (PORTRAITS[id]?.label ?? id))

export async function setUpAvatars($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: 'avatar',
      description: 'Portraits beside the chat: /avatar <class>, /avatar claude <owl|raven|oracle|none>',
      argumentHint: '[default] [claude] <portrait>',
      immediate: true,
    })
  } catch (error) {
    $.ui.toast(`Gilded Tavern: the /avatar command could not be added: ${String(error)}`)
  }
}

export function registerAvatars(on: On) {
  on('command.run', { command: 'avatar' }, async ($, e) => {
    const asked = parseAvatarArgs(e.args)
    if (asked === 'show') {
      return { text: `In this chat you are the ${nameOf(await myPortrait($))}, and Claude is the ${nameOf(await claudePortrait($))}. ${HELP}` }
    }
    if ('error' in asked) {
      return { text: asked.error }
    }

    if (asked.whose === 'mine') {
      await $.state.set(AVATAR_MINE, asked.id, { lasts: 'transcript' })
      if (asked.isDefault) {
        await $.store.set(DEFAULT_MINE_KEY, asked.id)
      }
    } else {
      await $.state.set(AVATAR_CLAUDE, asked.id, { lasts: 'transcript' })
      if (asked.isDefault) {
        await $.store.set(DEFAULT_CLAUDE_KEY, asked.id)
      }
    }
    const who = asked.whose === 'mine' ? 'Your portrait' : "Claude's portrait"

    return { text: `${who} is now the ${nameOf(asked.id)}${asked.isDefault ? ', here and in new chats' : ' in this chat'}.` }
  }).catch(() => ({ text: 'Gilded Tavern: /avatar failed. Try again, or ask Claude to check the mod.' }))

  // The person's messages, and messages other agents send: portrait on the right.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface === 'terminal') {
      return row
    }
    const sender = senderOf(e.props)
    if (sender === undefined || !(await isEnabled($))) {
      return row
    }
    const id = sender === 'agent' ? 'raven' : await myPortrait($)
    if (id === NONE) {
      return row
    }
    const { Box, Svg } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" alignItems="flex-start" justifyContent="flex-end" gap="sm">
        <Box flexDirection="column" flexShrink={1} flexGrow={1}>
          {row}
        </Box>
        <Svg source={portraitSvg(id, SIZE)} alt={`${nameOf(id)} portrait`} width={SIZE} height={SIZE} />
      </Box>
    )
  })

  // Claude's reply: portrait on the left of its first block only.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const row = await next(e)
    if (e.surface === 'terminal' || !e.props.isFirstOfReply || !(await isEnabled($))) {
      return row
    }
    const id = await claudePortrait($)
    if (id === NONE) {
      return row
    }
    const { Box, Svg } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" alignItems="flex-start" gap="sm">
        <Svg source={portraitSvg(id, SIZE)} alt={`${nameOf(id)} portrait`} width={SIZE} height={SIZE} />
        <Box flexDirection="column" flexShrink={1} flexGrow={1}>
          {row}
        </Box>
      </Box>
    )
  })
}
