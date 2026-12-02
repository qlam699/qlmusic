import { useMemo, useRef, type CSSProperties } from 'react'

interface WaveformSeekProps {
  trackId: string
  progress: number
  playing?: boolean
  disabled?: boolean
  onSeek: (ratio: number) => void
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deterministic fake waveform bars — real PCM isn't available from YT/SC embeds. */
function buildBars(trackId: string, count: number): number[] {
  const rand = mulberry32(hashSeed(trackId))
  const bars: number[] = []
  let prev = 0.35
  for (let i = 0; i < count; i++) {
    const envelope = 0.25 + 0.75 * Math.sin((i / count) * Math.PI)
    const next = Math.min(1, Math.max(0.08, prev * 0.55 + rand() * 0.7))
    prev = next
    bars.push(0.12 + next * envelope * 0.88)
  }
  return bars
}

export function WaveformSeek({ trackId, progress, playing, disabled, onSeek }: WaveformSeekProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const bars = useMemo(() => buildBars(trackId, 96), [trackId])
  const playedRatio = Math.max(0, Math.min(1, progress / 100))

  function ratioFromClientX(clientX: number): number {
    const el = rootRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return 0
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }

  function seekAt(clientX: number) {
    if (disabled) return
    onSeek(ratioFromClientX(clientX))
  }

  return (
    <div
      ref={rootRef}
      className={`waveform${disabled ? ' is-disabled' : ''}${playing ? ' is-playing' : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      aria-disabled={disabled || undefined}
      onPointerDown={(e) => {
        if (disabled) return
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        seekAt(e.clientX)
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return
        seekAt(e.clientX)
      }}
      onPointerUp={() => {
        dragging.current = false
      }}
      onPointerCancel={() => {
        dragging.current = false
      }}
      onKeyDown={(e) => {
        if (disabled) return
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          onSeek(Math.max(0, playedRatio - 0.02))
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          onSeek(Math.min(1, playedRatio + 0.02))
        } else if (e.key === 'Home') {
          e.preventDefault()
          onSeek(0)
        } else if (e.key === 'End') {
          e.preventDefault()
          onSeek(1)
        }
      }}
    >
      <div className="waveform__bars" aria-hidden="true">
        {bars.map((h, i) => {
          const barRatio = (i + 0.5) / bars.length
          const played = barRatio <= playedRatio
          return (
            <span
              key={i}
              className={`waveform__bar${played ? ' is-played' : ''}`}
              style={{ height: `${h * 100}%`, '--b': i % 8 } as CSSProperties}
            />
          )
        })}
      </div>
      <div
        className="waveform__playhead"
        style={{ left: `${playedRatio * 100}%` }}
        aria-hidden="true"
      />
    </div>
  )
}
