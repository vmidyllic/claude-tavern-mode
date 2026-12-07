import type { EngineInterface, SessionRateLimit } from 'claude-code'

// Health and mana: the plan's weekly limit and its 5-hour limit, as what is
// left of each. Every hero shares them. The engine reports the limits with
// each reply; the last reading is kept so a new chat shows them at once.

const VITALS_KEY = 'vitals'

export type LimitWindow = { percentUsed: number; resetsAt?: string }
export type Vitals = { fiveHour?: LimitWindow; sevenDay?: LimitWindow }

function windowIn(raw: unknown): LimitWindow | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined
  }
  const w = raw as { percentUsed?: unknown; resetsAt?: unknown }
  if (typeof w.percentUsed !== 'number' || !Number.isFinite(w.percentUsed)) {
    return undefined
  }

  return { percentUsed: w.percentUsed, ...(typeof w.resetsAt === 'string' ? { resetsAt: w.resetsAt } : {}) }
}

export function vitalsFrom(limits: readonly SessionRateLimit[]): Vitals {
  const fiveHour = windowIn(limits.find(l => l.kind === 'five_hour'))
  const sevenDay = windowIn(limits.find(l => l.kind === 'seven_day'))

  return { ...(fiveHour !== undefined ? { fiveHour } : {}), ...(sevenDay !== undefined ? { sevenDay } : {}) }
}

function vitalsIn(raw: unknown): Vitals {
  if (typeof raw !== 'object' || raw === null) {
    return {}
  }
  const v = raw as { fiveHour?: unknown; sevenDay?: unknown }
  const fiveHour = windowIn(v.fiveHour)
  const sevenDay = windowIn(v.sevenDay)

  return { ...(fiveHour !== undefined ? { fiveHour } : {}), ...(sevenDay !== undefined ? { sevenDay } : {}) }
}

// Keeps a new reading; false when it held neither limit.
export async function saveVitals($: EngineInterface, limits: readonly SessionRateLimit[]): Promise<boolean> {
  const vitals = vitalsFrom(limits)
  if (vitals.fiveHour === undefined && vitals.sevenDay === undefined) {
    return false
  }
  await $.store.set(VITALS_KEY, vitals)

  return true
}

// The latest reading: the one kept, else this chat's own.
export async function readVitals($: EngineInterface): Promise<Vitals> {
  const kept = vitalsIn(await $.store.get(VITALS_KEY))
  if (kept.fiveHour !== undefined || kept.sevenDay !== undefined) {
    return kept
  }

  try {
    return vitalsFrom((await $.session.usage()).rateLimits)
  } catch {
    return {}
  }
}

export type Meter = { left: number; until?: string }

// How much of a limit is left, out of 100, and how long until it is whole
// again. A window whose reset has passed is whole.
export function meterOf(w: LimitWindow | undefined, now: number): Meter | undefined {
  if (w === undefined) {
    return undefined
  }
  const resetsAt = w.resetsAt !== undefined ? Date.parse(w.resetsAt) : Number.NaN
  if (Number.isFinite(resetsAt) && resetsAt <= now) {
    return { left: 100 }
  }
  const left = Math.max(0, Math.min(100, Math.round(100 - w.percentUsed)))

  return Number.isFinite(resetsAt) ? { left, until: durationOf(resetsAt - now) } : { left }
}

// 3d 4h, 2h 14m, 12m.
export function durationOf(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  if (days > 0) {
    return `${days}d ${hours}h`
  }

  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
}
