import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { Track } from '../types'
import { EditTrackModal } from './EditTrackModal'
import { PlaybackProvider, PlayerControls } from './Player'

interface TrackTableProps {
  tracks: Track[]
  search: string
  activeTrack: Track | null
  hasLibraryTracks: boolean
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onReorder: (fromId: string, toId: string) => void
  onUpdate: (id: string, patch: Partial<Omit<Track, 'id'>>) => void
  onDuration: (trackId: string, durationSec: number) => void
}

const COL_COUNT = 6
const PAGE_SIZE = 30

export function TrackTable({
  tracks,
  search,
  activeTrack,
  hasLibraryTracks,
  onSelect,
  onDelete,
  onReorder,
  onUpdate,
  onDuration,
}: TrackTableProps) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Track | null>(null)
  const [page, setPage] = useState(1)
  const [pageSearch, setPageSearch] = useState(search)
  const playerRowRef = useRef<HTMLTableRowElement>(null)
  const prevActiveId = useRef<string | null>(null)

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

  const activeInFiltered = Boolean(activeTrack && tracks.some((t) => t.id === activeTrack.id))
  const activeOnPage = Boolean(activeTrack && pageSlice.some((t) => t.id === activeTrack.id))
  const activeHiddenBySearch = Boolean(activeTrack && !activeInFiltered)
  const activeOffPage = Boolean(activeTrack && activeInFiltered && !activeOnPage)

  const activeFilteredIndex = activeTrack
    ? tracks.findIndex((t) => t.id === activeTrack.id)
    : -1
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

  const rangeStart = tracks.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, tracks.length)

  if (!hasLibraryTracks) {
    return (
      <section className="panel">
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
            <table className="tracks">
              <thead>
                <tr>
                  <th aria-label="Order" />
                  <th>Title</th>
                  <th>Artist</th>
                  <th className="hide-sm">Source</th>
                  <th className="hide-sm">Link</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageSlice.map((t) => {
                  const isActive = activeTrack?.id === t.id
                  const filteredIndex = tracks.findIndex((x) => x.id === t.id)
                  const orderLabel = filteredIndex >= 0 ? filteredIndex + 1 : '•'
                  return (
                    <Fragment key={t.id}>
                      <tr
                        className={[isActive ? 'active' : '', dragId === t.id ? 'dragging' : '']
                          .filter(Boolean)
                          .join(' ')}
                        draggable
                        onDragStart={(e) => {
                          setDragId(t.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', t.id)
                        }}
                        onDragEnd={() => setDragId(null)}
                        onDragOver={(e) => {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          const fromId = e.dataTransfer.getData('text/plain') || dragId
                          if (fromId) onReorder(fromId, t.id)
                          setDragId(null)
                        }}
                        onClick={() => onSelect(t.id)}
                      >
                        <td className="muted">{orderLabel}</td>
                        <td className="title-cell" title={t.title}>
                          {t.title}
                        </td>
                        <td title={t.artist}>{t.artist || '—'}</td>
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
                            <PlayerControls />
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
    <section className="panel">
      <div className="panel__head">
        <h2>Library</h2>
        <span className="muted">Drag rows to reorder · click a track to play</span>
      </div>

      {activeTrack ? (
        <PlaybackProvider key={activeTrack.id} track={activeTrack} onDuration={onDuration}>
          {/* Controls under the row when visible; otherwise a dock so UI remains reachable */}
          {!activeOnPage && (
            <div className="player-dock">
              <PlayerControls />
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
          onClose={() => setEditing(null)}
          onSave={(patch) => onUpdate(editing.id, patch)}
        />
      )}
    </section>
  )
}
