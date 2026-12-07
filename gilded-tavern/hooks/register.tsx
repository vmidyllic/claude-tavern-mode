import type { EngineInterface, Register, ThemeMessageRule, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import { registerAvatars, setUpAvatars } from './avatars'
import { DICE_MODE_KEY, DICE_SOUND_KEY, autoAnswer, registerD20, rollAloud } from './d20'
import { ENABLED_KEY, isEnabled } from './enabled'
import { makeColors } from './make-colors.js'
import { lookForMerges, rewardPullRequest } from './quests'
import { bumpTick, judgeAnswer, registerSheet, setUpSheet } from './sheet'
import { registerSpells } from './spells'
import { retitle } from './title'
import { saveVitals } from './vitals'

// Gilded Tavern: a candle-lit dark-fantasy look. Ink-and-leather surfaces,
// gold trim, serif type, embers rising from a hearth and a slow arcane sigil
// in the corner. All art here is original vector drawing.

const GOLD = '#c9a24a'
const GOLD_DIM = '#7d6230'
const INK = '#110d0a'
const PANEL = '#1b1510'
const LEATHER = '#2a1f15'
const PARCHMENT = '#f1e5c9'

const { theme, problems } = makeColors({
  label: 'Gilded Tavern',
  only: 'dark',
  roles: { accent: GOLD, danger: '#c0472f', success: '#79a352', warning: '#d98d2b', pro: '#9a7ad6' },
  dark: {
    gray: {
      anchors: {
        'surface-0': INK,
        'surface-1': '#18130e',
        'surface-2': '#1f1812',
        'surface-3': '#251d15',
        'text-primary': PARCHMENT,
        'text-secondary': '#d2c09c',
        'text-muted': '#ad9b7c',
      },
    },
  },
})

// The backdrop: a hearth glow at the foot, embers drifting up, and a gold
// sigil turning slowly in the top right corner, away from the words.
const EMBERS = [
  [140, 960, 3.2, 'a'], [260, 935, 2.4, 'b'], [390, 975, 2.8, 'c'], [520, 950, 2.0, 'd'],
  [610, 985, 3.0, 'e'], [760, 945, 2.2, 'f'], [880, 970, 2.6, 'a'], [1010, 955, 3.4, 'c'],
  [1130, 980, 2.1, 'b'], [1240, 940, 2.9, 'e'], [1360, 965, 2.3, 'd'], [1470, 950, 3.1, 'f'],
  [70, 990, 2.0, 'e'], [1550, 985, 2.5, 'a'],
] as const

const emberMarkup = EMBERS.map(
  ([x, y, r, k]) =>
    `<g class="drift drift-${k}"><circle class="ember ember-${k}" cx="${x}" cy="${y}" r="${r}" fill="url(#ember)" opacity="0.55"/></g>`,
).join('')

// Rune-like ticks around the sigil, made up shapes rather than any real script.
const RUNES = Array.from({ length: 12 }, (_, i) => {
  const angle = i * 30
  const glyph = ['M-5 -6L0 6L5 -6', 'M-5 0H5M0 -6V6', 'M-4 -6V6M-4 0L5 -6M-4 0L5 6', 'M-5 6L0 -6L5 6M-3 1H3'][i % 4]
  return `<g transform="rotate(${angle}) translate(0 -142)"><path d="${glyph}"/></g>`
}).join('')

const SCENE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
<style>
.drift { animation: drift 9s ease-in-out infinite alternate; }
.drift-b { animation-duration: 11s; animation-delay: -3s; }
.drift-c { animation-duration: 13s; animation-delay: -6s; }
.drift-d { animation-duration: 10s; animation-delay: -2s; }
.drift-e { animation-duration: 12s; animation-delay: -8s; }
.drift-f { animation-duration: 14s; animation-delay: -5s; }
.ember { animation: rise 18s linear infinite; }
.ember-b { animation-duration: 22s; animation-delay: -7s; }
.ember-c { animation-duration: 26s; animation-delay: -15s; }
.ember-d { animation-duration: 20s; animation-delay: -11s; }
.ember-e { animation-duration: 24s; animation-delay: -3s; }
.ember-f { animation-duration: 28s; animation-delay: -19s; }
.hearth { animation: glow 6s ease-in-out infinite alternate; }
.spin { transform-origin: 0px 0px; animation: spin 240s linear infinite; }
.spin-back { transform-origin: 0px 0px; animation: spin 360s linear infinite reverse; }
@keyframes rise {
  0% { transform: translateY(0px); opacity: 0; }
  10% { opacity: 0.8; }
  70% { opacity: 0.45; }
  100% { transform: translateY(-880px); opacity: 0; }
}
@keyframes drift {
  from { transform: translateX(-18px); }
  to { transform: translateX(18px); }
}
@keyframes glow {
  from { opacity: 0.78; }
  to { opacity: 1; }
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@media (max-aspect-ratio: 13/10) {
  .sigil-place { transform: translate(-230px, 40px); }
}
</style>
<defs>
<radialGradient id="hearth" cx="50%" cy="115%" r="75%">
<stop offset="0" stop-color="#8a3f12" stop-opacity="0.6"/>
<stop offset="0.4" stop-color="#4a210c" stop-opacity="0.35"/>
<stop offset="1" stop-color="#110d0a" stop-opacity="0"/>
</radialGradient>
<radialGradient id="vignette" cx="50%" cy="45%" r="80%">
<stop offset="0.5" stop-color="#000000" stop-opacity="0"/>
<stop offset="1" stop-color="#000000" stop-opacity="0.75"/>
</radialGradient>
<radialGradient id="sigil-glow" cx="50%" cy="50%" r="50%">
<stop offset="0" stop-color="#c9a24a" stop-opacity="0.10"/>
<stop offset="1" stop-color="#c9a24a" stop-opacity="0"/>
</radialGradient>
<radialGradient id="ember" cx="50%" cy="50%" r="50%">
<stop offset="0" stop-color="#ffd27a"/>
<stop offset="0.45" stop-color="#f08a2c"/>
<stop offset="1" stop-color="#f08a2c" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="1600" height="1000" fill="#110d0a"/>
<rect class="hearth" width="1600" height="1000" fill="url(#hearth)"/>
<g class="sigil-place">
<g transform="translate(1290 230)">
<circle r="230" fill="url(#sigil-glow)"/>
<g class="spin" fill="none" stroke="#c9a24a" stroke-opacity="0.22" stroke-width="1.4">
<circle r="170"/>
<circle r="160" stroke-dasharray="2 9"/>
<circle r="122"/>
<g stroke-linecap="round" stroke-linejoin="round">${RUNES}</g>
</g>
<g class="spin-back" fill="none" stroke="#c9a24a" stroke-opacity="0.18" stroke-width="1.2" stroke-linejoin="round">
<path d="M0 -112L97 56L-97 56Z"/>
<path d="M0 112L-97 -56L97 -56Z"/>
<circle r="56"/>
<circle r="8" fill="#c9a24a" fill-opacity="0.25"/>
</g>
</g>
</g>
${emberMarkup}
<rect width="1600" height="1000" fill="url(#vignette)"/>
</svg>`

// A gold-trimmed panel with clipped corners and filigree brackets, cut in
// nine so it frames a reply of any length.
const PANEL_FILL = {
  vector: {
    viewBox: 96,
    slice: 22,
    paths: [
      { d: 'M6 0H90L96 6V90L90 96H6L0 90V6Z', color: PANEL },
      { d: 'M8 3H88L93 8V88L88 93H8L3 88V8Z', strokeWidth: 1, color: GOLD_DIM },
      { d: 'M3 18V8L8 3H18', strokeWidth: 2, color: GOLD },
      { d: 'M78 3H88L93 8V18', strokeWidth: 2, color: GOLD },
      { d: 'M93 78V88L88 93H78', strokeWidth: 2, color: GOLD },
      { d: 'M18 93H8L3 88V78', strokeWidth: 2, color: GOLD },
      { d: 'M11 8L14 11L11 14L8 11Z', color: GOLD },
      { d: 'M85 8L88 11L85 14L82 11Z', color: GOLD },
      { d: 'M85 82L88 85L85 88L82 85Z', color: GOLD },
      { d: 'M11 82L14 85L11 88L8 85Z', color: GOLD },
    ],
  },
} as const

const reply: ThemeMessageRule = {
  color: PARCHMENT,
  backgroundColor: PANEL,
  fill: PANEL_FILL,
  paddingX: 22,
  paddingY: 18,
  shadow: { y: 4, blur: 14, color: '#000000aa' },
}

const STYLE: ThemeStyle = {
  Text: { fontFamily: ['serif'], fontSize: 16, lineHeight: 25 },
  Heading: { fontFamily: ['serif'], fontWeight: 'semibold', letterSpacing: 1, color: '#e3c37c' },
  UserMessage: {
    color: PARCHMENT,
    backgroundColor: LEATHER,
    borderColor: GOLD_DIM,
    borderWidth: 1,
    radius: 3,
    paddingX: 16,
    paddingY: 12,
    shadow: { y: 3, blur: 10, color: '#00000099' },
  },
  AssistantMessage: reply,
  ToolUse: {
    color: '#d2c09c',
    fontFamily: ['serif'],
    backgroundColor: '#17120d',
    borderColor: '#4a3a22',
    radius: 3,
    paddingX: 10,
  },
}

// A hearth: low fire roar, crackle, a soft drone and the odd distant chime.
const SOUND: ThemeSound = {
  ambience: {
    reverb: 0.3,
    layers: [
      { wave: 'brown', drone: true, gain: 0.14, filter: { type: 'lowpass', hz: 280, to: 420 } },
      { wave: 'crackle', scatter: 2.5, gain: 0.16, release: 0.05, filter: { type: 'highpass', hz: 1400 } },
      { wave: 'triangle', notes: ['D2', 'A2'], drone: true, gain: 0.05, filter: { type: 'lowpass', hz: 380 }, tremolo: { hz: 0.1, depth: 0.4 } },
      { wave: 'bell', notes: ['D4', 'F4', 'A4', 'C5', 'E5'], scatter: 0.05, gain: 0.07, attack: 0.01, release: 2.5 },
    ],
  },
  cues: {
    send: {
      layers: [
        { wave: 'pink', gain: 0.16, attack: 0.01, release: 0.18, filter: { type: 'bandpass', hz: 2400, to: 4800 } },
        { wave: 'bell', notes: ['A4'], gain: 0.12, release: 0.6 },
      ],
    },
    tool: { layers: [{ wave: 'crackle', gain: 0.1, release: 0.06, filter: { type: 'highpass', hz: 2000 } }] },
    done: {
      reverb: 0.4,
      layers: [
        { wave: 'bell', notes: ['D5', 'F5', 'A5'], step: 0.11, gain: 0.18, release: 1.2 },
        { wave: 'triangle', notes: ['D3'], gain: 0.08, attack: 0.02, release: 1 },
      ],
    },
    ask: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['A4', 'E5'], step: 0.16, gain: 0.18, release: 0.9 }] },
    error: {
      layers: [
        { wave: 'saw', notes: ['D2'], glide: -5, gain: 0.1, attack: 0.01, release: 0.7, filter: { type: 'lowpass', hz: 600, to: 200 } },
        { wave: 'brown', gain: 0.14, release: 0.5 },
      ],
    },
    compact: {
      reverb: 0.4,
      layers: [
        { wave: 'pink', gain: 0.12, attack: 0.25, release: 0.9, filter: { type: 'bandpass', hz: 400, to: 3000 } },
        { wave: 'bell', notes: ['D4', 'A4', 'D5'], step: 0.2, gain: 0.12, release: 1 },
      ],
    },
    click: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5'], gain: 0.14, release: 1 }] },
  },
}

const BASE: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: 'tavern', glass: { blur: 18, tint: INK, opacity: 0.72 } },
}

// Try the whole look, then shed sound, then style, keeping as much as the
// app accepts, and say what was dropped. Answers whether anything was set.
async function applyLook($: EngineInterface): Promise<boolean> {
  const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

  if (unpainted !== undefined) {
    $.ui.toast(unpainted)
  }

  const attempts: [string, ThemeSetArgs][] = [
    ['', { ...BASE, style: STYLE, sound: SOUND }],
    ['without sound', { ...BASE, style: STYLE }],
    ['without sound or message styling', BASE],
  ]
  let lastError: unknown
  for (const [label, look] of attempts) {
    try {
      const set = await $.theme.set(look)
      if (label !== '') {
        $.ui.toast(`Gilded Tavern loaded ${label}: ${String(lastError)}`)
      }
      if (!set.isDrawn) {
        $.ui.status(set.reason)
      }

      return true
    } catch (error) {
      lastError = error
      $.ui.log(`gilded-tavern: look refused ${label || 'in full'}: ${String(error)}`)
    }
  }
  $.ui.toast(`Gilded Tavern could not be applied: ${String(lastError)}`)

  return false
}

// Registers /tavern and applies the look when it is on. A refused command must
// never keep the look off.
async function setUp($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: 'tavern',
      description: 'Gilded Tavern look: /tavern on, /tavern off, or /tavern to switch; /tavern dice auto lets the dice answer, /tavern dice off silences them',
      argumentHint: '[on|off|dice auto|dice manual|dice on|dice off]',
      immediate: true,
    })
  } catch (error) {
    $.ui.toast(`Gilded Tavern: the /tavern command could not be added: ${String(error)}`)
  }

  if (await isEnabled($)) {
    await applyLook($)
  }

  try {
    await setUpAvatars($)
  } catch (error) {
    $.ui.log(`gilded-tavern: portraits could not be set up: ${String(error)}`)
  }

  try {
    await setUpSheet($)
  } catch (error) {
    $.ui.log(`gilded-tavern: the character sheet could not be set up: ${String(error)}`)
  }
}

export const register: Register = on => {
  registerD20(on)
  registerSheet(on)
  registerAvatars(on)
  registerSpells(on)

  // A reload (/reload-plugins, an update) may raise no session.start, and the
  // copy it replaces can take the look with it as it unloads. So this copy of
  // the module also sets up once on its first turn. A module variable starts
  // over at every reload, which is exactly when this is needed.
  let hasSetUpOnTurn = false

  // Pull requests merged since the last look complete their quests: looked up
  // in the background as a chat starts, and at most every ten minutes as turns
  // start, so no turn waits on GitHub.
  on('session.start', async ($, e, next) => {
    await setUp($)
    lookForMerges($, { minGapMs: 2 * 60 * 1000 })
    retitle($, 3000)

    return next(e)
  })

  // After each reply: the chat's name gets its hero's icon (the app may have
  // just named it).
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) {
      retitle($, 5000)
    }

    return next(e)
  })

  // The plan's limits moved: health and mana on the sheet follow.
  on('session.measure', async ($, e, next) => {
    try {
      if (e.changed.includes('rateLimits') && (await saveVitals($, e.rateLimits))) {
        await bumpTick($)
      }
    } catch (error) {
      $.ui.log(`gilded-tavern: health and mana were not updated: ${String(error)}`)
    }

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (!hasSetUpOnTurn) {
        hasSetUpOnTurn = true
        await setUp($)
      }
      lookForMerges($)
    }

    return next(e)
  })

  // A choice question: the dice rattle as it appears, and once it is answered
  // the answer is judged for the character sheet. In auto dice mode the dice
  // answer it themselves and the card never opens. Nothing here keeps the
  // question or Claude waiting, and a failure still lets the question run.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    await rollAloud($, e.tool_use_id, e.questions)
    const auto = await autoAnswer($, e.tool_use_id, e.questions)
    if (auto !== undefined) {
      await judgeAnswer($, auto.result)

      return { result: auto.result as never, context: auto.context }
    }
    const ran = await next(e)
    if ('result' in ran && ran.result !== undefined) {
      await judgeAnswer($, ran.result)
    }

    return ran
  }).catch(($, e, next) => next(e))

  // A shell command that opened a pull request: a quest begun, worth XP for
  // the chat's hero; one that merged a pull request: a look for completed
  // quests. Every other command passes straight through.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    if ('result' in ran && ran.result !== undefined && ran.isError !== true) {
      await rewardPullRequest($, e.command, ran.result)
    }

    return ran
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'tavern' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase().replace(/\s+/g, ' ')
    if (arg === 'dice auto' || arg === 'dice manual') {
      const isAuto = arg === 'dice auto'
      await $.store.set(DICE_MODE_KEY, isAuto ? 'auto' : 'manual')

      return {
        text: isAuto
          ? "Auto dice: from now on the d20 answers Claude's choice questions for you, in every chat, and you see what it rolled. /tavern dice manual gives the choice back to you."
          : 'Manual dice: the d20 only suggests, and you pick the answer yourself.',
      }
    }
    if (arg === 'dice on' || arg === 'dice off') {
      const isOn = arg === 'dice on'
      await $.store.set(DICE_SOUND_KEY, isOn)

      return {
        text: isOn
          ? 'The dice rattle again when Claude asks you to choose.'
          : 'The dice roll silently now. /tavern dice on brings the sound back.',
      }
    }
    if (arg !== '' && arg !== 'on' && arg !== 'off') {
      return { text: 'Usage: /tavern on, /tavern off, /tavern to switch; /tavern dice auto|manual for who answers (the dice, or you); /tavern dice on|off for the dice sound.' }
    }
    const turnOn = arg === '' ? !(await isEnabled($)) : arg === 'on'

    await $.store.set(ENABLED_KEY, turnOn)
    retitle($)
    if (!turnOn) {
      await $.theme.clear()

      return { text: 'Gilded Tavern is off, in this chat and new ones. /tavern on brings it back.' }
    }
    const isApplied = await applyLook($)

    return {
      text: isApplied
        ? 'Gilded Tavern is on, in this chat and new ones.'
        : 'Gilded Tavern is switched on, but the app refused the look; see the notice.',
    }
  }).catch(() => ({ text: 'Gilded Tavern: /tavern failed. Try again, or ask Claude to check the mod.' }))

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'tavern') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={SCENE} alt="Embers rising from a hearth below a slowly turning gold sigil" />
  })
}
