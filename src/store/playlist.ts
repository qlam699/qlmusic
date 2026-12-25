import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ensureGist, loadGist, parsePlaylistJson, saveGist } from '../lib/gist'
import {
  emptyPlaylist,
  loadPlaylistCache,
  loadSettings,
  savePlaylistCache,
  saveSettings,
} from '../lib/storage'
import type { GistSettings, PlaylistDocument, ToastMessage, Track } from '../types'
import { detectSource, extractYouTubeId, extractYouTubePlaylistId, normalizeUrl } from '../lib/url'
import { fetchOEmbed } from '../lib/oembed'
import {
  incrementTrackPlayCount,
  sortTracksForPlayback,
  updateTrackDetails,
  type PlayAllSort,
} from '../lib/playlist'

function sortTracks(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => a.order - b.order)
}

function withOrders(tracks: Track[]): Track[] {
  return tracks.map((t, i) => ({ ...t, order: i }))
}

function bumpDoc(tracks: Track[]): PlaylistDocument {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    tracks: withOrders(sortTracks(tracks)),
  }
}

export function usePlaylistStore() {
  const [settings, setSettingsState] = useState<GistSettings>(() => loadSettings())
  const [doc, setDoc] = useState<PlaylistDocument>(() => loadPlaylistCache() ?? emptyPlaylist())
  const [activeId, setActiveId] = useState<string | null>(null)
  const [queueIds, setQueueIds] = useState<string[] | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [configured, setConfigured] = useState(() => Boolean(loadSettings().pat))
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)

  const saveTimer = useRef<number | null>(null)
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const docRef = useRef(doc)
  docRef.current = doc

  const pushToast = useCallback((label: string, text: string) => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, label, text }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 2800)
  }, [])

  const persistLocal = useCallback((next: PlaylistDocument) => {
    docRef.current = next
    setDoc(next)
    savePlaylistCache(next)
  }, [])

  const applySettings = useCallback((next: GistSettings) => {
    setSettingsState(next)
    saveSettings(next)
    settingsRef.current = next
    setConfigured(Boolean(next.pat.trim()))
  }, [])

  const scheduleSave = useCallback(
    (next: PlaylistDocument) => {
      persistLocal(next)
      const s = settingsRef.current
      if (!s.pat.trim()) return
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(async () => {
        setSyncing(true)
        setSyncError(null)
        try {
          const ensured = await ensureGist(settingsRef.current, next)
          if (ensured.gistId !== settingsRef.current.gistId) {
            applySettings(ensured)
          }
          await saveGist(ensured, next)
          pushToast('Synced', 'Playlist saved to Gist')
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Save failed'
          setSyncError(msg)
        } finally {
          setSyncing(false)
        }
      }, 600)
    },
    [applySettings, persistLocal, pushToast],
  )

  const loadFromGist = useCallback(async () => {
    const s = settingsRef.current
    if (!s.pat.trim()) {
      setConfigured(false)
      setSyncError('Open Settings and add your GitHub personal access token.')
      return
    }
    setSyncing(true)
    setSyncError(null)
    try {
      const ensured = await ensureGist(s, docRef.current)
      if (ensured.gistId !== s.gistId || ensured.filename !== s.filename) {
        applySettings(ensured)
        if (!s.gistId.trim()) {
          pushToast('Connected', 'Created or found your qlmusic Gist')
        }
      }
      const { doc: remote, filename } = await loadGist(ensured)
      if (filename !== ensured.filename) {
        applySettings({ ...ensured, filename })
      }
      persistLocal(remote)
      setConfigured(true)
      pushToast('Loaded', 'Playlist loaded from Gist')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Load failed'
      setSyncError(msg)
    } finally {
      setSyncing(false)
    }
  }, [applySettings, persistLocal, pushToast])

  useEffect(() => {
    if (settings.pat) {
      void loadFromGist()
    }
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateSettings = useCallback(
    async (next: GistSettings, reload = true) => {
      if (!next.pat.trim()) {
        throw new Error('Personal access token is required')
      }
      applySettings({ ...next, pat: next.pat.trim(), gistId: next.gistId.trim() })
      if (reload) {
        await loadFromGist()
      }
    },
    [applySettings, loadFromGist],
  )

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const t of doc.tracks) {
      const c = (t.category ?? '').trim()
      if (c) set.add(c)
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [doc.tracks])

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase()
    const cat = categoryFilter.trim().toLowerCase()
    let tracks = sortTracks(doc.tracks)
    if (cat) {
      tracks = tracks.filter((t) => (t.category ?? '').trim().toLowerCase() === cat)
    }
    if (!q) return tracks
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.category ?? '').toLowerCase().includes(q) ||
        t.url.toLowerCase().includes(q),
    )
  }, [doc.tracks, search, categoryFilter])

  const activeTrack = useMemo(
    () => doc.tracks.find((t) => t.id === activeId) ?? null,
    [doc.tracks, activeId],
  )

  const queuePosition = useMemo(() => {
    if (!queueIds || !activeId) return null
    const index = queueIds.indexOf(activeId)
    if (index < 0) return null
    return { index, total: queueIds.length }
  }, [queueIds, activeId])

  const selectTrack = useCallback((id: string | null) => {
    setQueueIds(null)
    setActiveId(id)
  }, [])

  const playQueue = useCallback((ids: string[]) => {
    if (ids.length === 0) return
    setQueueIds(ids)
    setActiveId(ids[0])
  }, [])

  const playAll = useCallback((sort: PlayAllSort) => {
    playQueue(sortTracksForPlayback(doc.tracks, sort).map((t) => t.id))
  }, [doc.tracks, playQueue])

  const incrementPlayCount = useCallback(
    (id: string) => {
      const current = docRef.current
      if (!current.tracks.some((track) => track.id === id)) return
      scheduleSave(bumpDoc(incrementTrackPlayCount(current.tracks, id)))
    },
    [scheduleSave],
  )

  const playCategory = useCallback(
    (category: string) => {
      const cat = category.trim().toLowerCase()
      const ids = sortTracks(doc.tracks)
        .filter((t) => (t.category ?? '').trim().toLowerCase() === cat)
        .map((t) => t.id)
      playQueue(ids)
    },
    [doc.tracks, playQueue],
  )

  const playNextInQueue = useCallback(() => {
    if (!queueIds || !activeId) return
    const index = queueIds.indexOf(activeId)
    if (index < 0) return
    const nextId = queueIds[index + 1]
    if (!nextId) {
      setQueueIds(null)
      return
    }
    setActiveId(nextId)
  }, [queueIds, activeId])

  const addTrack = useCallback(
    async (input: { url: string; title?: string; artist?: string; category?: string }) => {
      const url = normalizeUrl(input.url)
      const source = detectSource(url)
      if (!source) throw new Error('Only YouTube and SoundCloud links are supported')

      let title = input.title?.trim() || ''
      let artist = input.artist?.trim() || ''
      const category = input.category?.trim() || ''
      if (!title || !artist) {
        const meta = await fetchOEmbed(url, source)
        if (meta) {
          if (!title) title = meta.title
          if (!artist) artist = meta.artist
        }
      }
      if (!title) {
        const playlistId = source === 'youtube' ? extractYouTubePlaylistId(url) : null
        title = playlistId ? 'YouTube mix' : 'Untitled'
      }

      const track: Track = {
        id: crypto.randomUUID(),
        title,
        artist,
        category,
        url,
        durationSec: null,
        source,
        order: doc.tracks.length,
        playCount: 0,
      }
      scheduleSave(bumpDoc([...doc.tracks, track]))
      return track
    },
    [doc.tracks, scheduleSave],
  )

  const updateTrack = useCallback(
    (id: string, patch: Partial<Omit<Track, 'id' | 'playCount'>>) => {
      const tracks = doc.tracks.map((t) => {
        if (t.id !== id) return t
        const next = updateTrackDetails(t, patch)
        if (patch.category != null) next.category = patch.category.trim()
        if (patch.url) {
          const source = detectSource(patch.url)
          if (!source) throw new Error('Only YouTube and SoundCloud links are supported')
          next.url = normalizeUrl(patch.url)
          next.source = source
        }
        return next
      })
      scheduleSave(bumpDoc(tracks))
    },
    [doc.tracks, scheduleSave],
  )

  const deleteTrack = useCallback(
    (id: string) => {
      const tracks = doc.tracks.filter((t) => t.id !== id)
      if (activeId === id) setActiveId(null)
      setQueueIds((prev) => {
        if (!prev) return prev
        const next = prev.filter((qid) => qid !== id)
        return next.length ? next : null
      })
      scheduleSave(bumpDoc(tracks))
    },
    [activeId, doc.tracks, scheduleSave],
  )

  const applyTrackOrder = useCallback(
    (orderedIds: string[]) => {
      if (orderedIds.length < 2) return
      const current = sortTracks(docRef.current.tracks)
      const wanted = new Set(orderedIds)
      const slots: number[] = []
      current.forEach((t, i) => {
        if (wanted.has(t.id)) slots.push(i)
      })
      if (slots.length !== orderedIds.length) return
      const byId = new Map(current.map((t) => [t.id, t]))
      const next = current.slice()
      for (let i = 0; i < orderedIds.length; i++) {
        const track = byId.get(orderedIds[i])
        if (!track) return
        next[slots[i]] = track
      }
      if (next.every((t, i) => t.id === current[i].id)) return
      // Stamp order before save — bumpDoc sorts by the existing order field.
      scheduleSave(bumpDoc(next.map((t, i) => ({ ...t, order: i }))))
    },
    [scheduleSave],
  )

  const setPlaybackMeta = useCallback(
    (id: string, meta: { title?: string; artist?: string; videoId?: string }) => {
      const current = docRef.current
      const track = current.tracks.find((t) => t.id === id)
      if (!track) return
      const linkedId = track.source === 'youtube' ? extractYouTubeId(track.url) : null
      const playingDifferent = Boolean(meta.videoId && linkedId && meta.videoId !== linkedId)
      const placeholders = new Set(['', 'Untitled', 'YouTube mix', 'YouTube playlist'])
      const title = meta.title?.trim() || ''
      const artist = meta.artist?.trim() || ''
      const nextTitle =
        title && (playingDifferent || placeholders.has(track.title)) ? title : track.title
      const nextArtist =
        artist && (playingDifferent || !track.artist.trim()) ? artist : track.artist
      if (nextTitle === track.title && nextArtist === track.artist) return
      const tracks = current.tracks.map((t) =>
        t.id === id ? { ...t, title: nextTitle, artist: nextArtist } : t,
      )
      scheduleSave(bumpDoc(tracks))
    },
    [scheduleSave],
  )

  const setDurationIfEmpty = useCallback((id: string, durationSec: number) => {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return
    const current = docRef.current
    const track = current.tracks.find((t) => t.id === id)
    if (!track) return
    if (track.durationSec != null && track.durationSec > 0) return
    const tracks = current.tracks.map((t) =>
      t.id === id ? { ...t, durationSec: Math.round(durationSec) } : t,
    )
    scheduleSave(bumpDoc(tracks))
  }, [scheduleSave])

  const exportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = settings.filename || 'qlmusic.json'
    a.click()
    URL.revokeObjectURL(url)
  }, [doc, settings.filename])

  const importJson = useCallback(
    async (file: File) => {
      const text = await file.text()
      const next = parsePlaylistJson(text)
      scheduleSave(next)
      pushToast('Imported', 'Playlist imported from file')
    },
    [pushToast, scheduleSave],
  )

  const saveNow = useCallback(async () => {
    const s = settingsRef.current
    if (!s.pat.trim()) {
      setSyncError('Add your GitHub personal access token in Settings')
      setSettingsOpen(true)
      return
    }
    setSyncing(true)
    setSyncError(null)
    try {
      const ensured = await ensureGist(s, doc)
      if (ensured.gistId !== s.gistId) {
        applySettings(ensured)
      }
      await saveGist(ensured, doc)
      pushToast('Synced', 'Playlist saved to Gist')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Save failed'
      setSyncError(msg)
    } finally {
      setSyncing(false)
    }
  }, [applySettings, doc, pushToast])

  return {
    settings,
    doc,
    tracks: filteredTracks,
    allTracks: sortTracks(doc.tracks),
    categories,
    activeId,
    setActiveId,
    selectTrack,
    activeTrack,
    queueIds,
    queuePosition,
    playAll,
    incrementPlayCount,
    playCategory,
    playNextInQueue,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    syncing,
    syncError,
    setSyncError,
    configured,
    toasts,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
    loadFromGist,
    saveNow,
    addTrack,
    updateTrack,
    deleteTrack,
    applyTrackOrder,
    setDurationIfEmpty,
    setPlaybackMeta,
    exportJson,
    importJson,
    pushToast,
  }
}

export type PlaylistStore = ReturnType<typeof usePlaylistStore>
