export type TrackSource = 'youtube' | 'soundcloud'

export interface Track {
  id: string
  title: string
  artist: string
  category: string
  url: string
  durationSec: number | null
  source: TrackSource
  order: number
  playCount: number
}

export interface PlaylistDocument {
  version: 1
  updatedAt: string
  tracks: Track[]
}

export interface GistSettings {
  gistId: string
  pat: string
  filename: string
}

export interface ToastMessage {
  id: string
  label: string
  text: string
}
