// Original portraits for the tavern: a gold-ringed medallion around a simple
// bust. Every drawing here is made for this mod; none copies a game's art.

export type Portrait = { label: string; figure: string }

const GOLD = '#c9a24a'
const GOLD_LIGHT = '#e3c37c'
const SKIN = '#d9c29c'
const INK = '#2a1f15'

const shoulders = (color: string) => `<path d="M6 48Q7 35 24 33Q41 35 42 48Z" fill="${color}"/>`
const eyes = (color = INK, y = 24.5) => `<circle cx="21.8" cy="${y}" r="0.75" fill="${color}"/><circle cx="26.2" cy="${y}" r="0.75" fill="${color}"/>`
const head = (color = SKIN, cy = 25, r = 6.2) => `<circle cx="24" cy="${cy}" r="${r}" fill="${color}"/>`

export const PORTRAITS: Record<string, Portrait> = {
  wizard: {
    label: 'Wizard',
    figure:
      shoulders('#2f3d6b') +
      `<path d="M20 34L24 40L28 34" fill="none" stroke="${GOLD}" stroke-width="1"/>` +
      head() +
      eyes() +
      `<path d="M18.5 26Q19 37 24 40Q29 37 29.5 26Q24 30 18.5 26Z" fill="#e8e1d2"/>` +
      `<path d="M12 21.5Q24 16.5 36 21.5Q24 24 12 21.5Z" fill="#3c4f8a"/>` +
      `<path d="M17.5 20.5Q21 12 23.5 5Q25 3.5 27 5.5L25.8 8Q28 14 30.5 20.5Z" fill="#3c4f8a"/>` +
      `<path d="M17.6 19.4Q24 17.4 30.4 19.4L30.7 20.7Q24 18.8 17.3 20.7Z" fill="${GOLD}"/>` +
      `<path d="M25 10.2L25.7 11.9L27.4 12.6L25.7 13.3L25 15L24.3 13.3L22.6 12.6L24.3 11.9Z" fill="${GOLD_LIGHT}"/>`,
  },
  rogue: {
    label: 'Rogue',
    figure:
      shoulders('#232b24') +
      `<path d="M11 48Q10 30 15 20Q19 11 24 10Q29 11 33 20Q38 30 37 48Z" fill="#2f3b31"/>` +
      `<path d="M17.5 33Q16.5 22 24 17.5Q31.5 22 30.5 33Q24 36 17.5 33Z" fill="#120e0b" stroke="#4a5a4b" stroke-width="0.8"/>` +
      `<path d="M19.8 25.4L23 24.7M25 24.7L28.2 25.4" stroke="${GOLD_LIGHT}" stroke-width="1.3" stroke-linecap="round"/>` +
      `<path d="M22 38L24 41L26 38Z" fill="${GOLD}"/>`,
  },
  fighter: {
    label: 'Fighter',
    figure:
      shoulders('#5f656d') +
      `<path d="M10 41Q24 35 38 41" fill="none" stroke="${GOLD}" stroke-width="0.9"/>` +
      `<path d="M14.5 28Q14 13 24 12Q34 13 33.5 28L31 31.5L17 31.5Z" fill="#9aa0a8"/>` +
      `<path d="M17 22.5H31V24.6H17Z" fill="#141110"/>` +
      `<path d="M23.2 22.5H24.8V30.5H23.2Z" fill="#7d838b"/>` +
      `<path d="M24 12.4V22" stroke="${GOLD}" stroke-width="1.3"/>` +
      `<path d="M24 12.5Q27 5 35 6.5Q30 7.5 28 11.5Q26.5 13 24 12.5Z" fill="#9b2f22"/>`,
  },
  cleric: {
    label: 'Cleric',
    figure:
      `<circle cx="24" cy="22" r="8.5" fill="${GOLD}" fill-opacity="0.22"/>` +
      `<circle cx="24" cy="22" r="11" fill="none" stroke="${GOLD_LIGHT}" stroke-width="1.4" stroke-dasharray="1.6 2.2" stroke-opacity="0.85"/>` +
      shoulders('#d6cdb8') +
      `<path d="M19 34L21 48M29 34L27 48" stroke="${GOLD}" stroke-width="2"/>` +
      head() +
      eyes() +
      `<path d="M17.8 23Q18 16.5 24 16.5Q30 16.5 30.2 23Q27 19.5 24 19.8Q21 19.5 17.8 23Z" fill="#6b4a2e"/>` +
      `<circle cx="24" cy="40.5" r="2" fill="${GOLD}"/>`,
  },
  ranger: {
    label: 'Ranger',
    figure:
      `<path d="M36 11Q44.5 26 36 42" fill="none" stroke="#8a6a3e" stroke-width="1.7"/>` +
      `<path d="M36 11V42" stroke="#d8cba8" stroke-width="0.5"/>` +
      shoulders('#34452c') +
      `<path d="M11 48Q10 30 15 20Q19 11 24 10Q29 11 33 20Q38 30 37 48Z" fill="#4a6339"/>` +
      `<path d="M18 32Q17 22 24 18Q31 22 30 32Q24 35.5 18 32Z" fill="${SKIN}"/>` +
      eyes(INK, 25.5) +
      `<path d="M20.6 23.6L23 23.2M25 23.2L27.4 23.6" stroke="#5a3a28" stroke-width="0.7"/>` +
      `<path d="M22 38.5Q24 36.5 26 38.5Q24 40.5 22 38.5Z" fill="#79a352"/>`,
  },
  bard: {
    label: 'Bard',
    figure:
      shoulders('#7a2d3a') +
      head() +
      eyes() +
      `<path d="M21.5 27.5Q24 29.5 26.5 27.5" fill="none" stroke="#5a3a28" stroke-width="0.8"/>` +
      `<path d="M17 33Q24 36.5 31 33Q31.5 36 24 38.5Q16.5 36 17 33Z" fill="#e8e1d2"/>` +
      `<path d="M15.5 21Q16 14.5 25 14.5Q33.5 15 33 20Q25 18 15.5 21Z" fill="#8c2f3a"/>` +
      `<path d="M30 16Q37 7 41 4Q38.5 10.5 31.5 17.5Z" fill="${GOLD_LIGHT}"/>` +
      `<path d="M31 16.8L40.5 4.6" stroke="#a88a4a" stroke-width="0.5"/>`,
  },
  warlock: {
    label: 'Warlock',
    figure:
      shoulders('#3b2650') +
      `<path d="M17 35Q24 38 31 35" fill="none" stroke="#9a7ad6" stroke-width="1"/>` +
      head('#cdbfa6') +
      `<path d="M17.5 24Q17 15.5 24 15.5Q31 15.5 30.5 24Q28 19.5 24 19.5Q20 19.5 17.5 24Z" fill="#1d1622"/>` +
      `<path d="M18.5 18Q12 15 11.5 8Q15 12.5 20 15.5Z" fill="#bfae8a"/>` +
      `<path d="M29.5 18Q36 15 36.5 8Q33 12.5 28 15.5Z" fill="#bfae8a"/>` +
      `<circle cx="21.8" cy="24.5" r="2" fill="#9a7ad6" fill-opacity="0.35"/><circle cx="26.2" cy="24.5" r="2" fill="#9a7ad6" fill-opacity="0.35"/>` +
      eyes('#cdb8ff') +
      `<circle cx="24" cy="41" r="2.1" fill="none" stroke="#9a7ad6" stroke-width="0.9"/>`,
  },
  druid: {
    label: 'Druid',
    figure:
      shoulders('#4b3a26') +
      `<path d="M9 42Q12 37 16 38Q13 42 9 42Z" fill="#79a352"/><path d="M39 42Q36 37 32 38Q35 42 39 42Z" fill="#79a352"/>` +
      `<path d="M17.6 30Q16.5 20 24 18.5Q31.5 20 30.4 30L29 33L19 33Z" fill="#5a3f26"/>` +
      head() +
      eyes() +
      `<path d="M19.5 18.5L16.5 10.5M17.6 14L13.8 12.4M16.5 10.5L15 6.8M28.5 18.5L31.5 10.5M30.4 14L34.2 12.4M31.5 10.5L33 6.8" fill="none" stroke="#a9855a" stroke-width="1.4" stroke-linecap="round"/>` +
      `<path d="M18 19Q24 16.4 30 19" fill="none" stroke="#79a352" stroke-width="1.7"/>`,
  },
  // Claude's portraits.
  owl: {
    label: 'Owl familiar',
    figure:
      shoulders('#5e4630') +
      `<path d="M15 18L17.5 10L20.5 16Z" fill="#6d5338"/><path d="M33 18L30.5 10L27.5 16Z" fill="#6d5338"/>` +
      `<path d="M13 30Q12 15 24 14Q36 15 35 30Q24 38 13 30Z" fill="#6d5338"/>` +
      `<circle cx="24" cy="25" r="9" fill="#8a6a45"/>` +
      `<circle cx="20.2" cy="24" r="3.6" fill="${GOLD_LIGHT}"/><circle cx="27.8" cy="24" r="3.6" fill="${GOLD_LIGHT}"/>` +
      `<circle cx="20.2" cy="24" r="1.6" fill="#1a120c"/><circle cx="27.8" cy="24" r="1.6" fill="#1a120c"/>` +
      `<path d="M22.8 27L24 30.5L25.2 27Z" fill="#d29a3a"/>` +
      `<path d="M19 38L20.5 40L22 38M26 38L27.5 40L29 38" fill="none" stroke="#a88a5e" stroke-width="0.8"/>`,
  },
  raven: {
    label: 'Raven messenger',
    figure:
      shoulders('#1f1d23') +
      `<path d="M14 31Q13.5 16.5 25 15Q31 15.5 33 20L41.5 23L33 25.2Q32 31.5 26 33Z" fill="#2b2830"/>` +
      `<path d="M33 20L41.5 23L33 25.2Z" fill="#45404c"/>` +
      `<circle cx="28" cy="20.6" r="1.3" fill="${GOLD_LIGHT}"/>` +
      `<path d="M17 29Q21 26 25 28" fill="none" stroke="#45404c" stroke-width="0.9"/>`,
  },
  oracle: {
    label: 'Crystal oracle',
    figure:
      `<path d="M15 45L18.5 37.5H29.5L33 45Z" fill="#7d6230"/>` +
      `<path d="M17.5 37.5H30.5" stroke="${GOLD}" stroke-width="1.2"/>` +
      `<circle cx="24" cy="25" r="11" fill="#3a2a5a"/>` +
      `<circle cx="24" cy="25" r="11" fill="none" stroke="#9a7ad6" stroke-width="1"/>` +
      `<path d="M17.5 27Q21 20 26 24Q30 27 30.5 21.5" fill="none" stroke="#cdb8ff" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.8"/>` +
      `<circle cx="20.5" cy="20.5" r="2.2" fill="#ffffff" fill-opacity="0.35"/>`,
  },
}

// The portraits a person can wear, and Claude's.
export const MINE = ['wizard', 'rogue', 'fighter', 'cleric', 'ranger', 'bard', 'warlock', 'druid'] as const
export const CLAUDES = ['owl', 'raven', 'oracle'] as const

export function portraitSvg(id: string, size = 40): string {
  const portrait = PORTRAITS[id] ?? PORTRAITS.wizard!

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
<defs>
<radialGradient id="bg" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="#3a2c1d"/><stop offset="1" stop-color="#140f0b"/></radialGradient>
<clipPath id="inside"><circle cx="24" cy="24" r="20.6"/></clipPath>
</defs>
<circle cx="24" cy="24" r="22.6" fill="url(#bg)"/>
<g clip-path="url(#inside)">${portrait.figure}</g>
<circle cx="24" cy="24" r="22.6" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
<circle cx="24" cy="24" r="20.6" fill="none" stroke="#7d6230" stroke-width="0.6"/>
</svg>`
}
