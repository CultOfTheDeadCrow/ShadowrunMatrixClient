import '@/styles/sheet.css'
import { useEffect, useState } from 'react'
import { useSheetStore } from '@/stores/sheet-store'
import { useAuthStore } from '@/stores/auth-store'
import { CharacterSheet, SheetAttributes, SheetSkill } from '@/lib/sheets/api'
import { getMatrixClient } from '@/lib/matrix/client'
import { mxcToHttp, useAuthenticatedBlobUrl } from '@/lib/matrix/media'
import { useGlitchHover } from '@/hooks/useGlitchHover'

// ─── Constants ────────────────────────────────────────────────────────────────

const SR5_LINKED_ATTRS = ['BOD', 'AGI', 'REA', 'STR', 'WIL', 'LOG', 'INT', 'CHA', 'EDG', 'ESS']

const DEFAULT_SHEET: CharacterSheet = {
  attributes: { BOD: 1, AGI: 1, REA: 1, STR: 1, WIL: 1, LOG: 1, INT: 1, CHA: 1, EDG: 1, ESS: 6 },
  skills: [],
  gear: [],
}

// ─── Derived Stats ─────────────────────────────────────────────────────────────

function deriveStats(attrs: SheetAttributes) {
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

// ─── Component ────────────────────────────────────────────────────────────────

interface SheetPanelProps {
  userId: string
  onClose: () => void
}

export function SheetPanel({ userId, onClose }: SheetPanelProps) {
  // Ownership check
  const selfId = getMatrixClient()?.getUserId() ?? null
  const isOwn = userId === selfId
  const isGm = useAuthStore((s) => s.isGm)

  // Store selectors — granular, one selector per value
  const sheet = useSheetStore((s) => s.sheetsByUserId[userId])
  const isLoading = useSheetStore((s) => s.loadingByUserId[userId] ?? false)
  const storeError = useSheetStore((s) => s.errorByUserId[userId] ?? null)
  const loadSheetFn = useSheetStore((s) => s.loadSheet)
  const saveSheetFn = useSheetStore((s) => s.saveSheet)

  // Local state
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [editData, setEditData] = useState<CharacterSheet | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Profile state
  const [displayName, setDisplayName] = useState<string>(userId)
  const [avatarMxcUri, setAvatarMxcUri] = useState<string | null>(null)

  // Avatar authenticated blob URL
  const avatarHttpUrl = avatarMxcUri ? mxcToHttp(avatarMxcUri, 80, 80) : null
  const [blobUrl] = useAuthenticatedBlobUrl(avatarHttpUrl)

  // Add-row local state (skills)
  const [newSkillName, setNewSkillName] = useState('')
  const [newSkillRating, setNewSkillRating] = useState(1)
  const [newSkillAttr, setNewSkillAttr] = useState('AGI')

  // Per-button glitch hooks — separate instances required
  const glitchEdit = useGlitchHover(350)
  const glitchSave = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)
  const glitchClose = useGlitchHover(350)

  // Profile load effect
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return
    if (isOwn) {
      const user = client.getUser(userId)
      setDisplayName(user?.displayName ?? userId)
      setAvatarMxcUri(user?.avatarUrl ?? null)
    } else {
      void client.getProfileInfo(userId).then((info) => {
        setDisplayName(info.displayname ?? userId)
        setAvatarMxcUri(info.avatar_url ?? null)
      }).catch(() => { /* display userId as fallback */ })
    }
  }, [userId, isOwn])

  // Reset edit state on userId change
  useEffect(() => {
    setMode('view')
    setEditData(null)
    setSaveError(null)
  }, [userId])

  // Escape key handler
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])

  // Load on mount if not cached
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (sheet === undefined) void loadSheetFn(userId)
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Handlers ───────────────────────────────────────────────────────────────

  function handleEditClick() {
    setEditData(sheet ?? DEFAULT_SHEET)
    setMode('edit')
  }

  function handleCancelEdit() {
    setEditData(null)
    setSaveError(null)
    setMode('view')
  }

  async function handleSave() {
    if (!editData) return
    setSaving(true)
    setSaveError(null)
    try {
      await saveSheetFn(userId, editData)
      setMode('view')
      setEditData(null)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  function handleAttrChange(key: keyof SheetAttributes, raw: string) {
    const isEss = key === 'ESS'
    const min = isEss ? 0 : 1
    const max = isEss ? 6 : 12
    const val = Math.max(min, Math.min(max, Number(raw) || min))
    setEditData((d) => d ? { ...d, attributes: { ...d.attributes, [key]: val } } : d)
  }

  function updateSkill(idx: number, field: keyof SheetSkill, val: string | number) {
    setEditData((d) => {
      if (!d) return d
      const skills = d.skills.map((s, i) => i === idx ? { ...s, [field]: val } : s)
      return { ...d, skills }
    })
  }

  function removeSkill(idx: number) {
    setEditData((d) => d ? { ...d, skills: d.skills.filter((_, i) => i !== idx) } : d)
  }

  function removeGear(idx: number) {
    setEditData((d) => d ? { ...d, gear: d.gear.filter((_, i) => i !== idx) } : d)
  }

  function handleAddSkill() {
    if (!newSkillName.trim()) return
    setEditData((d) => d ? {
      ...d,
      skills: [...d.skills, { name: newSkillName.trim(), rating: newSkillRating, linked_attr: newSkillAttr }],
    } : d)
    setNewSkillName('')
    setNewSkillRating(1)
    setNewSkillAttr('AGI')
  }

  function handleAddGear() {
    setEditData((d) => d ? { ...d, gear: [...d.gear, { name: '', notes: '' }] } : d)
  }

  // ─── Render helpers ──────────────────────────────────────────────────────────

  // The active data for rendering (editData in edit mode, sheet in view mode)
  const activeAttrs = mode === 'edit' ? editData?.attributes : (sheet ?? DEFAULT_SHEET).attributes
  const activeSkills = mode === 'edit' ? editData?.skills : (sheet?.skills ?? [])
  const activeGear = mode === 'edit' ? editData?.gear : (sheet?.gear ?? [])

  const ATTR_ROWS: (keyof SheetAttributes)[][] = [
    ['BOD', 'AGI', 'REA'],
    ['STR', 'WIL', 'LOG'],
    ['INT', 'CHA', 'EDG'],
  ]

  // ─── JSX ────────────────────────────────────────────────────────────────────

  return (
    <aside className="sheet-panel sheet-panel--visible">
      {/* Header */}
      <div className="sheet-header">
        {blobUrl ? (
          <img src={blobUrl} alt={displayName} className="sheet-header-avatar" />
        ) : (
          <div className="sheet-header-avatar--initials">{displayName[0]?.toUpperCase() ?? '?'}</div>
        )}
        <div className="sheet-header-identity">
          <div className="sheet-header-name">{displayName}</div>
          <div className="sheet-header-userid">{userId}</div>
        </div>
        <div className="sheet-header-actions">
          {mode === 'view' && (isOwn || isGm) && (
            <button className="sheet-btn" {...glitchEdit} onClick={handleEditClick}>[EDIT]</button>
          )}
          {mode === 'edit' && (
            <>
              <button className="sheet-btn" {...glitchSave} onClick={handleSave} disabled={saving}>
                {saving ? '[SAVING...]' : '[SAVE]'}
              </button>
              <button className="sheet-btn" {...glitchCancel} onClick={handleCancelEdit} disabled={saving}>
                [CANCEL]
              </button>
            </>
          )}
          <button className="sheet-btn sheet-btn--close" {...glitchClose} onClick={onClose}>[×]</button>
        </div>
      </div>

      {/* Loading state */}
      {isLoading && <div className="sheet-loading">// LOADING...</div>}

      {/* Others' sheet — null (no sheet on file) */}
      {!isLoading && sheet === null && !isOwn && !isGm && (
        <div className="sheet-body">
          <div className="sheet-empty">NO SHEET ON FILE.</div>
        </div>
      )}

      {/* Store-level error (load failure) */}
      {!isLoading && storeError && sheet === undefined && (
        <div className="sheet-body">
          <div className="sheet-error">{storeError}</div>
        </div>
      )}

      {/* Sheet body — own sheet always visible (shows defaults if null); others' only when loaded; GM sees body even when null */}
      {!isLoading && (sheet !== null || isOwn || isGm) && activeAttrs && (
        <div className="sheet-body">
          {/* ── Attributes ── */}
          <div className="sheet-section">
            <div className="sheet-section-title">ATTRIBUTES</div>
            <div className="sheet-attr-grid">
              {ATTR_ROWS.flat().map((key) => (
                <div key={key} className="sheet-attr-cell">
                  <div className="sheet-attr-label">{key}</div>
                  {mode === 'edit' && editData ? (
                    <input
                      type="number"
                      className="sheet-attr-input"
                      value={editData.attributes[key] ?? (key === 'ESS' ? 6 : 1)}
                      onChange={(e) => handleAttrChange(key, e.target.value)}
                      min={key === 'ESS' ? 0 : 1}
                      max={key === 'ESS' ? 6 : 12}
                    />
                  ) : (
                    <div className="sheet-attr-value">{activeAttrs[key]}</div>
                  )}
                </div>
              ))}
              {/* ESS alone */}
              <div className="sheet-attr-cell">
                <div className="sheet-attr-label">ESS</div>
                {mode === 'edit' && editData ? (
                  <input
                    type="number"
                    className="sheet-attr-input"
                    value={editData.attributes.ESS}
                    onChange={(e) => handleAttrChange('ESS', e.target.value)}
                    min={0}
                    max={6}
                  />
                ) : (
                  <div className="sheet-attr-value">{activeAttrs.ESS}</div>
                )}
              </div>
              {/* MAG (optional) */}
              {activeAttrs.MAG !== undefined && (
                <div className="sheet-attr-cell">
                  <div className="sheet-attr-label">MAG</div>
                  {mode === 'edit' && editData ? (
                    <input
                      type="number"
                      className="sheet-attr-input"
                      value={editData.attributes.MAG ?? 1}
                      onChange={(e) => handleAttrChange('MAG', e.target.value)}
                      min={1}
                      max={12}
                    />
                  ) : (
                    <div className="sheet-attr-value">{activeAttrs.MAG}</div>
                  )}
                </div>
              )}
              {/* RES (optional) */}
              {activeAttrs.RES !== undefined && (
                <div className="sheet-attr-cell">
                  <div className="sheet-attr-label">RES</div>
                  {mode === 'edit' && editData ? (
                    <input
                      type="number"
                      className="sheet-attr-input"
                      value={editData.attributes.RES ?? 1}
                      onChange={(e) => handleAttrChange('RES', e.target.value)}
                      min={1}
                      max={12}
                    />
                  ) : (
                    <div className="sheet-attr-value">{activeAttrs.RES}</div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ── Derived Values (view-only always) ── */}
          {(() => {
            const derived = deriveStats(activeAttrs)
            return (
              <div className="sheet-section">
                <div className="sheet-section-title">DERIVED VALUES</div>
                <div className="sheet-derived-grid">
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Phys Limit</span>
                    <span className="sheet-derived-value">{derived.physicalLimit}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Ment Limit</span>
                    <span className="sheet-derived-value">{derived.mentalLimit}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Soc Limit</span>
                    <span className="sheet-derived-value">{derived.socialLimit}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Composure</span>
                    <span className="sheet-derived-value">{derived.composure}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Judge Intent</span>
                    <span className="sheet-derived-value">{derived.judgeIntentions}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Memory</span>
                    <span className="sheet-derived-value">{derived.memory}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Lift/Carry</span>
                    <span className="sheet-derived-value">{derived.liftCarry}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Initiative</span>
                    <span className="sheet-derived-value">{derived.initiative}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Phys Monitor</span>
                    <span className="sheet-derived-value">{derived.physicalMonitor}</span>
                  </div>
                  <div className="sheet-derived-item">
                    <span className="sheet-derived-label">Stun Monitor</span>
                    <span className="sheet-derived-value">{derived.stunMonitor}</span>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* ── Skills ── */}
          <div className="sheet-section">
            <div className="sheet-section-title">SKILLS</div>
            <div className="sheet-skill-list">
              {(activeSkills ?? []).map((skill, idx) => (
                <div key={idx} className="sheet-skill-row">
                  {mode === 'edit' ? (
                    <>
                      <input
                        type="text"
                        className="sheet-skill-name sheet-input-text"
                        value={skill.name}
                        onChange={(e) => updateSkill(idx, 'name', e.target.value)}
                        placeholder="Skill name"
                      />
                      <input
                        type="number"
                        className="sheet-input-number"
                        value={skill.rating}
                        onChange={(e) => updateSkill(idx, 'rating', Number(e.target.value))}
                        min={1}
                        max={12}
                      />
                      <select
                        className="sheet-select"
                        value={skill.linked_attr}
                        onChange={(e) => updateSkill(idx, 'linked_attr', e.target.value)}
                      >
                        {SR5_LINKED_ATTRS.map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                      <button className="sheet-skill-remove" onClick={() => removeSkill(idx)}>−</button>
                    </>
                  ) : (
                    <>
                      <span className="sheet-skill-name">{skill.name}</span>
                      <span className="sheet-skill-rating">{skill.rating}</span>
                      <span className="sheet-skill-attr">{skill.linked_attr}</span>
                    </>
                  )}
                </div>
              ))}

              {/* Add row — edit mode only */}
              {mode === 'edit' && (
                <div className="sheet-skill-add-row">
                  <input
                    type="text"
                    className="sheet-input-text"
                    placeholder="New skill name"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                  />
                  <input
                    type="number"
                    className="sheet-input-number"
                    value={newSkillRating}
                    onChange={(e) => setNewSkillRating(Number(e.target.value))}
                    min={1}
                    max={12}
                  />
                  <select
                    className="sheet-select"
                    value={newSkillAttr}
                    onChange={(e) => setNewSkillAttr(e.target.value)}
                  >
                    {SR5_LINKED_ATTRS.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <button className="sheet-btn" onClick={handleAddSkill}>[+]</button>
                </div>
              )}
            </div>
          </div>

          {/* ── Gear ── */}
          <div className="sheet-section">
            <div className="sheet-section-title">GEAR</div>
            <div className="sheet-gear-list">
              {(activeGear ?? []).map((item, idx) => (
                <div key={idx} className="sheet-gear-row">
                  {mode === 'edit' ? (
                    <>
                      <input
                        type="text"
                        className="sheet-input-text"
                        value={item.name}
                        onChange={(e) => setEditData((d) => d ? {
                          ...d,
                          gear: d.gear.map((g, i) => i === idx ? { ...g, name: e.target.value } : g),
                        } : d)}
                        placeholder="Item name"
                      />
                      <input
                        type="text"
                        className="sheet-input-text"
                        value={item.notes}
                        onChange={(e) => setEditData((d) => d ? {
                          ...d,
                          gear: d.gear.map((g, i) => i === idx ? { ...g, notes: e.target.value } : g),
                        } : d)}
                        placeholder="Notes"
                      />
                      <button className="sheet-skill-remove" onClick={() => removeGear(idx)}>−</button>
                    </>
                  ) : (
                    <>
                      <span className="sheet-gear-name">{item.name}</span>
                      <span className="sheet-gear-notes">{item.notes}</span>
                    </>
                  )}
                </div>
              ))}

              {/* Add gear button — edit mode only */}
              {mode === 'edit' && (
                <button className="sheet-add-btn" onClick={handleAddGear}>[+ ADD GEAR]</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save error footer */}
      {saveError && (
        <div className="sheet-footer">
          <div className="sheet-error">{saveError}</div>
        </div>
      )}
    </aside>
  )
}
