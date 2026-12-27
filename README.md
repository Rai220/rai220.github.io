# Konstantin Krestnikov · [krestnikov.org](https://krestnikov.org/)

A bilingual portfolio in [Russian](https://krestnikov.org/) and [English](https://krestnikov.org/en/) built around a climb. A robot in an orange scarf sets out from a wooden pier under the stars. The lights along the trail lead past the campfire, an open-air cinema and a mosaic wall. Above the dunes are the salt flat and the final stretch of the trail. The story starts with the chatbot Konstantin wrote in seventh grade. On the trail the robot passes Cubic, The Coach, the Python SDK and GigaChat 4, then emerges above the clouds at sunrise. The summit stands 189 metres above the lake.

Each stack of stones represents a benchmark score. On the salt flat, each ball stands for one per cent of probability in the NeurIPS experiment. In the gallery, each small cube in the SDK sculpture stands for a thousand downloads.

[Lake on desktop](docs/desktop.jpg) · [Campfire](docs/campfire.jpg) · [Route map](docs/route.jpg) · [Summit on desktop](docs/desktop-summit.jpg) · [Lake on mobile](docs/mobile.jpg) · [Summit on mobile](docs/mobile-summit.jpg)

Open the [illustrated map](https://krestnikov.org/#route) from the header or the altitude profile. Each of its nine markers links to a stop on the page. You can move between them with the arrow keys. In the dunes, pick a sculpture from the thumbnail strip to see that project.

Open a question [by the fire](https://krestnikov.org/#about) to hear how the cube asked follow-up questions, when a bot began running Python or how an agent fared in competition. The replies are part of the page, so you can read them with JavaScript disabled. With animation enabled the robot turns to the reader as it answers.

Choose **Watch flight** at the lake for a one-minute tour through eight chapters. Pause, scrub, skip chapters or follow the caption link straight to the relevant section. The camera button saves the current view as a JPEG without the controls. At the lake, touch the sky to start a meteor shower or the water to send ripples across the reflection.

At the end of the tour, close the player to stay on the summit. **Summit postcard** creates a dated 1800 × 1200 JPEG of the summit or the lake. The optional name and the exported image stay on the visitor’s device.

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

The tests read the generated files, so build first. GitHub Actions runs the same checks and deploys `dist/public` to GitHub Pages on pushes to `master`. The Express bundle in `dist/index.js` is for local previews or standalone hosting.

## Update the content

- `shared/portfolio.ts` holds projects, publications, videos, posts and the API data. Translation pairs are ordered Russian, then English. Keep IDs stable.
- `client/page.ts` holds the remaining copy, links and metadata in both languages. The dev server and the production build use the same page function.
- The gallery in the dunes takes its plinths and name plates from the projects on the page. A new project needs a sculpture in `client/src/world/works.ts`. Without one it gets the cube. Add its `#project-ID` image rule to `client/src/stills.css` and regenerate the stills below.
- `npx tsx scripts/downloads.ts` counts the downloads of the SDK in the public PyPI logs and writes them into `shared/portfolio.ts`. The page rounds them by itself. The cube has 2197 small cubes, one per thousand; change `CELLS` in `works.ts` when that is no longer true.
- `scores` in `shared/portfolio.ts` are the benchmarks from the technical report of GigaChat 4. The stacks of stones in the valley are built from the same rows.
- `forecasts` are things that were built or predicted before others came out with them. Both sides need a public source with a date, and a test checks the order. `sign` names the picture the mosaic shows, see `client/src/world/pictures.ts`.
- `videos` and `posts` are a selection of the most viewed ones of the year, the most viewed first; a test checks year and order. Views come from the public pages of YouTube and Telegram and are rounded down on the page. Update them by hand together with `counted`, the day they were read.
- A new video needs a still for the cinema: 480 × 270 WebP, named by its YouTube id, in `client/src/world/cinema/stills`. Without one its title appears on a card, as it does for posts. On the mosaic wall articles get the sign of whoever published them, see `client/src/world/pictures.ts`.
- The sharing cards are `client/public/share-ru.jpg` and `client/public/share-en.jpg`, 1200 × 630.
- `scripts/prerender.ts` creates the public pages and keeps the earlier `/demo/` links working. Both demo routes are marked noindex and omit analytics.
- The API exposes `projects`, `articles`, `posts`, `videos`, `forecasts`, `skills` and `stats`, for example `/api/projects?lang=en`. Both deployments also serve `/api/projects.json` and `/api/projects.en.json`.

## How the world works

All text is static HTML and readable without scripts. `client/src/main.ts` runs the page itself, then loads the world after the first paint. The world is written directly in WebGL2, without libraries.

| File in `client/src/world` | Purpose |
| --- | --- |
| `route.ts`, `scenes/` | The places on the way up. Each scene brings its camera positions, light and things |
| `rail.ts` | Ties camera positions to parts of the page and flies between them |
| `moods.ts` | Light by time of day. Every sky is painted by hand on a small grid of colours |
| `terrain.ts`, `terrain.bin` | One kilometre by two with level of detail and live shadows. Rock, salt, sand and camp are separate shaders, so no place pays for another |
| `cast.ts`, `shape.ts`, `rig.ts` | Characters modelled in code, moved by inverse kinematics |
| `gallery.ts`, `works.ts`, `guide.ts`, `prints.ts` | The gallery: plinths, a sculpture for every project, the wanderer as a visitor, and the prints of his boots |
| `sails.ts`, `rags.ts` | The word in the sand. Every flag hangs at its own distance along one ray of the evening sun, so only the shadows add up to letters |
| `meadow.ts`, `cubic.ts` | The footpath in the valley with its stones, plants and stacks, and the talking speaker of 2013 |
| `salt/` | The experiment: pits pressed into the salt, balls that roll in and collide |
| `mosaic.ts`, `stele.ts`, `wall.ts` | The monument: nine thousand tiles that fly in, turn over into pictures and ripple when hit |
| `cinema/` | The open-air cinema: the film and its cloth, the beam of light that carries the colours of the picture, the projector, the audience and the paper planes |
| `body.ts`, `robot.ts`, `ribbon.ts` | The wanderer: what he is made of, how he moves, and the cloth of his scarf |
| `summit/` | The final panorama, crag, cloud sea, light between the letters, birds and a rope team on a letter |
| `pier.ts`, `pass.ts` | The timber landing, ropes, lantern glow and mountain silhouette at the lake |
| `meteors.ts` | Shooting stars and their reflections in the lake |
| `clouds.ts`, `sheet.ts` | Clouds and distant peaks as baked cut-outs, and the grey sheets their data travels in |
| `sound.ts`, `timbre.ts` | Music, chimes, boots and wind, computed in the browser. There are no recordings, and nothing plays before the visitor asks |
| `engine.ts`, `glsl.ts` | Drawing order and the shader code shared by all surfaces |
| `idle.ts` | Queue for work in spare moments. The first screen starts before the terrain is unpacked, everything below it is built while the reader looks around |

Resolution follows the measured frame time. Drawing stops in hidden tabs. A responsive poster covers the lake until the first frame is ready. Without WebGL2 or JavaScript, each section shows stills captured from the world. With reduced motion, the 3D scenes hold still.

`client/src/flight.ts` loads on demand. It maps seconds to landmarks in the page, so the tour can move the camera without moving the reader's scroll position. With reduced motion or without WebGL2, the tour uses a sequence of stills and hides the camera button.

Add `?t=6` to freeze the clock and draw one repeatable picture per scroll position. `?stats` logs draw calls, triangles and frame time.

### Regenerate the summit

The clouds, the mountains around the name and the crag are baked offline in C++. The crag is broken out of solid rock, lit by path tracing and photographed from the point where the camera rests (`EYE` in `summit/picture.ts` and `scripts/bake-crag.cpp`). Sunlight is stored apart from skylight, so the wanderer throws a live shadow on it.

```sh
g++ -O3 -march=native -ffast-math -fopenmp scripts/bake-clouds.cpp -lz -o /tmp/bake-clouds
mkdir -p /tmp/clouds && /tmp/bake-clouds /tmp/clouds
cwebp -q 55 -m 6 /tmp/clouds/clouds.png -o client/src/world/clouds.webp && cp /tmp/clouds/clouds.json client/src/world/

g++ -O3 -march=native -ffast-math -fopenmp scripts/bake-crag.cpp -lz -o /tmp/bake-crag
mkdir -p /tmp/crag && /tmp/bake-crag /tmp/crag
cwebp -q 58 -m 6 /tmp/crag/crag.png -o client/src/world/summit/crag.webp && cp /tmp/crag/crag.bin /tmp/crag/crag.json client/src/world/summit/
```

The clouds take seconds, the crag a few minutes. If you change the camera in `summit/picture.ts`, check the poster crops in `client/src/stills.css` and `scripts/stills.mjs`.

### Regenerate the stills

Start `npm run dev` on port 5000, then run the following in another terminal. Playwright is only needed for this step. The script visits the demo pages, captures the WebGL canvas and writes the lake posters, bilingual summit views, landscapes and sculptures into `client/public/scenes`.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/stills.mjs
node scripts/atlas.mjs
```

The stills script also makes the 144 × 112 gallery thumbnails. The second script paints the illustrated map independently. Its artwork and the markers in `client/src/atlas.ts` share a 1000-unit square. The map and postcard editor load on demand. Their dialogs pause the world renderer while open.

### Regenerate the terrain

`npx tsx scripts/bake-world.ts` carves the mountains with simulated rain, lays out the dunes and levels the ground where something stands, then writes `terrain.bin` in about half a minute. Places are listed in `client/src/world/places.ts`. `scripts/bake-word.py` cuts the letters that the flags in the dunes throw as shadows out of Roboto Flex (Python with fonttools) and writes `word.json`.

### Lay the mosaic again

`npx tsx scripts/bake-mosaic.ts` cuts the drawing in `scripts/mosaic/cartoon.ts` into tiles along its contours and writes `mosaic.bin` with their corners and colours, the relief of the concrete and the light on it.

## Fonts

Headings use Roboto Flex with its width axis, text uses Geologica. Both are served locally as Latin and Cyrillic subsets under the SIL Open Font License, see `client/public/assets/OFL.txt`.

## Editorial references

- [NeurIPS 2026 poster](https://neurips.cc/virtual/2026/poster/151250), [revised paper](https://arxiv.org/abs/2603.11749) and [author’s announcement](https://t.me/robofuture/173). The experiment on the salt flat uses Table 1 of version 4.
- [GigaChat 4 responsibilities](https://t.me/robofuture/187) and [team report](https://github.com/salute-developers/gigachat4)
- The [Habr interview](https://habr.com/ru/articles/1028688/) covers the school programs and GigaChain. Konstantin confirmed that he started writing chatbots in seventh grade.
- The [Cubic demo on 9 February 2013](https://youtu.be/PFFYTygZ2Vs) preceded the [Amazon Echo announcement](https://techcrunch.com/2014/11/06/amazon-echo/) by 21 months. The team [explained the screenless interface](https://habr.com/ru/companies/cubicrobotics/articles/215555/). See also [V.O.I.S.](https://www.cnews.ru/news/top/v_rossii_sozdana_golosovaya_operatsionnaya), the [published application](https://patents.google.com/patent/WO2015147702A1/en) and [RBC on the Indiegogo campaign and the shift to software](https://www.rbc.ru/magazine/2018/11/5bc4b6ca9a79479e46f0cf6f). The Cubic dates cover Konstantin’s work at the company, including its software period.
- The [earlier portfolio](https://github.com/Rai220/rai220.github.io/blob/b07851608b91889c323dbcb46cabaa7c17285cd8/client/src/components/AboutSection.tsx#L189-L194) records the Head of AI role at The Coach.
- Habr published [the code-running bot](https://habr.com/ru/articles/724012/) and [the Machine Learning season results](https://habr.com/ru/specials/728404/).
- [Enterprise RAG Challenge 3 results](https://erc.timetoact-group.at/assets/erc3.html) and [agent source](https://github.com/Rai220/ERC3_AI_Agent)
- [GPT Researcher model support](https://github.com/assafelovic/gpt-researcher/pull/1095), [embeddings](https://github.com/assafelovic/gpt-researcher/pull/1280) and [AI Hedge Fund integration](https://github.com/virattt/ai-hedge-fund/pull/414)
