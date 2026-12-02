import { LibraryControls } from './components/LibraryControls'
import { SettingsModal } from './components/SettingsModal'
import { ToastStack } from './components/Toast'
import { Toolbar } from './components/Toolbar'
import { TrackTable } from './components/TrackTable'
import { usePlaylistStore } from './store/playlist'

export default function App() {
  const store = usePlaylistStore()

  function handleSelectTrack(id: string) {
    // Toggle: click again to close player under the row
    if (store.activeId === id) {
      store.setActiveId(null)
      return
    }
    store.setActiveId(id)
  }

  return (
    <div className="app app--enter">
      <Toolbar
        syncing={store.syncing}
        onSync={() => void store.loadFromGist()}
        onSave={() => void store.saveNow()}
        onSettings={() => store.setSettingsOpen(true)}
      />

      {store.syncError && (
        <div className="sync-banner" role="alert">
          {store.syncError}
        </div>
      )}

      {!store.configured && (
        <div className="setup-hint">
          Add a GitHub personal access token — qlmusic will create or reuse your playlist Gist.{' '}
          <button type="button" className="btn primary" onClick={() => store.setSettingsOpen(true)}>
            Open Settings
          </button>
        </div>
      )}

      <div className="app__secondary">
        <LibraryControls
          search={store.search}
          onSearchChange={store.setSearch}
          matchCount={store.tracks.length}
          onAdd={store.addTrack}
        />
        <TrackTable
          tracks={store.tracks}
          search={store.search}
          activeTrack={store.activeTrack}
          hasLibraryTracks={store.allTracks.length > 0}
          onSelect={handleSelectTrack}
          onDelete={store.deleteTrack}
          onReorder={store.applyTrackOrder}
          onUpdate={store.updateTrack}
          onDuration={store.setDurationIfEmpty}
        />
      </div>

      <footer className="footer">
        qlmusic · playlist synced via GitHub Gist
      </footer>

      {store.settingsOpen && (
        <SettingsModal
          settings={store.settings}
          onClose={() => store.setSettingsOpen(false)}
          onSave={(s) => store.updateSettings(s, true)}
          onExport={store.exportJson}
          onImport={store.importJson}
        />
      )}

      <ToastStack toasts={store.toasts} />
    </div>
  )
}
