import type { GistSettings, PlaylistDocument } from '../types'
import { emptyPlaylist } from './storage'
import { normalizePlayCount } from './playlist'

interface GistResponse {
  id: string
  html_url?: string
  description?: string | null
  files: Record<string, { filename: string; content?: string } | null>
}

function authHeaders(pat: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${pat}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function preferredFilename(settings: Pick<GistSettings, 'filename'>): string {
  return settings.filename.trim() || 'qlmusic.json'
}

function pickFile(
  files: GistResponse['files'],
  preferred: string,
): { filename: string; content: string } | null {
  const preferredFile = files[preferred]
  if (preferredFile?.content != null) {
    return { filename: preferred, content: preferredFile.content }
  }
  const first = Object.values(files).find((f) => f?.content != null)
  if (!first?.content) return null
  return { filename: first.filename, content: first.content }
}

export function parsePlaylistJson(content: string): PlaylistDocument {
  const data = JSON.parse(content) as Partial<PlaylistDocument>
  if (!data || typeof data !== 'object') throw new Error('Invalid playlist JSON')
  const tracks = Array.isArray(data.tracks) ? data.tracks : []
  return {
    version: 1,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    tracks: tracks.map((raw, i) => {
      const t = raw as Partial<PlaylistDocument['tracks'][number]> & Record<string, unknown>
      return {
        id: String(t.id || crypto.randomUUID()),
        title: String(t.title || 'Untitled'),
        artist: String(t.artist || ''),
        category: String(t.category || '').trim(),
        url: String(t.url || ''),
        durationSec:
          t.durationSec == null || t.durationSec === 0 ? null : Number(t.durationSec),
        source: t.source === 'soundcloud' ? 'soundcloud' : 'youtube',
        order: typeof t.order === 'number' ? t.order : i,
        playCount: normalizePlayCount(t.playCount),
      }
    }),
  }
}

const GIST_DESCRIPTION = 'qlmusic playlist'

/** List recent gists and find one that already holds the playlist file. */
export async function findQlmusicGist(
  pat: string,
  filename: string,
): Promise<string | null> {
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    headers: authHeaders(pat.trim()),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Failed to list gists (${res.status}): ${body.slice(0, 200)}`)
  }
  const list = (await res.json()) as GistResponse[]
  const byDescription = list.find((g) => g.description === GIST_DESCRIPTION)
  if (byDescription) return byDescription.id
  const byFile = list.find((g) => Object.keys(g.files || {}).includes(filename))
  return byFile?.id ?? null
}

export async function createGist(
  pat: string,
  filename: string,
  doc: PlaylistDocument,
): Promise<{ id: string; htmlUrl?: string }> {
  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: {
      ...authHeaders(pat.trim()),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [filename]: {
          content: JSON.stringify(doc, null, 2),
        },
      },
    }),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Failed to create gist (${res.status}): ${body.slice(0, 200)}`)
  }
  const data = (await res.json()) as GistResponse
  return { id: data.id, htmlUrl: data.html_url }
}

/** Resolve a gist id: use stored id, else find existing qlmusic gist, else create one. */
export async function ensureGist(
  settings: GistSettings,
  doc: PlaylistDocument,
): Promise<GistSettings> {
  if (!settings.pat.trim()) {
    throw new Error('Personal access token is required')
  }
  const filename = preferredFilename(settings)
  if (settings.gistId.trim()) {
    return { ...settings, filename, gistId: settings.gistId.trim() }
  }

  const found = await findQlmusicGist(settings.pat, filename)
  if (found) {
    return { ...settings, filename, gistId: found }
  }

  const created = await createGist(settings.pat, filename, doc)
  return { ...settings, filename, gistId: created.id }
}

export async function loadGist(
  settings: GistSettings,
): Promise<{ doc: PlaylistDocument; filename: string }> {
  if (!settings.gistId.trim() || !settings.pat.trim()) {
    throw new Error('Personal access token is required')
  }
  const res = await fetch(`https://api.github.com/gists/${settings.gistId.trim()}`, {
    headers: authHeaders(settings.pat.trim()),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Failed to load gist (${res.status}): ${body.slice(0, 200)}`)
  }
  const data = (await res.json()) as GistResponse
  const preferred = preferredFilename(settings)
  const file = pickFile(data.files, preferred)
  if (!file || !file.content.trim()) {
    return { doc: emptyPlaylist(), filename: preferred }
  }
  return { doc: parsePlaylistJson(file.content), filename: file.filename }
}

export async function saveGist(
  settings: GistSettings,
  doc: PlaylistDocument,
): Promise<void> {
  if (!settings.gistId.trim() || !settings.pat.trim()) {
    throw new Error('Personal access token is required')
  }
  const filename = preferredFilename(settings)
  const payload = {
    files: {
      [filename]: {
        content: JSON.stringify(doc, null, 2),
      },
    },
  }
  const res = await fetch(`https://api.github.com/gists/${settings.gistId.trim()}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(settings.pat.trim()),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Failed to save gist (${res.status}): ${body.slice(0, 200)}`)
  }
}

export function gistUrl(gistId: string): string {
  return `https://gist.github.com/${gistId}`
}
