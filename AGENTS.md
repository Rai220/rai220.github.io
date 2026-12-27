# AGENTS.md

## Cursor Cloud specific instructions

This is a single-service portfolio (static HTML + a hand-written WebGL2 world, Express + Vite + TypeScript). No external databases or services are needed — all data is in-memory.

### Running the app

- **Dev server**: `npm run dev` — starts Express on port 5000 with Vite HMR for the frontend
- **Build**: `npm run build` — Vite build + static API JSON generation + esbuild server bundle
- **Type check**: `npm run check` must be clean
- **Tests**: `npm run build && npm test` (the tests read the generated files)

### Key notes

- No environment variables are required for development.
- The project uses npm (lockfile: `package-lock.json`).
- No linter is configured in `package.json` scripts; `npm run check` (tsc) is the closest available check.
- The Express server serves both the API (`/api/*`) and the Vite-powered frontend from a single process on port 5000.
