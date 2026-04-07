import { useEffect, useState } from 'react'
import ReactDOM from 'react-dom'
import { synapseAdminFetch } from './adminApi'
import { useGlitchHover } from '@/hooks/useGlitchHover'

// ── Types ─────────────────────────────────────────────────────────────────────

interface AdminRoom {
  room_id: string
  name: string | null
  num_joined_members: number
}

type RoomType = 'text' | 'forum' | 'voice'

interface AdminRoomWithType extends AdminRoom {
  roomType: RoomType
}

interface SynapseRoomsResponse {
  rooms: AdminRoom[]
  total_rooms: number
  next_batch?: string
}

interface AdminUser {
  name: string
  displayname: string | null
  deactivated: boolean
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchRoomType(roomId: string): Promise<RoomType> {
  try {
    // Use admin API — no room membership required
    const res = await synapseAdminFetch(
      `/_synapse/admin/v1/rooms/${encodeURIComponent(roomId)}/state`
    )
    if (!res.ok) return 'text'
    const data = await res.json() as { state: Array<{ type: string; content: Record<string, unknown> }> }
    const ev = data.state.find(e => e.type === 'net.shadowrun.room_type')
    const t = ev?.content?.type
    if (t === 'text' || t === 'forum' || t === 'voice') return t
    return 'text'
  } catch {
    return 'text'
  }
}

// ── Delete Confirmation Modal ─────────────────────────────────────────────────

interface DeleteModalProps {
  roomName: string
  deleting: boolean
  deleteError: string | null
  onConfirm: () => void
  onCancel: () => void
}

function DeleteModal({ roomName, deleting, deleteError, onConfirm, onCancel }: DeleteModalProps) {
  const glitchConfirm = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  return ReactDOM.createPortal(
    <div className="admin-modal-overlay">
      <div className="admin-modal">
        <div className="admin-modal-title">// DELETE ROOM</div>
        <div className="admin-modal-body">
          <p>Delete &quot;{roomName}&quot;? This cannot be undone.</p>
          {deleteError && (
            <div className="admin-modal-warning">{deleteError}</div>
          )}
        </div>
        <div className="admin-modal-actions">
          <button
            className="admin-btn"
            onClick={onCancel}
            disabled={deleting}
            {...glitchCancel}
          >
            [CANCEL]
          </button>
          <button
            className="admin-btn admin-btn--danger"
            onClick={onConfirm}
            disabled={deleting}
            {...glitchConfirm}
          >
            {deleting ? '[DELETING...]' : '[CONFIRM]'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── Create Room Modal ─────────────────────────────────────────────────────────

interface CreateModalProps {
  createName: string
  createType: RoomType
  creating: boolean
  createError: string | null
  onChangeName: (val: string) => void
  onChangeType: (val: RoomType) => void
  onSubmit: () => void
  onCancel: () => void
}

function CreateModal({
  createName,
  createType,
  creating,
  createError,
  onChangeName,
  onChangeType,
  onSubmit,
  onCancel,
}: CreateModalProps) {
  const glitchCreate = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  return ReactDOM.createPortal(
    <div className="admin-modal-overlay">
      <div className="admin-modal">
        <div className="admin-modal-title">// NEW ROOM</div>
        <div className="admin-modal-body">
          <div style={{ marginBottom: '1rem' }}>
            <div className="admin-field-label">NAME</div>
            <input
              className="admin-input"
              type="text"
              placeholder="Room name"
              value={createName}
              onChange={e => onChangeName(e.target.value)}
              disabled={creating}
              autoFocus
            />
          </div>
          <div>
            <div className="admin-field-label">TYPE</div>
            <select
              className="admin-select"
              value={createType}
              onChange={e => onChangeType(e.target.value as RoomType)}
              disabled={creating}
            >
              <option value="text">text</option>
              <option value="forum">forum</option>
              <option value="voice">voice</option>
            </select>
          </div>
          {createError && (
            <div className="admin-modal-warning" style={{ marginTop: '0.75rem' }}>
              {createError}
            </div>
          )}
        </div>
        <div className="admin-modal-actions">
          <button
            className="admin-btn"
            onClick={onCancel}
            disabled={creating}
            {...glitchCancel}
          >
            [CANCEL]
          </button>
          <button
            className="admin-btn admin-btn--primary"
            onClick={onSubmit}
            disabled={creating || createName.trim() === ''}
            {...glitchCreate}
          >
            {creating ? '[CREATING...]' : '[CREATE]'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── Add Member Modal ──────────────────────────────────────────────────────────

interface AddMemberModalProps {
  roomName: string
  onConfirm: (userId: string) => void
  onCancel: () => void
  joining: boolean
  joinError: string | null
}

function AddMemberModal({ roomName, onConfirm, onCancel, joining, joinError }: AddMemberModalProps) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [selectedUserId, setSelectedUserId] = useState('')
  const glitchConfirm = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  useEffect(() => {
    async function fetchUsers() {
      try {
        const res = await synapseAdminFetch('/_synapse/admin/v2/users?from=0&limit=500&guests=false')
        if (!res.ok) throw new Error()
        const data = await res.json() as { users: AdminUser[] }
        const active = data.users.filter(u => !u.deactivated)
        setUsers(active)
        if (active.length > 0) setSelectedUserId(active[0].name)
      } finally {
        setLoadingUsers(false)
      }
    }
    void fetchUsers()
  }, [])

  return ReactDOM.createPortal(
    <div className="admin-modal-overlay">
      <div className="admin-modal">
        <div className="admin-modal-title">// ADD MEMBER TO ROOM</div>
        <div className="admin-modal-body">
          <p style={{ marginBottom: '0.75rem', opacity: 0.7 }}>{roomName}</p>
          <div className="admin-field-label">USER</div>
          {loadingUsers ? (
            <div style={{ opacity: 0.5 }}>// loading users...</div>
          ) : (
            <select
              className="admin-select"
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              disabled={joining}
              style={{ width: '100%' }}
            >
              {users.map(u => (
                <option key={u.name} value={u.name}>
                  {u.displayname ? `${u.displayname} (${u.name})` : u.name}
                </option>
              ))}
            </select>
          )}
          {joinError && (
            <div className="admin-modal-warning" style={{ marginTop: '0.75rem' }}>
              {joinError}
            </div>
          )}
        </div>
        <div className="admin-modal-actions">
          <button
            className="admin-btn"
            onClick={onCancel}
            disabled={joining}
            {...glitchCancel}
          >
            [CANCEL]
          </button>
          <button
            className="admin-btn admin-btn--primary"
            onClick={() => onConfirm(selectedUserId)}
            disabled={joining || loadingUsers || !selectedUserId}
            {...glitchConfirm}
          >
            {joining ? '[JOINING...]' : '[JOIN]'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── RoomsPanel ────────────────────────────────────────────────────────────────

export function RoomsPanel() {
  const [rooms, setRooms] = useState<AdminRoomWithType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<{ roomId: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Create state
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createType, setCreateType] = useState<RoomType>('text')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Add member state
  const [addMemberTarget, setAddMemberTarget] = useState<{ roomId: string; name: string } | null>(null)
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)

  // Row-level type change errors keyed by room_id
  const [typeErrors, setTypeErrors] = useState<Record<string, string>>({})

  const glitchNewRoom = useGlitchHover(350)

  // ── Load room list ────────────────────────────────────────────────────────

  async function loadRooms() {
    setLoading(true)
    setError(null)
    try {
      const res = await synapseAdminFetch(
        '/_synapse/admin/v1/rooms?limit=100&order_by=name'
      )
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`)
      }
      const data: SynapseRoomsResponse = await res.json() as SynapseRoomsResponse
      const named = data.rooms.filter(r => r.name !== null)
      const withTypes: AdminRoomWithType[] = await Promise.all(
        named.map(async room => ({
          ...room,
          roomType: await fetchRoomType(room.room_id),
        }))
      )
      setRooms(withTypes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rooms')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadRooms()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Inline type change ────────────────────────────────────────────────────

  async function handleTypeChange(roomId: string, newType: RoomType) {
    // Optimistic update
    setRooms(prev =>
      prev.map(r => r.room_id === roomId ? { ...r, roomType: newType } : r)
    )
    // Clear any prior row error
    setTypeErrors(prev => {
      const next = { ...prev }
      delete next[roomId]
      return next
    })

    try {
      // Elevate admin to room admin (power level 100) so state events can be set.
      // Also joins the admin to the room if they're not already a member.
      await synapseAdminFetch(
        `/_synapse/admin/v1/rooms/${encodeURIComponent(roomId)}/make_room_admin`,
        { method: 'POST', body: JSON.stringify({}) }
      )
      const res = await synapseAdminFetch(
        `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/net.shadowrun.room_type`,
        { method: 'PUT', body: JSON.stringify({ type: newType }) }
      )
      if (!res.ok) throw new Error(`Failed (${res.status})`)
    } catch (err) {
      // Revert optimistic update
      const reverted = await fetchRoomType(roomId)
      setRooms(prev =>
        prev.map(r => r.room_id === roomId ? { ...r, roomType: reverted } : r)
      )
      setTypeErrors(prev => ({
        ...prev,
        [roomId]: err instanceof Error ? err.message : 'Type change failed',
      }))
    }
  }

  // ── Delete with async poll ────────────────────────────────────────────────

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)

    try {
      // Step 1: initiate deletion
      const res = await synapseAdminFetch(
        `/_synapse/admin/v2/rooms/${encodeURIComponent(deleteTarget.roomId)}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ block: false, purge: false }),
        }
      )
      if (!res.ok) {
        const body = await res.text()
        throw new Error(`Delete failed (${res.status}): ${body}`)
      }
      const { delete_id } = await res.json() as { delete_id: string }

      // Step 2: poll delete status
      await pollDeleteStatus(delete_id)

      // Step 3: remove from local list
      setRooms(prev => prev.filter(r => r.room_id !== deleteTarget.roomId))
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Deletion failed')
    } finally {
      setDeleting(false)
    }
  }

  async function pollDeleteStatus(deleteId: string): Promise<void> {
    const maxAttempts = 60 // 60 × 1500ms = 90s max wait
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, 1500))
      const res = await synapseAdminFetch(
        `/_synapse/admin/v2/rooms/delete_status/${deleteId}`
      )
      if (!res.ok) {
        throw new Error(`Status poll failed (${res.status})`)
      }
      const { status } = await res.json() as { status: string }
      if (status === 'complete') return
      if (status === 'failed') throw new Error('Room deletion failed on server')
    }
    throw new Error('Delete timed out after 90 seconds')
  }

  // ── Create room ───────────────────────────────────────────────────────────

  async function handleCreateRoom() {
    setCreating(true)
    setCreateError(null)

    try {
      // Create room via Matrix Client API using admin's auth token
      const createRes = await synapseAdminFetch('/_matrix/client/v3/createRoom', {
        method: 'POST',
        body: JSON.stringify({
          name: createName.trim(),
          preset: 'private_chat',
          visibility: 'private',
        }),
      })
      if (!createRes.ok) throw new Error(`Create failed (${createRes.status})`)
      const { room_id } = await createRes.json() as { room_id: string }

      // Set room type state event
      await synapseAdminFetch(
        `/_matrix/client/v3/rooms/${encodeURIComponent(room_id)}/state/net.shadowrun.room_type`,
        { method: 'PUT', body: JSON.stringify({ type: createType }) }
      )

      // Reload list to show new room
      await loadRooms()

      // Reset and close
      setCreateName('')
      setCreateType('text')
      setShowCreateModal(false)
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Room creation failed')
    } finally {
      setCreating(false)
    }
  }

  async function handleAddMember(userId: string) {
    if (!addMemberTarget) return
    setJoining(true)
    setJoinError(null)
    try {
      const res = await synapseAdminFetch(
        `/_synapse/admin/v1/join/${encodeURIComponent(addMemberTarget.roomId)}`,
        { method: 'POST', body: JSON.stringify({ user_id: userId }) }
      )
      if (!res.ok) {
        const body = await res.text()
        throw new Error(`Join failed (${res.status}): ${body}`)
      }
      // Reload to reflect updated member count
      await loadRooms()
      setAddMemberTarget(null)
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Join failed')
    } finally {
      setJoining(false)
    }
  }

  function openDeleteModal(roomId: string, name: string) {
    setDeleteTarget({ roomId, name })
    setDeleteError(null)
  }

  function closeDeleteModal() {
    if (deleting) return
    setDeleteTarget(null)
    setDeleteError(null)
  }

  function openCreateModal() {
    setCreateName('')
    setCreateType('text')
    setCreateError(null)
    setShowCreateModal(true)
  }

  function closeCreateModal() {
    if (creating) return
    setShowCreateModal(false)
    setCreateError(null)
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="admin-rooms-panel">
      {/* Panel header */}
      <div className="admin-panel-header">
        <span className="admin-panel-header-title">// ROOMS</span>
        <button
          className="admin-btn admin-btn--primary"
          onClick={openCreateModal}
          {...glitchNewRoom}
        >
          [+ NEW ROOM]
        </button>
      </div>

      {/* Loading / error states */}
      {loading && (
        <div className="admin-loading">// LOADING ROOMS...</div>
      )}
      {error && (
        <div className="admin-error">ERROR: {error}</div>
      )}

      {/* Room table */}
      {!loading && !error && (
        <table className="admin-table">
          <thead>
            <tr>
              <th>NAME</th>
              <th>TYPE</th>
              <th>MEMBERS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {rooms.length === 0 && (
              <tr>
                <td colSpan={4} style={{ opacity: 0.4 }}>// NO ROOMS FOUND</td>
              </tr>
            )}
            {rooms.map(room => (
              <RoomRow
                key={room.room_id}
                room={room}
                typeError={typeErrors[room.room_id] ?? null}
                onTypeChange={handleTypeChange}
                onDelete={() => openDeleteModal(room.room_id, room.name ?? '(unnamed)')}
                onAddMember={() => {
                  setJoinError(null)
                  setAddMemberTarget({ roomId: room.room_id, name: room.name ?? '(unnamed)' })
                }}
              />
            ))}
          </tbody>
        </table>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <DeleteModal
          roomName={deleteTarget.name}
          deleting={deleting}
          deleteError={deleteError}
          onConfirm={() => void handleDeleteConfirm()}
          onCancel={closeDeleteModal}
        />
      )}

      {/* Create room modal */}
      {showCreateModal && (
        <CreateModal
          createName={createName}
          createType={createType}
          creating={creating}
          createError={createError}
          onChangeName={setCreateName}
          onChangeType={setCreateType}
          onSubmit={() => void handleCreateRoom()}
          onCancel={closeCreateModal}
        />
      )}

      {/* Add member modal */}
      {addMemberTarget && (
        <AddMemberModal
          roomName={addMemberTarget.name}
          joining={joining}
          joinError={joinError}
          onConfirm={userId => void handleAddMember(userId)}
          onCancel={() => {
            if (joining) return
            setAddMemberTarget(null)
            setJoinError(null)
          }}
        />
      )}
    </div>
  )
}

// ── RoomRow ───────────────────────────────────────────────────────────────────

interface RoomRowProps {
  room: AdminRoomWithType
  typeError: string | null
  onTypeChange: (roomId: string, newType: RoomType) => void
  onDelete: () => void
  onAddMember: () => void
}

function RoomRow({ room, typeError, onTypeChange, onDelete, onAddMember }: RoomRowProps) {
  const glitchDelete = useGlitchHover(350)
  const glitchAdd = useGlitchHover(350)

  return (
    <tr>
      <td>
        {room.name ? room.name : (
          <span style={{ opacity: 0.4 }}>(unnamed)</span>
        )}
      </td>
      <td>
        <select
          className="admin-type-select"
          value={room.roomType}
          onChange={e => onTypeChange(room.room_id, e.target.value as RoomType)}
          title={typeError ?? undefined}
        >
          <option value="text">text</option>
          <option value="forum">forum</option>
          <option value="voice">voice</option>
        </select>
        {typeError && (
          <div className="admin-error" style={{ fontSize: '0.72rem', marginTop: '0.15rem' }}>
            {typeError}
          </div>
        )}
      </td>
      <td>{room.num_joined_members}</td>
      <td style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          className="admin-btn admin-btn--primary"
          onClick={onAddMember}
          {...glitchAdd}
        >
          [+MEMBER]
        </button>
        <button
          className="admin-btn admin-btn--danger"
          onClick={onDelete}
          {...glitchDelete}
        >
          [DELETE]
        </button>
      </td>
    </tr>
  )
}
