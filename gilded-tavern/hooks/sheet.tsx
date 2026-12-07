import type { EngineInterface, On } from 'claude-code'

import {
  ABILITIES,
  ABILITY_NAMES,
  CLASSES,
  CLASS_NAMES,
  JUDGE_SCHEMA,
  POINTS_PER_SCORE,
  chooseClass,
  choicesFrom,
  currentClass,
  isClassId,
  judgePrompt,
  judgeSystem,
  levelOf,
  modifier,
  parseJudgements,
  pinClass,
  primaryOf,
  readCharacter,
  record,
  score,
  updateCharacter,
  xpForLevel,
} from './character'
import type { Choice, ClassId, Judgement } from './character'
import { isEnabled } from './enabled'
import { lookForMerges } from './quests'
import { retitle } from './title'
import { meterOf, readVitals } from './vitals'

// The character sheet: a side panel showing this chat's hero, its level, XP,
// abilities and recent deeds. Each answered choice question is judged in the
// background by a small model, which picks the ability the choice shows, and
// counts for the class the chat plays.

export const SHEET_PANE = 'character'

const SHEET_TICK = { plugin: 'gilded-tavern', key: 'sheetTick' } as const
const SHEET_JUDGING = { plugin: 'gilded-tavern', key: 'sheetJudging' } as const

const GOLD = '#c9a24a'
const BLOOD = '#c0472f'
const ARCANE = '#4f86d9'

// Redraws the sheet after the character changed.
export async function bumpTick($: EngineInterface): Promise<void> {
  const { value = 0 } = await $.state.get(SHEET_TICK)
  await $.state.set(SHEET_TICK, value + 1)
}

async function addJudging($: EngineInterface, delta: number): Promise<void> {
  const { value = 0 } = await $.state.get(SHEET_JUDGING)
  await $.state.set(SHEET_JUDGING, Math.max(0, value + delta))
}

// Asks the model which ability each choice shows; the rule of thumb answers
// where it can't.
async function judge($: EngineInterface, classId: ClassId, choices: readonly Choice[]): Promise<readonly Judgement[]> {
  let answer
  try {
    answer = await $.model.complete({
      model: 'haiku',
      system: judgeSystem(CLASS_NAMES[classId]),
      prompt: judgePrompt(choices),
      schema: JUDGE_SCHEMA,
      maxTokens: 400,
      timeoutMs: 20000,
    })
  } catch (error) {
    $.ui.log(`gilded-tavern: the Dungeon Master could not be asked: ${String(error)}`)

    return []
  }
  if (!answer.isAnswered) {
    $.ui.log(`gilded-tavern: the Dungeon Master could not judge (${answer.reason})`)

    return []
  }

  return parseJudgements(answer.text, choices.length) ?? []
}

async function judgeAndRecord($: EngineInterface, classId: ClassId, choices: readonly Choice[]): Promise<void> {
  await addJudging($, 1)
  try {
    const judgements = await judge($, classId, choices)
    const now = await $.clock.now()
    await updateCharacter($, classId, c => record(c, choices, judgements, now))
    await bumpTick($)
  } catch (error) {
    $.ui.log(`gilded-tavern: the sheet was not updated: ${String(error)}`)
  } finally {
    await addJudging($, -1)
  }
}

export async function openSheet($: EngineInterface): Promise<void> {
  const opened = await $.ui.open({ id: SHEET_PANE, title: 'Character' })
  if (!opened.isPlaced) {
    $.ui.log(`gilded-tavern: character sheet not shown yet: ${opened.reason}`)
  }
}

// Adds /sheet and holds this chat to its class. The sheet stays closed until
// the person types /sheet.
export async function setUpSheet($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: 'sheet',
      description: 'Character sheet: /sheet opens it, /sheet class <class> picks this chat\'s hero, /sheet name <name> renames it',
      argumentHint: '[class <class> | name <name>]',
      immediate: true,
    })
  } catch (error) {
    $.ui.toast(`Gilded Tavern: the /sheet command could not be added: ${String(error)}`)
  }
  await pinClass($)
}

// Every class's level, for the party list.
async function partyOf($: EngineInterface): Promise<{ classId: ClassId; level: number; xp: number }[]> {
  const out: { classId: ClassId; level: number; xp: number }[] = []
  for (const classId of CLASSES) {
    const c = await readCharacter($, classId)
    out.push({ classId, level: levelOf(c.xp), xp: c.xp })
  }

  return out
}

const CLASS_LIST = CLASSES.join('|')

// Judges an answered choice question in the background, so Claude isn't kept
// waiting. `result` is what the question tool answered.
export async function judgeAnswer($: EngineInterface, result: unknown): Promise<void> {
  const choices = choicesFrom(result)
  if (choices.length > 0 && (await isEnabled($))) {
    const classId = await currentClass($)
    $.clock.after(1, () => {
      void judgeAndRecord($, classId, choices)
    })
  }
}

const signed = (n: number) => (n >= 0 ? `+${n}` : String(n))

export function registerSheet(on: On) {
  on('command.run', { command: 'sheet' }, async ($, e) => {
    const args = e.args.trim()
    const renamed = /^name\s+(.+)$/i.exec(args)
    if (renamed !== null) {
      const name = renamed[1]!.trim().slice(0, 40)
      const classId = await currentClass($)
      await updateCharacter($, classId, c => ({ ...c, name }))
      await bumpTick($)
      await openSheet($)

      return { text: `Your ${CLASS_NAMES[classId]} is now ${name}.` }
    }
    const picked = /^class(?:\s+(\S+))?$/i.exec(args)
    if (picked !== null) {
      const wanted = picked[1]?.toLowerCase()
      if (wanted === undefined) {
        const here = await currentClass($)
        const party = (await partyOf($))
          .map(p => `${CLASS_NAMES[p.classId]} ${p.xp > 0 ? `level ${p.level}` : '(new)'}${p.classId === here ? ' ← this chat' : ''}`)
          .join(' · ')

        return { text: `Your heroes: ${party}. Pick one with /sheet class <${CLASS_LIST}>.` }
      }
      if (!isClassId(wanted)) {
        return { text: `I don't know that class. Pick one of: ${CLASSES.join(', ')}.` }
      }
      await chooseClass($, wanted)
      await bumpTick($)
      await openSheet($)
      retitle($)
      const c = await readCharacter($, wanted)

      return {
        text: `This chat now plays ${c.name}, a level ${levelOf(c.xp)} ${c.className}. New chats start as the ${c.className} too; each class keeps its own level and scores.`,
      }
    }
    if (args !== '') {
      return { text: `Usage: /sheet opens your character sheet; /sheet class <${CLASS_LIST}> picks this chat's hero; /sheet name <name> renames it.` }
    }
    await openSheet($)
    lookForMerges($, { minGapMs: 60 * 1000 })

    return { text: 'Character sheet opened.' }
  }).catch(() => ({ text: 'Gilded Tavern: /sheet failed. Try again, or ask Claude to check the mod.' }))

  on('ui.render', { component: 'Pane', requestId: SHEET_PANE }, async ($, e) => {
    const { Box, Text, Progress } = $.ui.resolve(e)
    // Read so the sheet redraws when the character or the judging changes.
    await $.state.get(SHEET_TICK)
    const { value: judging = 0 } = await $.state.get(SHEET_JUDGING)

    if (!(await isEnabled($))) {
      return <Text dimColor>Gilded Tavern is off. Type /tavern on to bring it back.</Text>
    }

    const classId = await currentClass($)
    const c = await readCharacter($, classId)
    const primary = primaryOf(classId)
    const others = (await partyOf($)).filter(p => p.classId !== classId && p.xp > 0)
    const level = levelOf(c.xp)
    const floor = xpForLevel(level)
    const ceiling = xpForLevel(level + 1)
    // Health is the weekly limit, mana the 5-hour one, for every hero alike.
    const vitals = await readVitals($)
    const now = vitals.fiveHour !== undefined || vitals.sevenDay !== undefined ? await $.clock.now() : 0
    const health = meterOf(vitals.sevenDay, now)
    const mana = meterOf(vitals.fiveHour, now)

    return (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="column">
          <Text size="title" color={GOLD} weight="semibold">
            {c.name}
          </Text>
          <Text dimColor>
            Level {level} {c.className}
          </Text>
        </Box>
        <Progress
          label="Experience"
          value={level >= 20 ? 1 : c.xp - floor}
          max={level >= 20 ? 1 : ceiling - floor}
          valueText={level >= 20 ? `${c.xp} XP` : `${c.xp} / ${ceiling} XP`}
          color={GOLD}
        />
        {health !== undefined && (
          <Progress
            label="Health"
            value={health.left}
            max={100}
            valueText={`${health.left} / 100${health.until !== undefined && health.left < 100 ? ` · heals in ${health.until}` : ''}`}
            color={BLOOD}
          />
        )}
        {mana !== undefined && (
          <Progress
            label="Mana"
            value={mana.left}
            max={100}
            valueText={`${mana.left} / 100${mana.until !== undefined && mana.left < 100 ? ` · refills in ${mana.until}` : ''}`}
            color={ARCANE}
          />
        )}
        {health === undefined && mana === undefined && (
          <Text size="footnote" dimColor>
            Health and mana (your weekly and 5-hour limits) show once Claude has replied.
          </Text>
        )}
        <Box flexDirection="column">
          {ABILITIES.map(a => {
            const s = score(c, a)
            const toward = s >= 20 ? 0 : c.points[a] % POINTS_PER_SCORE

            return (
              <Box flexDirection="row" justifyContent="space-between">
                <Text weight={a === primary ? 'semibold' : undefined}>{ABILITY_NAMES[a]}</Text>
                <Text tabular weight={a === primary ? 'semibold' : undefined}>
                  {s} ({signed(modifier(s))}) <Text color={GOLD}>{'●'.repeat(toward)}</Text>
                  <Text dimColor>{'○'.repeat(POINTS_PER_SCORE - toward)}</Text>
                </Text>
              </Box>
            )
          })}
        </Box>
        {judging > 0 && (
          <Text italic dimColor>
            The Dungeon Master is weighing your choice…
          </Text>
        )}
        <Text color={GOLD} weight="semibold">
          Recent deeds
        </Text>
        {c.deeds.length === 0 ? (
          <Text dimColor>No deeds yet. Answer one of Claude's questions, or have Claude open a pull request, to earn your first.</Text>
        ) : (
          c.deeds.slice(0, 8).map(d => (
            <Box flexDirection="column">
              <Text>
                <Text color={GOLD}>{d.isMerged === true ? '★ ' : d.isQuest === true ? '⚑ ' : d.ability !== undefined ? `+${d.ability} ` : '· '}</Text>
                {d.header}: {d.answer}
              </Text>
              {d.reason !== '' && (
                <Text size="footnote" italic dimColor>
                  {d.reason}
                </Text>
              )}
            </Box>
          ))
        )}
        <Text size="footnote" dimColor>
          {others.length > 0 ? `Your other heroes: ${others.map(p => `${CLASS_NAMES[p.classId]} ${p.level}`).join(' · ')}. ` : ''}
          {'Switch with /sheet class <class>.'}
        </Text>
      </Box>
    )
  })
}
