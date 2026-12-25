import type { GistSettings, PlaylistDocument } from '../types'
import { normalizePlayCount } from './playlist'

const SETTINGS_KEY = 'qlmusic.settings'
const CACHE_KEY = 'qlmusic.playlist'

const defaultSettings: GistSettings = {
  gistId: '',
  pat: '',
  filename: 'qlmusic.json',
}

export function loadSettings(): GistSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...defaultSettings }
    const parsed = JSON.parse(raw) as Partial<GistSettings>
    return {
      gistId: parsed.gistId ?? '',
      pat: parsed.pat ?? '',
      filename: parsed.filename?.trim() || 'qlmusic.json',
    }
  } catch {
    return { ...defaultSettings }
  }
}

export function saveSettings(settings: GistSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadPlaylistCache(): PlaylistDocument | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlaylistDocument
    return {
      ...parsed,
      tracks: (parsed.tracks ?? []).map((t, i) => ({
        ...t,
        id: t.id || crypto.randomUUID(),
        title: t.title || 'Untitled',
        artist: t.artist || '',
        category: (t.category ?? '').trim(),
        url: t.url || '',
        durationSec: t.durationSec ?? null,
        source: t.source === 'soundcloud' ? 'soundcloud' : 'youtube',
        order: typeof t.order === 'number' ? t.order : i,
        playCount: normalizePlayCount(t.playCount),
      })),
    }
  } catch {
    return null
  }
}

export function savePlaylistCache(doc: PlaylistDocument): void {
  localStorage.setItem(CACHE_KEY, JSON.stringify(doc))
}

export function emptyPlaylist(): PlaylistDocument {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    tracks: [],
  }
}
