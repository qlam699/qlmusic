import type { TrackSource } from '../types'

export function detectSource(url: string): TrackSource | null {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be'
    ) {
      return 'youtube'
    }
    if (host === 'soundcloud.com' || host === 'm.soundcloud.com' || host === 'on.soundcloud.com') {
      return 'soundcloud'
    }
    return null
  } catch {
    return null
  }
}

export function normalizeUrl(url: string): string {
  return url.trim()
}

function youtubeHost(url: string): URL | null {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'youtu.be' || host.endsWith('youtube.com')) return u
    return null
  } catch {
    return null
  }
}

export function extractYouTubeId(url: string): string | null {
  const u = youtubeHost(url)
  if (!u) return null
  const host = u.hostname.replace(/^www\./, '').toLowerCase()
  if (host === 'youtu.be') {
    return u.pathname.slice(1).split('/')[0] || null
  }
  if (u.pathname === '/watch') return u.searchParams.get('v')
  const shorts = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)
  if (shorts) return shorts[1]
  return null
}

/** Playlist or mix id (`list=`), including radio mixes such as `RDxxxx`. */
export function extractYouTubePlaylistId(url: string): string | null {
  const u = youtubeHost(url)
  if (!u) return null
  const list = u.searchParams.get('list')?.trim()
  return list || null
}

/** Watch URL without playlist params, so oEmbed can resolve the video itself. */
export function canonicalYouTubeWatchUrl(url: string): string | null {
  const id = extractYouTubeId(url)
  if (!id) return null
  return `https://www.youtube.com/watch?v=${id}`
}

export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return '—'
  const s = Math.round(sec)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r.toString().padStart(2, '0')}`
}

export function parseDurationInput(value: string): number | null {
  const v = value.trim()
  if (!v) return null
  if (/^\d+:\d{1,2}$/.test(v)) {
    const [m, s] = v.split(':').map(Number)
    if (!Number.isFinite(m) || !Number.isFinite(s)) return null
    return m * 60 + s
  }
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n)
}
