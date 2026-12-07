import type { On } from 'claude-code'

import { autoRollFor, bands, diceSvg, fateLine, short } from './d20'
import { isEnabled } from './enabled'

// Claude's tool calls as spells: a small colored label before each tool row,
// named for what the call does and colored by its school of magic. The row
// itself stays the app's own, so clicking it still opens the details.

export type School = 'Divination' | 'Evocation' | 'Transmutation' | 'Conjuration' | 'Enchantment' | 'Abjuration' | 'Necromancy'

export type Spell = { name: string; school: School }

const DICE_GOLD = '#c9a24a'
const DICE_BLOOD = '#c0472f'

export const SCHOOL_COLORS: Record<School, string> = {
  Divination: '#8fb3e0',
  Evocation: '#e3954a',
  Transmutation: '#8fbf63',
  Conjuration: '#b49ae6',
  Enchantment: '#e08bb5',
  Abjuration: '#d9b45a',
  Necromancy: '#a8b98a',
}

const commandOf = (input: unknown): string => {
  if (typeof input === 'object' && input !== null) {
    const command = (input as { command?: unknown }).command
    if (typeof command === 'string') {
      return command.trim()
    }
  }

  return ''
}

// A shell command's spell, by what it most likely does.
function shellSpell(command: string): Spell {
  const c = command.toLowerCase()
  if (/(^|[;&|]\s*)(rm|rmdir)\s/.test(c)) {
    return { name: 'Unmaking', school: 'Necromancy' }
  }
  if (/\b(test|tests|jest|vitest|pytest|mocha|go test|cargo test|plugin test)\b/.test(c)) {
    return { name: 'Trial by Fire', school: 'Evocation' }
  }
  if (/^git\s+(commit|push|merge|rebase|tag)\b/.test(c)) {
    return { name: 'Seal the Chronicle', school: 'Abjuration' }
  }
  if (/^git\b/.test(c) || /^gh\b/.test(c)) {
    return { name: 'Read the Chronicle', school: 'Divination' }
  }
  if (/\b(npm|pnpm|yarn|bun|pip|brew|cargo|go)\s+(install|add|get|i)\b/.test(c)) {
    return { name: 'Conjure Provisions', school: 'Conjuration' }
  }
  if (/\b(build|make|tsc|compile|bundle)\b/.test(c)) {
    return { name: 'Forge', school: 'Transmutation' }
  }
  if (/^(ls|cat|head|tail|find|grep|rg|wc|sed -n|stat|du|tree)\b/.test(c)) {
    return { name: 'Glimpse', school: 'Divination' }
  }

  return { name: 'Invocation', school: 'Evocation' }
}

// The spell a tool call casts.
export function spellFor(tool: string, input: unknown): Spell {
  switch (tool) {
    case 'Read':
      return { name: 'Scrying', school: 'Divination' }
    case 'Grep':
      return { name: 'Seeking Light', school: 'Divination' }
    case 'Glob':
      return { name: 'Find the Path', school: 'Divination' }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { name: 'Rune Scribing', school: 'Transmutation' }
    case 'Write':
      return { name: 'Inscribe Scroll', school: 'Conjuration' }
    case 'Bash':
      return shellSpell(commandOf(input))
    case 'WebSearch':
      return { name: 'Far Sight', school: 'Divination' }
    case 'WebFetch':
      return { name: 'Sending', school: 'Divination' }
    case 'Agent':
    case 'Task':
      return { name: 'Summon Familiar', school: 'Conjuration' }
    case 'AskUserQuestion':
      return { name: 'Parley', school: 'Enchantment' }
    case 'Skill':
      return { name: 'Study the Tome', school: 'Divination' }
    case 'ToolSearch':
      return { name: 'Sense Magic', school: 'Divination' }
    case 'TodoWrite':
      return { name: 'Quest Log', school: 'Abjuration' }
  }
  if (tool.endsWith('update_plan')) {
    return { name: 'Quest Log', school: 'Abjuration' }
  }
  if (tool.includes('Browser') || tool.includes('chrome')) {
    return { name: 'Crystal Gaze', school: 'Divination' }
  }
  if (tool.includes('computer-use')) {
    return { name: "Mage's Reach", school: 'Transmutation' }
  }
  if (tool.startsWith('mcp__')) {
    return { name: 'Pact Ritual', school: 'Conjuration' }
  }

  return { name: 'Cantrip', school: 'Evocation' }
}

// How the casting went, in words.
export function castingState(props: { isRunning: boolean; isErrored: boolean; isInterrupted: boolean }): string {
  if (props.isInterrupted) {
    return ' · dispelled'
  }
  if (props.isErrored) {
    return ' · fizzled'
  }
  if (props.isRunning) {
    return ' · casting…'
  }

  return ''
}

export function registerSpells(on: On) {
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    if (!(await isEnabled($))) {
      return row
    }
    // A question the dice answered (auto dice mode) shows them under its row.
    const fate = e.props.tool === 'AskUserQuestion' ? await autoRollFor($, e.props.tool_use_id, e.props.input) : undefined

    if (e.surface === 'terminal') {
      if (fate === undefined) {
        return row
      }
      const { Box, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          {row}
          {fate.questions.map((question, i) => (
            <Text color={DICE_GOLD}>
              d20 {fate.questions.length > 1 ? `${short(question.header, 14)}: ` : ''}
              {fateLine(question, fate.rolls[i]!)}
            </Text>
          ))}
        </Box>
      )
    }

    const spell = spellFor(e.props.tool, e.props.input)
    const { Box, Text, Svg } = $.ui.resolve(e)
    const many = fate !== undefined && fate.questions.length > 1
    const dice = fate === undefined ? null : (
      <Box flexDirection="row" alignItems="center" gap="md">
        <Svg source={diceSvg(fate.rolls)} alt={`${many ? 'Dice' : 'A d20'} showing ${fate.rolls.join(', ')}`} />
        <Box flexDirection="column" flexShrink={1} gap="xs">
          <Text color={DICE_GOLD} weight="semibold">
            The dice have chosen
          </Text>
          {fate.questions.map((question, i) => {
            const roll = fate.rolls[i]!

            return (
              <Box flexDirection="column">
                <Text color={roll === 20 ? DICE_GOLD : roll === 1 ? DICE_BLOOD : undefined}>
                  {many ? `${short(question.header, 20)}: ` : ''}
                  {fateLine(question, roll)}
                </Text>
                <Text size="footnote" dimColor>
                  {bands(question.options.length)
                    .map(([low, high], j) => `${low}–${high} ${short(question.options[j]!, 32)}`)
                    .join(' · ')}
                </Text>
              </Box>
            )
          })}
        </Box>
      </Box>
    )

    const labelled = (
      <Box flexDirection="row" alignItems="center" gap="sm">
        <Text size="footnote" italic color={e.props.isErrored || e.props.isInterrupted ? '#a08f78' : SCHOOL_COLORS[spell.school]} wrap="clip">
          ✦ {spell.name}
          {castingState(e.props)}
        </Text>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {row}
        </Box>
      </Box>
    )

    return dice === null ? (
      labelled
    ) : (
      <Box flexDirection="column" gap="sm">
        {labelled}
        {dice}
      </Box>
    )
  })
}
