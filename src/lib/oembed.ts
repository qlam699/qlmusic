import type { TrackSource } from '../types'
import { canonicalYouTubeWatchUrl, extractYouTubePlaylistId } from './url'

export interface OEmbedResult {
  title: string
  artist: string
}

interface OEmbedResponse {
  title?: string
  author_name?: string
  error?: string
}

async function fetchJson(url: string): Promise<OEmbedResponse | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    return (await res.json()) as OEmbedResponse
  } catch {
    return null
  }
}

function toResult(data: OEmbedResponse | null): OEmbedResult | null {
  if (!data || data.error) return null
  const title = (data.title || '').trim()
  const artist = (data.author_name || '').trim()
  if (!title && !artist) return null
  return { title: title || 'Untitled', artist }
}

/** Channel line sits just above the "123K subscribers" line in the reader text. */
function artistFromReaderText(text: string): string {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
  const sub = lines.findIndex((line) => /\d[\d.]*[KMB]?\s+subscribers/i.test(line))
  if (sub <= 0) return ''
  for (let i = sub - 1; i >= 0 && i >= sub - 3; i--) {
    const name = lines[i]
    if (!name || name.length > 80) continue
    if (/^(AI|Sign in|Subscribe)$/i.test(name)) continue
    return name
  }
  return ''
}

/**
 * Reads the public watch page. Works for videos YouTube refuses to describe
 * via oEmbed (HTTP 401), including mix links.
 */
async function fetchYouTubeReader(pageUrl: string): Promise<OEmbedResult | null> {
  try {
    const res = await fetch(`https://r.jina.ai/${pageUrl}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { data?: { title?: string; text?: string } }
    const title = data.data?.title?.trim() || ''
    if (!title || title.toLowerCase() === 'youtube') return null
    return { title, artist: artistFromReaderText(data.data?.text || '') }
  } catch {
    return null
  }
}

export async function fetchOEmbed(
  url: string,
  source: TrackSource,
): Promise<OEmbedResult | null> {
  const target =
    source === 'youtube' ? canonicalYouTubeWatchUrl(url) || url : url

  if (source === 'youtube') {
    // Mix pages 401 on oEmbed. Skip that call and read the watch page instead.
    if (!extractYouTubePlaylistId(url)) {
      const embed = toResult(
        await fetchJson(`https://noembed.com/embed?url=${encodeURIComponent(target)}`),
      )
      if (embed) return embed
    }
    return fetchYouTubeReader(target)
  }

  const direct = toResult(
    await fetchJson(
      `https://soundcloud.com/oembed?url=${encodeURIComponent(target)}&format=json`,
    ),
  )
  if (direct) return direct
  return toResult(
    await fetchJson(`https://noembed.com/embed?url=${encodeURIComponent(target)}`),
  )
}
