interface ToolbarProps {
  syncing: boolean
  onSync: () => void
  onSave: () => void
  onSettings: () => void
}

export function Toolbar({ syncing, onSync, onSave, onSettings }: ToolbarProps) {
  return (
    <header className="toolbar">
      <div className="brand">
        <div className="brand__mark">qlmusic</div>
        <div className="brand__name">Gist playlist player</div>
      </div>
      <div className="header-actions">
        <button type="button" className="btn ghost" onClick={onSync} disabled={syncing}>
          {syncing ? 'Syncing…' : 'Reload'}
        </button>
        <button type="button" className="btn" onClick={onSave} disabled={syncing}>
          Save
        </button>
        <button
          type="button"
          className="btn settings-btn"
          onClick={onSettings}
          aria-label="Settings"
        >
          ⚙<span className="btn-label"> Settings</span>
        </button>
      </div>
    </header>
  )
}
