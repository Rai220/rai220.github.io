# Konstantin Krestnikov · [krestnikov.org](https://krestnikov.org/)

Bilingual portfolio with [Russian](https://krestnikov.org/) and [English](https://krestnikov.org/en/) pages. The static HTML contains the full profile, projects and research. A small native JavaScript bundle adds interactive scenes, navigation and filters. Vite handles assets and local development. Express serves the site and its API.

[Desktop preview](docs/desktop.jpg) · [Mobile preview](docs/mobile.jpg)

## Run locally

Use Node.js 20.19+ and npm. No database, tokens or other services are required.

```sh
npm ci
npm run dev
```

Open [localhost:5000](http://localhost:5000/). Set `PORT` to change the port.

## Verify and deploy

```sh
npm run check
npm run build
npm test
npm start
```

The tests read the generated HTML and JSON, so build first. GitHub Actions runs the checks and deploys `dist/public` to GitHub Pages on pushes to `master`. The Express bundle in `dist/index.js` is for local production previews or standalone hosting.

## Update the site

- Edit `shared/portfolio.ts` for project, publication, media and API data. Translation pairs are ordered Russian, then English. Keep IDs stable and newest posts first.
- Edit `client/page.ts` for localized copy, links and metadata. The HTML shell is in `client/index.html`, with styles in `client/src/style.css`. The dev server and production build use the same page function.
- The 1200 × 630 sharing cards are `client/public/horizon-ru.jpg` and `client/public/horizon-en.jpg`. Analytics loads on the production domain after page load.
- `scripts/prerender.ts` creates the public pages and keeps the previously shared `/demo/` and `/demo/en/` links functional. Both demo routes are marked noindex, link to the canonical URLs and omit analytics.
- The API exposes `projects`, `articles`, `posts`, `videos`, `skills` and `stats`. Express serves e.g. `/api/projects?lang=en`. Both deployments support `/api/projects.json` and `/api/projects.en.json`.
- The former simulated GitHub activity feed and unmaintained star and view counts were removed. Use the linked repositories and media pages for live figures.

## Editorial references

- [NeurIPS 2026 poster](https://neurips.cc/virtual/2026/poster/151250), [revised paper](https://arxiv.org/abs/2603.11749) and [author’s announcement](https://t.me/robofuture/173)
- [GigaChat 4 responsibilities](https://t.me/robofuture/187) and [team report](https://github.com/salute-developers/gigachat4)
- [Agent workflow](https://t.me/robofuture/184) and [3D design experiments](https://t.me/robofuture/189)

## Interactive scenes

Drag the canvas or use arrow keys to rotate. Home resets the angle. The expand button opens a particle studio with a color selector, speed slider and frame rate display. Escape returns to the profile. The renderer uses typed arrays, an eighth-resolution glow layer and a single animation loop that stops when the canvas is offscreen. Reduced motion starts the scene paused.

The opening scene layers live particles over a ray-traced accretion disk. The particle renderer shares the disk's inclination, angle and scale. The browser uses a table of angular corrections to project the orbits. The background stars are redrawn only on resize. The italic Cormorant Garamond subsets in `client/public/assets/` ship with their SIL Open Font License.

The regular build copies the precomputed WebP. To regenerate it locally with a C++17 compiler, OpenMP and libwebp development headers, run the following from the repository root.

```sh
g++ -std=c++17 -Ofast -fopenmp scripts/render-horizon.cpp -lwebp -o /tmp/render-horizon
/tmp/render-horizon > /tmp/horizon.webp && cp /tmp/horizon.webp client/public/assets/horizon.webp
```
