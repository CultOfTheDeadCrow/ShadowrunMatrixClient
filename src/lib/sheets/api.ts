import { useAuthStore } from '@/stores/auth-store'

// ─── TypeScript interfaces (contract for Phase 12) ────────────────────────────

export interface SheetAttributes {
  BOD: number
  AGI: number
  REA: number
  STR: number
  WIL: number
  LOG: number
  INT: number
  CHA: number
  EDG: number
  ESS: number
  MAG?: number // Awakened characters
  RES?: number // Technomancers
}

export interface SheetSkill {
  name: string
  rating: number
  linked_attr: string // e.g. "AGI" — drives dice pool in roll dialog
}

export interface SheetGear {
  name: string
  notes: string
}

export interface CharacterSheet {
  attributes: SheetAttributes
  skills: SheetSkill[]
  gear: SheetGear[]
}

// ─── Internal fetch helper ────────────────────────────────────────────────────

async function sheetFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const { accessToken } = useAuthStore.getState()
  const baseUrl = import.meta.env.VITE_SHEET_SERVICE_URL ?? 'http://localhost:8080'
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  })
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Fetch a character sheet for the given Matrix user ID.
 * Returns null if no sheet exists (404) or on auth expiry (401, triggers logout).
 * Throws on any other non-OK response.
 */
export async function fetchSheet(userId: string): Promise<CharacterSheet | null> {
  const res = await sheetFetch('/sheets/' + encodeURIComponent(userId))

  if (res.status === 404) return null

  if (res.status === 401) {
    useAuthStore.getState().clearAuth()
    return null
  }

  if (!res.ok) {
    throw new Error(`Sheet fetch failed: ${res.status}`)
  }

  return res.json() as Promise<CharacterSheet>
}

/**
 * Save (upsert) a character sheet for the given Matrix user ID via PUT.
 * Triggers logout on 401 (same pattern as Matrix session expiry).
 * Throws on validation errors (400) or other failures.
 */
export async function saveSheet(userId: string, sheet: CharacterSheet): Promise<void> {
  const res = await sheetFetch('/sheets/' + encodeURIComponent(userId), {
    method: 'PUT',
    body: JSON.stringify(sheet),
  })

  if (res.status === 401) {
    useAuthStore.getState().clearAuth()
    return
  }

  if (res.status === 400) {
    throw new Error(`Sheet validation failed: ${await res.text()}`)
  }

  if (!res.ok) {
    throw new Error(`Sheet save failed: ${res.status}`)
  }
}
