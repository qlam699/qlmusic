import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Track } from '../types'
import { extractYouTubeId, extractYouTubePlaylistId, formatDuration } from '../lib/url'
import { WaveformSeek } from './WaveformSeek'

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string
          width?: number | string
          height?: number | string
          playerVars?: Record<string, number | string>
          events?: {
            onReady?: (e: { target: YTPlayer }) => void
            onStateChange?: (e: { data: number; target: YTPlayer }) => void
            onError?: (e: { data: number; target: YTPlayer }) => void
          }
        },
      ) => YTPlayer
      PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; BUFFERING: number }
    }
    onYouTubeIframeAPIReady?: () => void
    SC?: {
      Widget: {
        (iframe: HTMLIFrameElement): SCWidget
        Events: {
          READY: string
          PLAY: string
          PAUSE: string
          FINISH: string
          PLAY_PROGRESS: string
          ERROR: string
        }
      }
    }
  }
}

interface YTPlayer {
  destroy: () => void
  getDuration: () => number
  getCurrentTime: () => number
  playVideo: () => void
  pauseVideo: () => void
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  getPlayerState: () => number
  setVolume: (volume: number) => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  getVideoData: () => { video_id?: string; title?: string; author?: string }
  nextVideo: () => void
  loadPlaylist: (opts: { list: string; listType?: string; index?: number }) => void
}

interface SCWidget {
  bind: (event: string, cb: (data?: { currentPosition?: number }) => void) => void
  getDuration: (cb: (ms: number) => void) => void
  getPosition: (cb: (ms: number) => void) => void
  play: () => void
  pause: () => void
  seekTo: (ms: number) => void
  setVolume: (volume: number) => void
}

const VOLUME_KEY = 'qlmusic.volume'
const REPEAT_KEY = 'qlmusic.repeat'

function loadVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY)
    if (raw == null) return 80
    const n = Number(raw)
    if (!Number.isFinite(n)) return 80
    return Math.max(0, Math.min(100, Math.round(n)))
  } catch {
    return 80
  }
}

function saveVolume(volume: number) {
  localStorage.setItem(VOLUME_KEY, String(volume))
}

function loadRepeat(): boolean {
  try {
    return localStorage.getItem(REPEAT_KEY) === '1'
  } catch {
    return false
  }
}

function saveRepeat(repeat: boolean) {
  localStorage.setItem(REPEAT_KEY, repeat ? '1' : '0')
}

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve()
  return new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve()
    }
    if (!document.querySelector('script[data-yt-api]')) {
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.dataset.ytApi = '1'
      document.head.appendChild(s)
    }
  })
}

function loadSoundCloudApi(): Promise<void> {
  if (window.SC?.Widget) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-sc-api]') as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('SoundCloud API failed')))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://w.soundcloud.com/player/api.js'
    s.dataset.scApi = '1'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('SoundCloud API failed'))
    document.head.appendChild(s)
  })
}

interface PlaybackContextValue {
  track: Track
  ready: boolean
  playing: boolean
  current: number
  duration: number
  volume: number
  muted: boolean
  repeat: boolean
  playbackError: string | null
  togglePlay: () => void
  seek: (ratio: number) => void
  changeVolume: (next: number) => void
  toggleMute: () => void
  toggleRepeat: () => void
}

const PlaybackContext = createContext<PlaybackContextValue | null>(null)

export function usePlayback() {
  const ctx = useContext(PlaybackContext)
  if (!ctx) throw new Error('usePlayback must be used within PlaybackProvider')
  return ctx
}

interface PlaybackProviderProps {
  track: Track
  onDuration: (trackId: string, durationSec: number) => void
  onMetadata?: (trackId: string, meta: { title?: string; artist?: string; videoId?: string }) => void
  onEnded?: () => void
  onPlaybackStart?: (trackId: string) => void
  children: ReactNode
}

/** Keeps the audio engine mounted while the track is active — UI can move freely. */
export function PlaybackProvider({
  track,
  onDuration,
  onMetadata,
  onEnded,
  onPlaybackStart,
  children,
}: PlaybackProviderProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const ytRef = useRef<YTPlayer | null>(null)
  const scRef = useRef<SCWidget | null>(null)
  const reportedRef = useRef<string | null>(null)
  const tickRef = useRef<number | null>(null)
  const autoPlayedRef = useRef(false)
  const onDurationRef = useRef(onDuration)
  const onMetadataRef = useRef(onMetadata)
  const onEndedRef = useRef(onEnded)
  const onPlaybackStartRef = useRef(onPlaybackStart)
  const wasPlayingRef = useRef(false)

  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [volume, setVolume] = useState(loadVolume)
  const [muted, setMuted] = useState(false)
  const [repeat, setRepeat] = useState(loadRepeat)
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const volumeRef = useRef(volume)
  const repeatRef = useRef(repeat)
  const [duration, setDuration] = useState(
    () => (track.durationSec && track.durationSec > 0 ? track.durationSec : 0),
  )

  useEffect(() => {
    onDurationRef.current = onDuration
  }, [onDuration])

  useEffect(() => {
    onMetadataRef.current = onMetadata
  }, [onMetadata])

  useEffect(() => {
    onEndedRef.current = onEnded
  }, [onEnded])

  useEffect(() => {
    onPlaybackStartRef.current = onPlaybackStart
  }, [onPlaybackStart])

  useEffect(() => {
    volumeRef.current = volume
  }, [volume])

  useEffect(() => {
    repeatRef.current = repeat
  }, [repeat])

  const applyVolume = useCallback(
    (next: number, isMuted = false) => {
      const level = isMuted ? 0 : Math.max(0, Math.min(100, Math.round(next)))
      if (track.source === 'youtube') {
        const player = ytRef.current
        if (!player) return
        player.setVolume(level)
        if (isMuted || level === 0) player.mute()
        else player.unMute()
        return
      }
      scRef.current?.setVolume(level)
    },
    [track.source],
  )

  const stopTick = useCallback(() => {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current)
      tickRef.current = null
    }
  }, [])

  const startYtTick = useCallback(() => {
    stopTick()
    tickRef.current = window.setInterval(() => {
      const player = ytRef.current
      if (!player) return
      setCurrent(player.getCurrentTime() || 0)
      const d = player.getDuration() || 0
      if (d > 0) setDuration(d)
    }, 250)
  }, [stopTick])

  useEffect(() => {
    let cancelled = false
    autoPlayedRef.current = false
    wasPlayingRef.current = false
    setReady(false)
    setPlaying(false)
    setPlaybackError(null)
    setCurrent(0)
    setDuration(track.durationSec && track.durationSec > 0 ? track.durationSec : 0)

    if (track.source === 'youtube') {
      const videoId = extractYouTubeId(track.url)
      const playlistId = extractYouTubePlaylistId(track.url)
      const mountEl = mountRef.current
      if ((!videoId && !playlistId) || !mountEl) return

      void loadYouTubeApi().then(() => {
        if (cancelled || !mountEl || !window.YT) return
        mountEl.innerHTML = ''
        const host = document.createElement('div')
        mountEl.appendChild(host)
        let recoveries = 0
        const playerVars: Record<string, number | string> = {
          enablejsapi: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          fs: 0,
          disablekb: 1,
        }
        // Play individual videos independently of YouTube's suggested playlist.
        // Playlist-only links still need their embedded list to play.
        if (playlistId && !videoId) {
          playerVars.list = playlistId
          playerVars.listType = 'playlist'
        }
        const notePlayingVideo = (player: YTPlayer) => {
          try {
            const data = player.getVideoData()
            const title = data?.title?.trim()
            if (!title) return
            onMetadataRef.current?.(track.id, {
              title,
              artist: data.author?.trim() || '',
              videoId: data.video_id,
            })
          } catch {
            // Player may not expose video data until playback actually starts.
          }
        }
        ytRef.current = new window.YT.Player(host, {
          ...(videoId ? { videoId } : {}),
          width: 1,
          height: 1,
          playerVars,
          events: {
            onReady: (e) => {
              if (cancelled) return
              const d = e.target.getDuration()
              if (d > 0) {
                setDuration(d)
                if (reportedRef.current !== track.id) {
                  reportedRef.current = track.id
                  onDurationRef.current(track.id, d)
                }
              }
              e.target.setVolume(volumeRef.current)
              e.target.unMute()
              setReady(true)
              setPlaybackError(null)
            },
            onError: (e) => {
              if (cancelled) return
              const blocked = e.data === 100 || e.data === 101 || e.data === 150 || e.data === 153
              // Seed videos on Mix/Radio links are often embed-blocked. nextVideo() is a
              // no-op until a playlist is loaded, so jump via loadPlaylist from index 1+.
              if (playlistId && blocked && recoveries < 5) {
                recoveries += 1
                setPlaybackError(null)
                e.target.loadPlaylist({
                  list: playlistId,
                  listType: 'playlist',
                  index: recoveries,
                })
                e.target.playVideo()
                return
              }
              setPlaying(false)
              wasPlayingRef.current = false
              setReady(true)
              setPlaybackError(
                e.data === 100
                  ? 'This video could not be found (404). Replace its URL or edit its metadata.'
                  : playlistId
                  ? 'This mix can’t be played here'
                  : 'This video can’t be played here',
              )
            },
            onStateChange: (e) => {
              if (cancelled || !window.YT) return
              const state = e.data
              const d = e.target.getDuration()
              if (d > 0) {
                setDuration(d)
                if (reportedRef.current !== track.id) {
                  reportedRef.current = track.id
                  onDurationRef.current(track.id, d)
                }
              }
              if (state === window.YT.PlayerState.PLAYING) {
                if (!wasPlayingRef.current) onPlaybackStartRef.current?.(track.id)
                wasPlayingRef.current = true
                setPlaying(true)
                setPlaybackError(null)
                startYtTick()
                notePlayingVideo(e.target)
              } else if (state === window.YT.PlayerState.PAUSED) {
                wasPlayingRef.current = false
                setPlaying(false)
                stopTick()
                setCurrent(e.target.getCurrentTime() || 0)
              } else if (state === window.YT.PlayerState.ENDED) {
                wasPlayingRef.current = false
                stopTick()
                setCurrent(0)
                if (repeatRef.current) {
                  e.target.seekTo(0, true)
                  e.target.playVideo()
                  return
                }
                setPlaying(false)
                onEndedRef.current?.()
              }
            },
          },
        })
      })

      return () => {
        cancelled = true
        stopTick()
        ytRef.current?.destroy()
        ytRef.current = null
        mountEl.innerHTML = ''
      }
    }

    const iframe = iframeRef.current
    if (!iframe) return

    void loadSoundCloudApi()
      .then(() => {
        if (cancelled || !window.SC || !iframeRef.current) return
        const widget = window.SC.Widget(iframeRef.current)
        scRef.current = widget
        widget.bind(window.SC.Widget.Events.READY, () => {
          if (cancelled) return
          widget.setVolume(volumeRef.current)
          widget.getDuration((ms) => {
            if (cancelled) return
            const sec = ms / 1000
            if (sec > 0) {
              setDuration(sec)
              if (reportedRef.current !== track.id) {
                reportedRef.current = track.id
                onDurationRef.current(track.id, sec)
              }
            }
          })
          setReady(true)
        })
        widget.bind(window.SC.Widget.Events.PLAY, () => {
          if (cancelled) return
          if (!wasPlayingRef.current) onPlaybackStartRef.current?.(track.id)
          wasPlayingRef.current = true
          setPlaying(true)
        })
        widget.bind(window.SC.Widget.Events.PAUSE, () => {
          if (cancelled) return
          wasPlayingRef.current = false
          setPlaying(false)
        })
        widget.bind(window.SC.Widget.Events.FINISH, () => {
          if (cancelled) return
          wasPlayingRef.current = false
          setCurrent(0)
          if (repeatRef.current) {
            widget.seekTo(0)
            widget.play()
            return
          }
          setPlaying(false)
          onEndedRef.current?.()
        })
        widget.bind(window.SC.Widget.Events.PLAY_PROGRESS, (data) => {
          if (cancelled || data?.currentPosition == null) return
          setCurrent(data.currentPosition / 1000)
        })
        widget.bind(window.SC.Widget.Events.ERROR, () => {
          if (!cancelled) {
            setPlaybackError(
              'This SoundCloud track could not be played. Replace its URL or edit its metadata.',
            )
          }
        })
      })
      .catch(() => {
        if (!cancelled) {
          setReady(true)
          setPlaybackError('The SoundCloud player could not be loaded. Check the URL or edit the track.')
        }
      })

    return () => {
      cancelled = true
      scRef.current = null
    }
  }, [track.id, track.url, track.source, startYtTick, stopTick])

  const play = useCallback(() => {
    if (track.source === 'youtube') {
      ytRef.current?.playVideo()
      return
    }
    scRef.current?.play()
  }, [track.source])

  useEffect(() => {
    if (!ready || autoPlayedRef.current) return
    autoPlayedRef.current = true
    play()
  }, [ready, play])

  const togglePlay = useCallback(() => {
    if (!ready) return
    if (track.source === 'youtube') {
      const player = ytRef.current
      if (!player || !window.YT) return
      if (playing) player.pauseVideo()
      else player.playVideo()
      return
    }
    const widget = scRef.current
    if (!widget) return
    if (playing) widget.pause()
    else widget.play()
  }, [ready, playing, track.source])

  const seek = useCallback(
    (ratio: number) => {
      if (!ready || duration <= 0) return
      const next = Math.max(0, Math.min(duration, ratio * duration))
      setCurrent(next)
      if (track.source === 'youtube') {
        ytRef.current?.seekTo(next, true)
      } else {
        scRef.current?.seekTo(next * 1000)
      }
    },
    [ready, duration, track.source],
  )

  const changeVolume = useCallback(
    (next: number) => {
      const level = Math.max(0, Math.min(100, Math.round(next)))
      setVolume(level)
      saveVolume(level)
      if (level > 0) setMuted(false)
      applyVolume(level, level === 0)
    },
    [applyVolume],
  )

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const nextMuted = !prev
      applyVolume(volume, nextMuted)
      return nextMuted
    })
  }, [applyVolume, volume])

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next = !prev
      saveRepeat(next)
      return next
    })
  }, [])

  useEffect(() => {
    if (!ready) return
    applyVolume(volume, muted)
  }, [ready, volume, muted, applyVolume])

  const value = useMemo<PlaybackContextValue>(
    () => ({
      track,
      ready,
      playing,
      current,
      duration,
      volume,
      muted,
      repeat,
      playbackError,
      togglePlay,
      seek,
      changeVolume,
      toggleMute,
      toggleRepeat,
    }),
    [
      track,
      ready,
      playing,
      current,
      duration,
      volume,
      muted,
      repeat,
      playbackError,
      togglePlay,
      seek,
      changeVolume,
      toggleMute,
      toggleRepeat,
    ],
  )

  return (
    <PlaybackContext.Provider value={value}>
      <div className="player-engine" aria-hidden="true">
        <div ref={mountRef} className="yt-host" />
        {track.source === 'soundcloud' && (
          <iframe
            ref={iframeRef}
            title=""
            tabIndex={-1}
            allow="autoplay"
            src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(track.url)}&auto_play=false&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false&visual=false&show_artwork=false`}
          />
        )}
      </div>
      {children}
    </PlaybackContext.Provider>
  )
}

/** Visual controls only — safe to mount/unmount without stopping audio. */
export function PlayerControls({ onEdit }: { onEdit?: () => void }) {
  const {
    track,
    ready,
    playing,
    current,
    duration,
    volume,
    muted,
    repeat,
    playbackError,
    togglePlay,
    seek,
    changeVolume,
    toggleMute,
    toggleRepeat,
  } = usePlayback()

  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0
  const volumeDisplay = muted ? 0 : volume

  return (
    <div className="inline-player" onClick={(e) => e.stopPropagation()}>
      <div className="inline-player__head">
        <span className="eyebrow">Now playing</span>
        <span className="muted">{track.source}</span>
      </div>
      {playbackError && (
        <div className="inline-error">
          {playbackError}{' '}
          {onEdit && (
            <button type="button" className="btn ghost" onClick={onEdit}>
              Edit track
            </button>
          )}
        </div>
      )}

      <div className="audio-player__row audio-player__row--controls">
        <button
          type="button"
          className="btn primary audio-play"
          onClick={togglePlay}
          disabled={!ready}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? 'Pause' : 'Play'}
        </button>

        <button
          type="button"
          className={`btn ghost audio-repeat${repeat ? ' active' : ''}`}
          onClick={toggleRepeat}
          aria-pressed={repeat}
          aria-label={repeat ? 'Disable repeat' : 'Repeat this track'}
          title={repeat ? 'Repeat on — track will loop' : 'Repeat off'}
        >
          Repeat
        </button>

        <div className="audio-scrub">
          <WaveformSeek
            trackId={track.id}
            progress={progress}
            playing={playing}
            disabled={!ready || duration <= 0}
            onSeek={seek}
          />
          <div className="audio-times">
            <span>{formatDuration(current || null)}</span>
            <span>{formatDuration(duration || track.durationSec)}</span>
          </div>
        </div>

        <div className="volume-control">
          <button
            type="button"
            className="btn ghost volume-mute"
            onClick={toggleMute}
            disabled={!ready}
            aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
            title={muted || volume === 0 ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? 'Muted' : 'Vol'}
          </button>
          <input
            type="range"
            className="volume-range"
            min={0}
            max={100}
            step={1}
            value={volumeDisplay}
            disabled={!ready}
            aria-label="Volume"
            onChange={(e) => changeVolume(Number(e.target.value))}
          />
        </div>
      </div>
    </div>
  )
}
