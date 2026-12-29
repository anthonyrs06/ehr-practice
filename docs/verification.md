# M0-01 verification

- Lint: `npm run lint` — passed
- Typecheck: `npm run typecheck` — passed
- Tests: `npm test` — 3 files, 6 tests passed
- Production build: `npm run build` — passed
- Start-command smoke test: `npm start` — passed; `/health` returned `{"status":"ok","service":"practice-os"}` and `/` returned HTTP 200
- Browser smoke test: navigated to `http://127.0.0.1:5173`; DOM contained `Practice OS` and `Local-first behavioral-health practice operations.`
- Browser evidence: `screenshots/m0-01-scaffold.png`

The browser check used the real Chromium browser. A separate vision-model inspection was unavailable because that model requires paid credits; no paid service was used.

## M0-02 Compose verification

- `docker compose config --quiet` — passed
- `docker compose up -d` — started pinned ARM64 Postgres, Valkey, and Medplum Server containers
- `docker compose ps` — all services healthy
- `GET http://127.0.0.1:8103/healthcheck` — returned `{"ok":true,"version":"5.3.1-eed3923","platform":"linux","runtime":"v24.22.1","postgres":true,"redis":true}`
- Synthetic client-credentials token exchange and FHIR Patient search — passed
