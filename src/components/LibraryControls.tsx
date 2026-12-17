import { useState, type FormEvent } from 'react'
import { detectSource } from '../lib/url'
import { fetchOEmbed } from '../lib/oembed'

interface LibraryControlsProps {
  search: string
  onSearchChange: (value: string) => void
  categoryFilter: string
  onCategoryFilterChange: (value: string) => void
  categories: string[]
  matchCount: number
  onAdd: (input: {
    url: string
    title?: string
    artist?: string
    category?: string
  }) => Promise<unknown>
}

export function LibraryControls({
  search,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  categories,
  matchCount,
  onAdd,
}: LibraryControlsProps) {
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [category, setCategory] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [metaHint, setMetaHint] = useState<string | null>(null)

  async function lookupMeta(nextUrl: string) {
    const source = detectSource(nextUrl)
    if (!source) {
      setMetaHint(null)
      return
    }
    setMetaHint('Fetching metadata…')
    const meta = await fetchOEmbed(nextUrl, source)
    if (meta) {
      setTitle((t) => t || meta.title)
      setArtist((a) => a || meta.artist)
      setMetaHint('Metadata filled')
    } else {
      setMetaHint('Enter title / artist manually')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!detectSource(url)) {
      setError('Only YouTube and SoundCloud links are supported')
      return
    }
    setBusy(true)
    try {
      await onAdd({
        url,
        title: title || undefined,
        artist: artist || undefined,
        category: category || undefined,
      })
      setUrl('')
      setTitle('')
      setArtist('')
      setCategory('')
      setMetaHint(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add track')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel panel--enter library-controls">
      <form onSubmit={handleSubmit} className="library-controls__row">
        <div className="field library-controls__search">
          <label htmlFor="search">
            Search (
            <span className="muted library-controls__count" title={`${matchCount} tracks`}>
              {matchCount}
            </span>
            )
          </label>
          <input
            id="search"
            type="search"
            placeholder="Search…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <div className="field library-controls__filter">
          <label htmlFor="category-filter">Category</label>
          <select
            id="category-filter"
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
          >
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="library-controls__divider" aria-hidden="true" />
        <div className="field library-controls__url">
          <label htmlFor="add-url">URL</label>
          <input
            id="add-url"
            type="url"
            required
            placeholder="YouTube / SoundCloud URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => {
              if (url.trim()) void lookupMeta(url.trim())
            }}
          />
        </div>
        <div className="field library-controls__title">
          <label htmlFor="add-title">Title</label>
          <input
            id="add-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
          />
        </div>
        <div className="field library-controls__artist">
          <label htmlFor="add-artist">Artist</label>
          <input
            id="add-artist"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="Artist"
          />
        </div>
        <div className="field library-controls__category">
          <label htmlFor="add-category">Category</label>
          <input
            id="add-category"
            list="add-category-options"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
          />
          <datalist id="add-category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <button type="submit" className="btn primary library-controls__add-btn" disabled={busy}>
          {busy ? '…' : 'Add'}
        </button>
      </form>

      {(metaHint || error) && (
        <div className="library-controls__status">
          {error ? (
            <p className="inline-error">{error}</p>
          ) : (
            <p className="note">{metaHint}</p>
          )}
        </div>
      )}
    </section>
  )
}
