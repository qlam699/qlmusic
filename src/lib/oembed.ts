import type { TrackSource } from '../types'

export interface OEmbedResult {
  title: string
  artist: string
}

interface OEmbedResponse {
  title?: string
  author_name?: string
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
  if (!data) return null
  const title = (data.title || '').trim()
  const artist = (data.author_name || '').trim()
  if (!title && !artist) return null
  return { title: title || 'Untitled', artist }
}

export async function fetchOEmbed(
  url: string,
  source: TrackSource,
): Promise<OEmbedResult | null> {
  const primary =
    source === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      : `https://soundcloud.com/oembed?url=${encodeURIComponent(url)}&format=json`

  const first = toResult(await fetchJson(primary))
  if (first) return first

  // Browser CORS often blocks provider oEmbed; noembed is a public CORS-friendly proxy.
  return toResult(
    await fetchJson(`https://noembed.com/embed?url=${encodeURIComponent(url)}`),
  )
}
