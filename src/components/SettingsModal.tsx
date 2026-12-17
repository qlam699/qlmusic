import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { gistUrl } from '../lib/gist'
import type { GistSettings } from '../types'

interface SettingsModalProps {
  settings: GistSettings
  onClose: () => void
  onSave: (settings: GistSettings) => Promise<void>
  onExport: () => void
  onImport: (file: File) => Promise<void>
}

export function SettingsModal({
  settings,
  onClose,
  onSave,
  onExport,
  onImport,
}: SettingsModalProps) {
  const [pat, setPat] = useState(settings.pat)
  const [filename, setFilename] = useState(settings.filename || 'qlmusic.json')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleSave() {
    setBusy(true)
    setError(null)
    try {
      await onSave({
        gistId: settings.gistId,
        pat: pat.trim(),
        filename: filename.trim() || 'qlmusic.json',
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save settings')
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal modal--wide"
        role="dialog"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal__head">
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="btn ghost" style={{ marginLeft: 'auto' }} onClick={onClose}>
            Close
          </button>
        </div>

        <p className="note">
          Paste a GitHub personal access token with the <code>gist</code> scope. qlmusic will find
          or create a secret Gist for your playlist — you do not need a Gist ID.
          The token stays in this browser&apos;s localStorage and is sent only to api.github.com.
        </p>

        <div className="settings-section">
          <div className="field">
            <label htmlFor="pat">Personal access token</label>
            <input
              id="pat"
              type="password"
              value={pat}
              onChange={(e) => setPat(e.target.value)}
              placeholder="ghp_… or github_pat_…"
              autoComplete="off"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="filename">Gist filename</label>
            <input
              id="filename"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="qlmusic.json"
            />
          </div>
          {settings.gistId ? (
            <div className="field">
              <span className="label">Connected Gist</span>
              <p className="note">
                <a href={gistUrl(settings.gistId)} target="_blank" rel="noreferrer">
                  {settings.gistId}
                </a>
              </p>
            </div>
          ) : (
            <p className="note">No Gist yet — one will be created when you connect.</p>
          )}
        </div>

        <div className="settings-section">
          <span className="label">Backup</span>
          <div className="row">
            <button type="button" className="btn" onClick={onExport}>
              Export JSON
            </button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              Import JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void onImport(file)
                e.target.value = ''
              }}
            />
          </div>
        </div>

        {error && <div className="inline-error">{error}</div>}

        <div className="modal__actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !pat.trim()}
            onClick={() => void handleSave()}
          >
            {busy ? 'Connecting…' : 'Save & connect'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
