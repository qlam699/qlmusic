import { useState } from 'react'
import type { Track } from '../types'

interface EditTrackModalProps {
  track: Track
  onClose: () => void
  onSave: (patch: Partial<Omit<Track, 'id'>>) => void
}

export function EditTrackModal({ track, onClose, onSave }: EditTrackModalProps) {
  const [title, setTitle] = useState(track.title)
  const [artist, setArtist] = useState(track.artist)
  const [url, setUrl] = useState(track.url)
  const [error, setError] = useState<string | null>(null)

  function handleSave() {
    setError(null)
    try {
      onSave({
        title: title.trim() || 'Untitled',
        artist: artist.trim(),
        url: url.trim(),
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-labelledby="edit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal__head">
          <h2 id="edit-title">Edit track</h2>
        </div>
        <div className="form-grid form-grid--edit">
          <div className="field">
            <label htmlFor="edit-title-input">Title</label>
            <input id="edit-title-input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="edit-artist">Artist</label>
            <input id="edit-artist" value={artist} onChange={(e) => setArtist(e.target.value)} />
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="edit-url">URL</label>
            <input id="edit-url" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
        </div>
        <p className="note">Length is detected automatically when the track plays.</p>
        {error && <div className="inline-error">{error}</div>}
        <div className="modal__actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={handleSave}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
