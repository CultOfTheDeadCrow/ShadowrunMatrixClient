import ReactDOM from 'react-dom'
import { useState, useEffect, useRef } from 'react'
import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import {
  rollPool,
  countHits,
  isGlitch,
  isCritGlitch,
  applyLimit,
  limitTypeForAttr,
  deriveStats,
} from '@/lib/dice/sr5'
import type { SheetSkill, SheetAttributes } from '@/lib/sheets/api'
import '@/styles/dice.css'

export interface DiceRollDialogProps {
  skill: SheetSkill
  attrs: SheetAttributes
  onClose: () => void
}

export function DiceRollDialog({ skill, attrs, onClose }: DiceRollDialogProps) {
  const [modifier, setModifier] = useState(0)
  const [rolling, setRolling] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  const activeRoomId = useRoomStore((s) => s.activeRoomId)
  const userId = useAuthStore((s) => s.userId)

  // One hook instance per button — combined textContent causes glitch artifact
  const glitchRoll = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  // Escape key closes dialog
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])

  // Pool calculations — derived from props, no state
  const basePool  = skill.rating + ((attrs[skill.linked_attr as keyof SheetAttributes] as number) ?? 0)
  const totalPool = Math.max(1, basePool + modifier)
  const derived   = deriveStats(attrs)
  const limitType = limitTypeForAttr(skill.linked_attr)
  const limitValue: number | null =
    limitType === 'physical' ? derived.physicalLimit :
    limitType === 'mental'   ? derived.mentalLimit :
    limitType === 'social'   ? derived.socialLimit : null

  // Limit display label
  const limitLabel =
    limitType === 'physical' ? 'Phys Limit' :
    limitType === 'mental'   ? 'Ment Limit' :
    limitType === 'social'   ? 'Soc Limit'  : 'No Limit'

  // Evaluation order: countHits → isGlitch → isCritGlitch → applyLimit
  async function handleRoll() {
    if (!activeRoomId || !userId || rolling) return
    setRolling(true)
    try {
      const dice       = rollPool(totalPool)
      const rawHits    = countHits(dice)
      const glitch     = isGlitch(dice, totalPool)
      const critGlitch = isCritGlitch(rawHits, glitch)
      const hits       = applyLimit(rawHits, limitValue)

      const client      = getMatrixClient()
      const displayName = client?.getUser(userId)?.displayName ?? userId

      // Result format per CONTEXT.md locked decisions:
      // Normal:      "Name » Skill (ATTR): Nd → 4 hits [no glitch] Limit 5"
      // Glitch:      "Name » Skill (ATTR): Nd → 2 hits [GLITCH — 2 hits] Limit 5"
      // Crit glitch: "Name » Skill (ATTR): Nd → [CRITICAL GLITCH] Limit 5"
      // Zero hits:   "Name » Skill (ATTR): Nd → 0 hits [0 hits] Limit 5"
      const glitchLabel = critGlitch ? '[CRITICAL GLITCH]'
                        : glitch     ? `[GLITCH — ${hits} hits]`
                        : hits === 0 ? '[0 hits]'
                        :              '[no glitch]'

      const hitsStr  = critGlitch ? '' : `${hits} hits `
      const limitStr = limitValue !== null ? ` Limit ${limitValue}` : ''
      const body     = `${displayName} » ${skill.name} (${skill.linked_attr}): ${totalPool} dice → ${hitsStr}${glitchLabel}${limitStr}`

      // Direct sendEvent — bypasses message-store optimistic/dedup logic (correct for roll results)
      await client?.sendEvent(activeRoomId, 'm.room.message', {
        msgtype: 'm.text',
        body,
      })
      setResult(body)
    } finally {
      setRolling(false)
    }
  }

  // Backdrop click handling
  const overlayRef = useRef<HTMLDivElement>(null)
  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === overlayRef.current) onClose()
  }

  const modal = (
    <div className="dice-overlay" ref={overlayRef} onClick={handleOverlayClick}>
      <div className="dice-panel" onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="dice-header">
          <span>// DICE ROLL</span>
          <button className="dice-close-btn" onClick={onClose} aria-label="Close">
            [&times;]
          </button>
        </div>

        {/* Body */}
        <div className="dice-body">
          {/* Skill row */}
          <div className="dice-row">
            <span className="dice-label">Skill</span>
            <span className="dice-value">{skill.name} ({skill.linked_attr})</span>
          </div>

          {/* Base pool row */}
          <div className="dice-row">
            <span className="dice-label">Base Pool</span>
            <span className="dice-value">{basePool}</span>
          </div>

          {/* Modifier row */}
          <div className="dice-row">
            <span className="dice-label">Modifier</span>
            <div className="dice-modifier-row">
              <button
                className="dice-modifier-btn"
                onClick={() => setModifier((m) => m - 1)}
                disabled={rolling}
                aria-label="Decrease modifier"
              >
                −
              </button>
              <input
                className="dice-modifier-input"
                type="number"
                value={modifier}
                onChange={(e) => setModifier(parseInt(e.target.value, 10) || 0)}
                disabled={rolling}
              />
              <button
                className="dice-modifier-btn"
                onClick={() => setModifier((m) => m + 1)}
                disabled={rolling}
                aria-label="Increase modifier"
              >
                +
              </button>
            </div>
          </div>

          <hr className="dice-divider" />

          {/* Total dice row */}
          <div className="dice-row">
            <span className="dice-label">Total Dice</span>
            <span className="dice-total">{totalPool}</span>
          </div>

          {/* Limit row */}
          <div className="dice-limit-row">
            <span className="dice-label">{limitLabel}</span>
            <span>{limitValue !== null ? limitValue : '—'}</span>
          </div>
        </div>

        <hr className="dice-divider" />

        {/* Result (shown after roll) */}
        {result && (
          <div className="dice-result">{result}</div>
        )}

        {/* Footer */}
        <div className="dice-footer">
          {result ? (
            <button
              className="dice-btn dice-btn--roll"
              onClick={onClose}
              {...glitchRoll}
            >
              [CLOSE]
            </button>
          ) : (
            <>
              <button
                className="dice-btn dice-btn--cancel"
                onClick={onClose}
                disabled={rolling}
                {...glitchCancel}
              >
                [CANCEL]
              </button>

              {!activeRoomId ? (
                <button
                  className="dice-btn dice-btn--roll dice-no-channel"
                  disabled
                >
                  [NO ACTIVE CHANNEL]
                </button>
              ) : (
                <button
                  className="dice-btn dice-btn--roll"
                  onClick={() => void handleRoll()}
                  disabled={rolling}
                  {...(!rolling ? glitchRoll : {})}
                >
                  {rolling ? '[ROLLING...]' : '[ROLL]'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )

  return ReactDOM.createPortal(modal, document.body)
}
