import type { GistSettings, PlaylistDocument } from '../types'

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
    return JSON.parse(raw) as PlaylistDocument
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
