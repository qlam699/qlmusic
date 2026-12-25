import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { Track } from '../types'
import type { PlayAllSort } from '../lib/playlist'
import { EditTrackModal } from './EditTrackModal'
import { PlaybackProvider, PlayerControls } from './Player'

interface TrackTableProps {
  tracks: Track[]
  search: string
  categories: string[]
  categoryFilter: string
  activeTrack: Track | null
  queuePosition: { index: number; total: number } | null
  hasLibraryTracks: boolean
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onUpdate: (id: string, patch: Partial<Omit<Track, 'id' | 'playCount'>>) => void
  onDuration: (trackId: string, durationSec: number) => void
  onMetadata?: (trackId: string, meta: { title?: string; artist?: string; videoId?: string }) => void
  onEnded?: () => void
  onPlaybackStart: (trackId: string) => void
  onPlayAll: (sort: PlayAllSort) => void
  onPlayCategory: (category: string) => void
}

const COL_COUNT = 9
const PAGE_SIZE = 30

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

export function TrackTable({
  tracks,
  search,
  categories,
  categoryFilter,
  activeTrack,
  queuePosition,
  hasLibraryTracks,
  onSelect,
  onDelete,
  onReorder,
  onUpdate,
  onDuration,
  onMetadata,
  onEnded,
  onPlaybackStart,
  onPlayAll,
  onPlayCategory,
}: TrackTableProps) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [previewIds, setPreviewIds] = useState<string[] | null>(null)
  const [settlingId, setSettlingId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Track | null>(null)
  const [page, setPage] = useState(1)
  const [pageSearch, setPageSearch] = useState(search)
  const [playAllSort, setPlayAllSort] = useState<PlayAllSort>('title-asc')
  const playerRowRef = useRef<HTMLTableRowElement>(null)
  const tbodyRef = useRef<HTMLTableSectionElement>(null)
  const prevActiveId = useRef<string | null>(null)
  const dragMoved = useRef(false)
  const previewRef = useRef<string[] | null>(null)
  const startOrderRef = useRef<string[] | null>(null)
  const onReorderRef = useRef(onReorder)
  const settleTimer = useRef<number | null>(null)
  const dragSession = useRef<{
    move: (event: PointerEvent) => void
    up: (event: PointerEvent) => void
  } | null>(null)

  onReorderRef.current = onReorder

  const totalPages = Math.max(1, Math.ceil(tracks.length / PAGE_SIZE))

  let currentPage = page
  if (search !== pageSearch) {
    currentPage = 1
    setPage(1)
    setPageSearch(search)
  } else if (page > totalPages) {
    currentPage = totalPages
    setPage(totalPages)
  } else if (page < 1) {
    currentPage = 1
    setPage(1)
  }

  const pageSlice = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return tracks.slice(start, start + PAGE_SIZE)
  }, [tracks, currentPage])

  const shownTracks = useMemo(() => {
    if (!previewIds) return pageSlice
    const byId = new Map(pageSlice.map((t) => [t.id, t]))
    const ordered = previewIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t))
    return ordered.length === pageSlice.length ? ordered : pageSlice
  }, [pageSlice, previewIds])

  const activeInFiltered = Boolean(activeTrack && tracks.some((t) => t.id === activeTrack.id))
  const activeOnPage = Boolean(activeTrack && shownTracks.some((t) => t.id === activeTrack.id))
  const activeHiddenBySearch = Boolean(activeTrack && !activeInFiltered)
  const activeOffPage = Boolean(activeTrack && activeInFiltered && !activeOnPage)

  const activeFilteredIndex = activeTrack ? tracks.findIndex((t) => t.id === activeTrack.id) : -1
  const activeTrackPage =
    activeFilteredIndex >= 0 ? Math.floor(activeFilteredIndex / PAGE_SIZE) + 1 : null

  useEffect(() => {
    const id = activeTrack?.id ?? null
    if (!id || id === prevActiveId.current) {
      prevActiveId.current = id
      return
    }
    prevActiveId.current = id
    requestAnimationFrame(() => {
      playerRowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }, [activeTrack?.id])

  useEffect(() => {
    if (dragId) return
    if (!previewRef.current) return
    const ids = pageSlice.map((t) => t.id)
    if (sameIds(ids, previewRef.current)) {
      previewRef.current = null
      setPreviewIds(null)
    }
  }, [pageSlice, dragId])

  useEffect(() => {
    return () => {
      document.body.classList.remove('is-dragging')
      if (settleTimer.current != null) window.clearTimeout(settleTimer.current)
      if (dragSession.current) {
        window.removeEventListener('pointermove', dragSession.current.move)
        window.removeEventListener('pointerup', dragSession.current.up)
        window.removeEventListener('pointercancel', dragSession.current.up)
      }
    }
  }, [])

  function markSettled(id: string) {
    if (settleTimer.current != null) window.clearTimeout(settleTimer.current)
    setSettlingId(id)
    settleTimer.current = window.setTimeout(() => {
      setSettlingId(null)
      settleTimer.current = null
    }, 420)
  }

  function idsInDom(): string[] {
    const rows = tbodyRef.current?.querySelectorAll<HTMLTableRowElement>('tr.track-row[data-id]')
    if (!rows) return []
    return Array.from(rows, (row) => row.dataset.id || '').filter(Boolean)
  }

  function orderFromPointer(clientY: number, fromId: string): string[] | null {
    const rows = tbodyRef.current?.querySelectorAll<HTMLTableRowElement>('tr.track-row[data-id]')
    if (!rows || rows.length === 0) return null
    const others: HTMLTableRowElement[] = []
    for (const row of rows) {
      if (row.dataset.id !== fromId) others.push(row)
    }
    let insertAt = others.length
    for (let i = 0; i < others.length; i++) {
      const rect = others[i].getBoundingClientRect()
      if (clientY < rect.top + rect.height / 2) {
        insertAt = i
        break
      }
    }
    const next = others.map((row) => row.dataset.id || '').filter(Boolean)
    next.splice(insertAt, 0, fromId)
    return next
  }

  function publishPreview(next: string[]) {
    const prev = previewRef.current
    if (prev && sameIds(prev, next)) return
    previewRef.current = next
    setPreviewIds(next)
  }

  function endDragSession() {
    if (!dragSession.current) return
    window.removeEventListener('pointermove', dragSession.current.move)
    window.removeEventListener('pointerup', dragSession.current.up)
    window.removeEventListener('pointercancel', dragSession.current.up)
    dragSession.current = null
  }

  function onRowPointerDown(event: ReactPointerEvent<HTMLButtonElement>, trackId: string) {
    if (event.button !== 0) return
    event.stopPropagation()

    endDragSession()
    const startX = event.clientX
    const startY = event.clientY
    let active = false

    const move = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return
        active = true
        dragMoved.current = true
        const initial = idsInDom()
        startOrderRef.current = initial
        previewRef.current = initial
        setDragId(trackId)
        setPreviewIds(initial)
        document.body.classList.add('is-dragging')
      }
      ev.preventDefault()
      const next = orderFromPointer(ev.clientY, trackId)
      if (next) publishPreview(next)
    }

    const up = () => {
      endDragSession()
      document.body.classList.remove('is-dragging')
      if (active) {
        const next = previewRef.current
        const start = startOrderRef.current
        setDragId(null)
        if (next && start && !sameIds(next, start)) {
          onReorderRef.current(next)
          markSettled(trackId)
        } else {
          previewRef.current = null
          setPreviewIds(null)
        }
        window.setTimeout(() => {
          dragMoved.current = false
        }, 80)
      }
      startOrderRef.current = null
    }

    dragSession.current = { move, up }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const rangeStart = tracks.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, tracks.length)

  if (!hasLibraryTracks) {
    return (
      <section className="panel panel--enter library-panel">
        <div className="panel__head">
          <h2>Library</h2>
        </div>
        <div className="empty-state">No tracks yet. Add a YouTube or SoundCloud link above.</div>
      </section>
    )
  }

  const table = (
    <>
      {tracks.length === 0 ? (
        <div className="empty-state">No tracks match your search.</div>
      ) : (
        <>
          <div className="table-scroll">
            <table className={`tracks${dragId ? ' is-sorting' : ''}`}>
              <thead>
                <tr>
                  <th aria-label="Reorder" className="drag-col" />
                  <th aria-label="Order" />
                  <th>Title</th>
                  <th>Artist</th>
                  <th>Plays</th>
                  <th>Category</th>
                  <th className="hide-sm">Source</th>
                  <th className="hide-sm">Link</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody ref={tbodyRef}>
                {shownTracks.map((t, index) => {
                  const isActive = activeTrack?.id === t.id
                  const orderLabel = (currentPage - 1) * PAGE_SIZE + index + 1
                  return (
                    <Fragment key={t.id}>
                      <tr
                        data-id={t.id}
                        className={[
                          isActive ? 'active' : '',
                          dragId === t.id ? 'dragging' : '',
                          settlingId === t.id ? 'just-dropped' : '',
                          'track-row',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{ '--i': index } as CSSProperties}
                        onClick={() => {
                          if (dragMoved.current) return
                          onSelect(t.id)
                        }}
                      >
                        <td className="drag-col">
                          <button
                            type="button"
                            className="drag-handle"
                            title="Drag to reorder"
                            aria-label={`Drag to reorder ${t.title}`}
                            onPointerDown={(e) => onRowPointerDown(e, t.id)}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="drag-handle__grip" aria-hidden="true" />
                          </button>
                        </td>
                        <td className="muted order-cell">{orderLabel}</td>
                        <td className="title-cell" title={t.title}>
                          {t.title}
                        </td>
                        <td title={t.artist}>{t.artist || '—'}</td>
                        <td className="muted">{t.playCount}</td>
                        <td title={t.category || undefined}>
                          {t.category ? (
                            <span className="category-chip">{t.category}</span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td className="hide-sm">
                          <span className="source-chip">{t.source}</span>
                        </td>
                        <td className="hide-sm">
                          <a
                            href={t.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Open
                          </a>
                        </td>
                        <td>
                          <div className="actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn ghost"
                              onClick={() => setEditing(t)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn danger"
                              onClick={() => {
                                if (window.confirm(`Remove “${t.title}”?`)) onDelete(t.id)
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isActive && activeTrack && (
                        <tr className="player-row" ref={playerRowRef}>
                          <td colSpan={COL_COUNT}>
                            <PlayerControls onEdit={() => setEditing(activeTrack)} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <span className="muted pagination__range">
                {rangeStart}–{rangeEnd} of {tracks.length}
              </span>
              <div className="pagination__actions">
                <button
                  type="button"
                  className="btn ghost"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </button>
                <span className="pagination__page">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )

  return (
    <section className="panel panel--enter library-panel">
      <div className="panel__head">
        <h2>Library</h2>
        <div className="panel__head-actions">
          <button
            type="button"
            className="btn primary"
            disabled={!hasLibraryTracks}
            onClick={() => onPlayAll(playAllSort)}
            title="Play every track in the selected order"
          >
            Play all
          </button>
          <label className="play-sort">
            <span className="muted">Sort</span>
            <select
              aria-label="Play All sorting"
              value={playAllSort}
              onChange={(e) => setPlayAllSort(e.target.value as PlayAllSort)}
            >
              <option value="title-asc">Title (A–Z)</option>
              <option value="title-desc">Title (Z–A)</option>
              <option value="plays-desc">Most played</option>
              <option value="plays-asc">Least played</option>
            </select>
          </label>
          {categoryFilter && (
            <button
              type="button"
              className="btn ghost"
              disabled={tracks.length === 0}
              onClick={() => onPlayCategory(categoryFilter)}
              title={`Play all tracks in “${categoryFilter}”`}
            >
              Play “{categoryFilter}”
            </button>
          )}
        </div>
        <span className="muted">Drag the handle to reorder · click a track to play</span>
      </div>

      {categories.length > 0 && !categoryFilter && (
        <div className="category-playbar" aria-label="Play by category">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className="btn ghost category-playbar__btn"
              onClick={() => onPlayCategory(c)}
              title={`Play all in ${c}`}
            >
              Play {c}
            </button>
          ))}
        </div>
      )}

      {queuePosition && (
        <p className="note queue-status">
          Queue {queuePosition.index + 1} / {queuePosition.total}
        </p>
      )}

      {activeTrack ? (
        <PlaybackProvider
          key={activeTrack.id}
          track={activeTrack}
          onDuration={onDuration}
          onMetadata={onMetadata}
          onEnded={onEnded}
          onPlaybackStart={onPlaybackStart}
        >
          {!activeOnPage && (
            <div className="player-dock">
              <PlayerControls onEdit={() => setEditing(activeTrack)} />
            </div>
          )}

          {activeHiddenBySearch && (
            <p className="note playing-while-filtered">
              Playing “{activeTrack.title}” — not in search results; audio keeps playing.
            </p>
          )}

          {activeOffPage && activeTrackPage != null && (
            <p className="note playing-while-filtered">
              Playing “{activeTrack.title}” — on page {activeTrackPage}.{' '}
              <button type="button" className="btn ghost" onClick={() => setPage(activeTrackPage)}>
                Go to page
              </button>
            </p>
          )}

          {table}
        </PlaybackProvider>
      ) : (
        table
      )}

      {editing && (
        <EditTrackModal
          track={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSave={(patch) => onUpdate(editing.id, patch)}
        />
      )}
    </section>
  )
}
