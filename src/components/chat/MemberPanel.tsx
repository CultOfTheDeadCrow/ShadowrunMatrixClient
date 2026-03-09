import { useState, useEffect } from 'react'
import { UserEvent, RoomStateEvent } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'
import { getRoomMembersWithPresence } from '@/lib/matrix/presence'
import { usePresenceStore } from '@/stores/presence-store'
import { useDossierStore } from '@/stores/dossier-store'
import { useSheetStore } from '@/stores/sheet-store'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import {
  PRESENCE_SECTION_ORDER,
  PRESENCE_SECTION_LABELS,
  getRoleLabel,
} from '@/types/presence'
import type { MemberWithPresence, PresenceState } from '@/types/presence'

interface MemberPanelProps {
  roomId: string
}

interface MemberRowProps {
  member: MemberWithPresence
  onDossierClick: () => void
  onSheetClick: () => void
}

function MemberRow({ member, onDossierClick, onSheetClick }: MemberRowProps) {
  const glitchSheet = useGlitchHover(350)
  return (
    <div
      className="member-item member-item--clickable"
      onClick={onDossierClick}
      style={{ cursor: 'pointer' }}
    >
      <PresenceGlow presence={member.presence}>
        {member.displayName}
      </PresenceGlow>
      {getRoleLabel(member.powerLevel) && (
        <span className="member-role">{getRoleLabel(member.powerLevel)}</span>
      )}
      <button
        className="member-sheet-btn"
        onClick={(e) => { e.stopPropagation(); onSheetClick() }}
        {...glitchSheet}
      >
        [SHEET]
      </button>
    </div>
  )
}

type GroupedMembers = Partial<Record<PresenceState, MemberWithPresence[]>>

/**
 * Slide-in member list panel showing all room members grouped by presence status.
 * Listens for real-time presence and membership changes.
 */
export function MemberPanel({ roomId }: MemberPanelProps) {
  const isMemberPanelVisible = usePresenceStore((s) => s.isMemberPanelVisible)
  // Read own presence from store so it reflects immediately without waiting for server ACK
  const ownPresence = usePresenceStore((s) => s.ownPresence)
  const { open: openDossier } = useDossierStore()
  const { open: openSheet } = useSheetStore()
  const [members, setMembers] = useState<MemberWithPresence[]>([])
  // Counter used to force re-render when presence events fire
  const [presenceTick, setPresenceTick] = useState(0)

  // Load members whenever roomId changes or presence ticks
  useEffect(() => {
    const client = getMatrixClient()
    const selfId = client?.getUserId() ?? null
    const loaded = getRoomMembersWithPresence(roomId)

    // Override own presence with store value so glow updates immediately
    // when the user changes their status (no need to wait for server round-trip)
    const withOwnPresence = loaded.map((m) =>
      m.userId === selfId ? { ...m, presence: ownPresence } : m
    )
    setMembers(withOwnPresence)
  }, [roomId, presenceTick, ownPresence])

  // Set up presence and membership event listeners
  useEffect(() => {
    const client = getMatrixClient()
    if (!client) return

    // Increment tick on any User presence event — triggers member reload
    const handlePresence = () => {
      setPresenceTick((t) => t + 1)
    }

    // Track which User objects we've added listeners to so we can clean up
    const room = client.getRoom(roomId)
    const listeningUsers: Set<string> = new Set()

    const attachUserListeners = () => {
      if (!room) return
      const joinedMembers = room.getJoinedMembers()
      joinedMembers.forEach((member) => {
        if (listeningUsers.has(member.userId)) return
        const user = client.getUser(member.userId)
        if (user) {
          user.on(UserEvent.Presence, handlePresence)
          user.on(UserEvent.DisplayName, handlePresence)
          listeningUsers.add(member.userId)
        }
      })
    }

    // Initial listener attachment
    attachUserListeners()

    // Re-attach when members join/leave
    const handleMembersChange = () => {
      attachUserListeners()
      setPresenceTick((t) => t + 1)
    }

    const roomState = room?.currentState
    if (roomState) {
      roomState.on(RoomStateEvent.Members, handleMembersChange)
    }

    return () => {
      // Remove presence listeners from all tracked User objects
      listeningUsers.forEach((userId) => {
        const user = client.getUser(userId)
        if (user) {
          user.off(UserEvent.Presence, handlePresence)
          user.off(UserEvent.DisplayName, handlePresence)
        }
      })
      if (roomState) {
        roomState.off(RoomStateEvent.Members, handleMembersChange)
      }
    }
  }, [roomId])

  // Group members by presence state
  const groupedMembers: GroupedMembers = {}
  for (const status of PRESENCE_SECTION_ORDER) {
    groupedMembers[status] = members
      .filter((m) => m.presence === status)
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  }

  const totalCount = members.length

  return (
    <aside
      className={`member-panel ${isMemberPanelVisible ? 'member-panel--visible' : ''}`}
    >
      <div className="member-panel-header">// MEMBERS ({totalCount})</div>

      {PRESENCE_SECTION_ORDER.map((status) => {
        const group = groupedMembers[status]
        if (!group || group.length === 0) return null

        return (
          <div key={status}>
            <div className="member-section-header">
              {PRESENCE_SECTION_LABELS[status]}
            </div>
            {group.map((member) => (
              <MemberRow
                key={member.userId}
                member={member}
                onDossierClick={() => openDossier(member.userId)}
                onSheetClick={() => openSheet(member.userId)}
              />
            ))}
          </div>
        )
      })}
    </aside>
  )
}
