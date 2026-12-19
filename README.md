# Konstantin Krestnikov · [krestnikov.org](https://krestnikov.org/)

Bilingual portfolio built with React, TypeScript and Express. The production build includes prerendered Russian HTML. React adds language selection, project expansion, media filters and a rotatable trefoil knot.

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
- Edit `client/src/App.tsx` for the introduction and contact links. The biography, services and media UI are in `components/Work.tsx`. The featured paper is in `components/Research.tsx`.
- Edit `client/index.html` for metadata and `client/public/ai-engineer.jpg` for link previews. Google Analytics runs only in production.
- The API exposes `projects`, `articles`, `posts`, `videos`, `skills` and `stats`. Express serves e.g. `/api/projects?lang=en`. Both deployments support `/api/projects.json` and `/api/projects.en.json`.
- The former simulated GitHub activity feed and unmaintained star and view counts were removed. Use the linked repositories and media pages for live figures.

## Editorial references

- [NeurIPS 2026 poster](https://neurips.cc/virtual/2026/poster/151250), [revised paper](https://arxiv.org/abs/2603.11749) and [author’s announcement](https://t.me/robofuture/173)
- [GigaChat 4 responsibilities](https://t.me/robofuture/187) and [team report](https://github.com/salute-developers/gigachat4)
- [Agent workflow](https://t.me/robofuture/184) and [3D design experiments](https://t.me/robofuture/189)

## Native preview

The experimental [Russian](https://krestnikov.org/demo/) and [English](https://krestnikov.org/demo/en/) pages live under `/demo/`. They have no navigation link from the home page and use a robots noindex directive. The URLs are public.

Run `npm run build` and `npm start` to preview the generated pages on port 5000. After the first build, `npx tsx scripts/build-demo.ts` rebuilds just the preview. The standalone generator reuses the font files in the production output and the bilingual data in `shared/portfolio.ts`. Its markup and styling live in `demo/`.

Drag the canvas or use arrow keys to rotate. Home resets the angle. The expand button opens a particle studio with a color selector, speed slider and frame rate display. Escape returns to the profile. The renderer uses typed arrays, an eighth-resolution glow layer and a single animation loop that stops when the canvas is offscreen. Reduced motion starts the scene paused.

The opening scene layers live particles over a ray-traced accretion disk. The particle renderer shares the disk's inclination, angle and scale. The browser uses a table of angular corrections to project the orbits. The background stars are redrawn only on resize. The italic Cormorant Garamond subsets in `demo/assets/` ship with their SIL Open Font License.

The regular build copies the precomputed WebP. To regenerate it locally with a C++17 compiler, OpenMP and libwebp development headers, run the following from the repository root.

```sh
g++ -std=c++17 -Ofast -fopenmp scripts/render-horizon.cpp -lwebp -o /tmp/render-horizon
/tmp/render-horizon > /tmp/horizon.webp && cp /tmp/horizon.webp demo/assets/horizon.webp
```
