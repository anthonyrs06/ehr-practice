# Practice OS

Local-first EHR and practice-operations system for a behavioral-health group practice.

**Synthetic data only.** No real patient data or PHI is permitted until Milestone 5 is complete and Anthony Sadarangani signs off.

See `SPEC.md` for scope and milestones and `AGENTS.md` for repository commands and operating rules.

## Local development

- `npm run dev` starts the Vite app on `127.0.0.1:5173`.
- `npm run build` creates the production app in `dist/`.
- `npm start` serves that build and the health endpoint on `127.0.0.1:5173` by default; set `PORT` to override it. Stop the Vite dev server before starting the production server.
- `GET /health` returns a JSON health response.
