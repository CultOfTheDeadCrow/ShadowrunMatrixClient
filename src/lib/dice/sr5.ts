import { SheetAttributes } from '@/lib/sheets/api'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DerivedStats {
  physicalLimit: number
  mentalLimit: number
  socialLimit: number
  composure: number
  judgeIntentions: number
  memory: number
  liftCarry: number
  initiative: string
  physicalMonitor: number
  stunMonitor: number
}

export type LimitType = 'physical' | 'mental' | 'social' | null

// ─── Derived Stats ────────────────────────────────────────────────────────────

export function deriveStats(attrs: SheetAttributes): DerivedStats {
  const { BOD, AGI: _AGI, REA, STR, WIL, LOG, INT, CHA, EDG: _EDG, ESS } = attrs
  return {
    physicalLimit:   Math.floor((STR * 2 + BOD + REA) / 3),
    mentalLimit:     Math.floor((LOG * 2 + INT + WIL) / 3),
    socialLimit:     Math.floor((CHA * 2 + WIL + Math.floor(ESS)) / 3),
    composure:       WIL + CHA,
    judgeIntentions: INT + CHA,
    memory:          LOG + WIL,
    liftCarry:       BOD + STR,
    initiative:      `${REA + INT} + 1d6`,
    physicalMonitor: Math.ceil(BOD / 2) + 8,
    stunMonitor:     Math.ceil(WIL / 2) + 8,
  }
}

// ─── Limit Resolution ─────────────────────────────────────────────────────────

export function limitTypeForAttr(linkedAttr: string): LimitType {
  if (['BOD', 'AGI', 'REA', 'STR'].includes(linkedAttr)) return 'physical'
  if (['LOG', 'INT', 'WIL'].includes(linkedAttr))        return 'mental'
  if (linkedAttr === 'CHA')                              return 'social'
  return null  // EDG, ESS, MAG, RES — no limit cap
}

// ─── Dice Math ────────────────────────────────────────────────────────────────

// Evaluation order: countHits → isGlitch → isCritGlitch → applyLimit

/** Roll n six-sided dice, returns array of 1–6 values */
export function rollPool(n: number): number[] {
  return Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1)
}

/** Count dice showing 5 or 6 */
export function countHits(dice: number[]): number {
  return dice.filter((d) => d >= 5).length
}

/**
 * SR5 glitch check: strictly more than half the pool shows 1s.
 * 7-die pool → glitch at 4+ ones (floor(7/2)=3, so ones>3).
 * 4-die pool → glitch at 3+ ones (floor(4/2)=2, so ones>2).
 */
export function isGlitch(dice: number[], pool: number): boolean {
  const ones = dice.filter((d) => d === 1).length
  return ones > Math.floor(pool / 2)
}

/** Critical glitch: glitch AND zero hits (uses raw hits before limit cap) */
export function isCritGlitch(hits: number, glitch: boolean): boolean {
  return glitch && hits === 0
}

/** Apply limit cap to hits. null limit = no cap (EDG, ESS, MAG, RES) */
export function applyLimit(hits: number, limit: number | null): number {
  if (limit === null) return hits
  return Math.min(hits, limit)
}
