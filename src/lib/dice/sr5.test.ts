import { countHits, isGlitch, isCritGlitch, applyLimit, deriveStats, limitTypeForAttr } from './sr5'
import type { SheetAttributes } from '@/lib/sheets/api'

describe('countHits', () => {
  it('counts dice showing 5 or 6 as hits', () => {
    expect(countHits([5, 6, 1, 3])).toBe(2)
  })

  it('returns 0 when no dice show 5 or 6', () => {
    expect(countHits([1, 2, 3, 4])).toBe(0)
  })

  it('counts all dice as hits when all show 5 or 6', () => {
    expect(countHits([5, 5, 6, 6])).toBe(4)
  })

  it('returns 0 for empty pool', () => {
    expect(countHits([])).toBe(0)
  })
})

describe('isGlitch', () => {
  it('returns true when more than half the pool shows 1s (7-die pool, 4 ones)', () => {
    // floor(7/2) = 3; ones > 3 → glitch
    expect(isGlitch([1, 1, 1, 1, 5, 5, 5], 7)).toBe(true)
  })

  it('returns false when exactly half or fewer ones (7-die pool, 2 ones)', () => {
    // floor(7/2) = 3; ones = 2 → no glitch
    expect(isGlitch([1, 1, 5, 5, 5, 5, 5], 7)).toBe(false)
  })

  it('returns false when ones equals floor(pool/2) exactly', () => {
    // floor(7/2) = 3; ones = 3 → not strictly greater → no glitch
    expect(isGlitch([1, 1, 1, 5, 5, 5, 5], 7)).toBe(false)
  })

  it('handles even pool sizes (4-die pool, 3 ones = glitch)', () => {
    // floor(4/2) = 2; ones = 3 > 2 → glitch
    expect(isGlitch([1, 1, 1, 5], 4)).toBe(true)
  })
})

describe('isCritGlitch', () => {
  it('returns true when glitch is true and hits === 0', () => {
    expect(isCritGlitch(0, true)).toBe(true)
  })

  it('returns false when glitch is true but hits > 0', () => {
    expect(isCritGlitch(1, true)).toBe(false)
  })

  it('returns false when no glitch even with 0 hits', () => {
    expect(isCritGlitch(0, false)).toBe(false)
  })
})

describe('applyLimit', () => {
  it('caps hits at the limit when hits exceed limit', () => {
    expect(applyLimit(5, 3)).toBe(3)
  })

  it('returns hits unchanged when hits are below limit', () => {
    expect(applyLimit(2, 5)).toBe(2)
  })

  it('returns hits unchanged when limit is null (no cap)', () => {
    expect(applyLimit(5, null)).toBe(5)
  })

  it('returns hits unchanged when hits equal the limit', () => {
    expect(applyLimit(3, 3)).toBe(3)
  })
})

describe('deriveStats', () => {
  const attrs: SheetAttributes = {
    BOD: 4,
    AGI: 4,
    REA: 3,
    STR: 3,
    WIL: 3,
    LOG: 4,
    INT: 3,
    CHA: 3,
    EDG: 2,
    ESS: 6,
  }

  it('calculates physicalLimit correctly', () => {
    // floor((STR*2 + BOD + REA) / 3) = floor((6 + 4 + 3) / 3) = floor(13/3) = 4
    expect(deriveStats(attrs).physicalLimit).toBe(4)
  })

  it('calculates stunMonitor correctly', () => {
    // ceil(WIL / 2) + 8 = ceil(3/2) + 8 = 2 + 8 = 10
    expect(deriveStats(attrs).stunMonitor).toBe(10)
  })

  it('calculates physicalMonitor correctly', () => {
    // ceil(BOD / 2) + 8 = ceil(4/2) + 8 = 2 + 8 = 10
    expect(deriveStats(attrs).physicalMonitor).toBe(10)
  })

  it('calculates mentalLimit correctly', () => {
    // floor((LOG*2 + INT + WIL) / 3) = floor((8 + 3 + 3) / 3) = floor(14/3) = 4
    expect(deriveStats(attrs).mentalLimit).toBe(4)
  })

  it('calculates initiative string correctly', () => {
    // REA + INT + ' + 1d6' = '6 + 1d6'
    expect(deriveStats(attrs).initiative).toBe('6 + 1d6')
  })
})

describe('limitTypeForAttr', () => {
  it('returns physical for BOD', () => {
    expect(limitTypeForAttr('BOD')).toBe('physical')
  })

  it('returns physical for AGI, REA, STR', () => {
    expect(limitTypeForAttr('AGI')).toBe('physical')
    expect(limitTypeForAttr('REA')).toBe('physical')
    expect(limitTypeForAttr('STR')).toBe('physical')
  })

  it('returns mental for LOG, INT, WIL', () => {
    expect(limitTypeForAttr('LOG')).toBe('mental')
    expect(limitTypeForAttr('INT')).toBe('mental')
    expect(limitTypeForAttr('WIL')).toBe('mental')
  })

  it('returns social for CHA', () => {
    expect(limitTypeForAttr('CHA')).toBe('social')
  })

  it('returns null for EDG', () => {
    expect(limitTypeForAttr('EDG')).toBeNull()
  })

  it('returns null for ESS, MAG, RES', () => {
    expect(limitTypeForAttr('ESS')).toBeNull()
    expect(limitTypeForAttr('MAG')).toBeNull()
    expect(limitTypeForAttr('RES')).toBeNull()
  })
})
