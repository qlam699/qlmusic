# qlmusic

Client-only playlist app (YouTube / SoundCloud) synced via GitHub Gist.

Link: https://qlam699.github.io/qlmusic/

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
