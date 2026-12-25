export type PlayAllSort = 'title-asc' | 'title-desc' | 'plays-desc' | 'plays-asc'

export function normalizePlayCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

export function incrementTrackPlayCount<T extends { id: string; playCount: number }>(
  tracks: T[],
  id: string,
): T[] {
  return tracks.map((track) =>
    track.id === id ? { ...track, playCount: track.playCount + 1 } : track,
  )
}

export function updateTrackDetails<T extends { id: string; playCount: number }>(
  track: T,
  patch: Partial<Omit<T, 'id' | 'playCount'>>,
): T {
  return { ...track, ...patch, id: track.id, playCount: track.playCount }
}

export function sortTracksForPlayback<
  T extends { title: string; playCount: number; order: number },
>(tracks: T[], sort: PlayAllSort): T[] {
  return [...tracks].sort((a, b) => {
    if (sort === 'title-asc') return a.title.localeCompare(b.title) || a.order - b.order
    if (sort === 'title-desc') return b.title.localeCompare(a.title) || a.order - b.order
    if (sort === 'plays-desc') return b.playCount - a.playCount || a.order - b.order
    return a.playCount - b.playCount || a.order - b.order
  })
}
