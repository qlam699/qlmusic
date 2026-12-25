# qlmusic

Client-only playlist app (YouTube / SoundCloud) synced via GitHub Gist.

Link: https://qlam699.github.io/qlmusic/

## Features

### Music playback
- Play music from YouTube and SoundCloud links.
- **Play All**: Play every track sequentially, sorted by title or play count in either direction.
- **Play Category**: Play tracks belonging to a selected category.
- Automatically advance to the next track when the current track finishes.
- Play, pause, seek, adjust volume, and mute audio.
- Repeat the current track.
- Display playback progress and track duration.
- Keep playback active while navigating the track list.
- Support YouTube videos, playlists, and Mix/Radio links.

### Playlist management
- Add tracks using YouTube or SoundCloud URLs.
- Automatically fetch track titles and artist information when available.
- Edit track titles, artists, categories, and URLs.
- Replace unavailable track links without changing the track ID or play count.
- Track read-only play counts across local cache and Gist sync.
- Delete tracks from the playlist.
- Reorder tracks using drag and drop.
- Organize tracks into categories.
- Search tracks by title, artist, category, or URL.
- Filter tracks by category.
- Paginate large playlists.
- Automatically detect track duration during playback.

### Cloud synchronization
- Store playlists in GitHub Gist.
- Automatically create or reuse a playlist Gist.
- Save playlist changes to GitHub Gist.
- Reload playlists from GitHub Gist.
- Cache playlist data locally.
- Configure GitHub personal access token and Gist filename.
- Export playlists to JSON.
- Import playlists from JSON.

### User interface
- Responsive web interface.
- Inline audio player beneath the selected track.
- Playback controls with waveform seeking.
- Display the current track's position in the playback queue.
- Automatically scroll to the active track.
- Display notifications and synchronization errors.
- Remember volume and repeat preferences locally.

### Deployment
- Built with React, TypeScript, and Vite.
- Client-side application without a dedicated backend.
- Automated GitHub Pages deployment using GitHub Actions.
- Browser-based settings stored in localStorage.

## Develop

```bash
npm install
npm run dev
```

## Production on GitHub Pages

This project is set up for **project Pages** at:

`https://<your-username>.github.io/qlmusic/`

### 1. Push the repo to GitHub

```bash
git remote add origin https://github.com/<your-username>/qlmusic.git
git add .
git commit -m "Prepare GitHub Pages deploy"
git push -u origin master
```

If your repository name is **not** `qlmusic`, edit `base` in [`vite.config.ts`](vite.config.ts) to match:

```ts
base: '/your-repo-name/',
```

### 2. Enable Pages (Actions)

1. Open the repo on GitHub → **Settings** → **Pages**
2. Under **Build and deployment** → **Source**, choose **GitHub Actions**
3. Push to `master`/`main` (or run the **Deploy to GitHub Pages** workflow manually)

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds with Vite and publishes `dist/`.

### 3. Open the site

After the workflow is green:

`https://<your-username>.github.io/qlmusic/`

Settings (PAT / Gist) stay in each visitor’s browser `localStorage` — nothing is stored on GitHub Pages itself.

## Build locally

```bash
npm run build
npm run preview
```
