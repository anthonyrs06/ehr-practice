# AGENTS.md — ehr-practice

Read `SPEC.md` first. It is the source of truth for scope and milestones.

## Hard rules
- Synthetic data only. Never connect to or import real patient data.
- Local inference only for anything that will touch PHI. No cloud model APIs in the product runtime path.
- No paid services. Perplexity Pro is research-only, not a product dependency.
- Human sign-off is required for every clinical and billing action.
- One task = one branch = one pull request. Anthony's 2026-12-28 delegation permits Hermes to merge approved PRs and push `main` to keep progress; do not bypass PR review otherwise.
- Ask before deleting data, changing auth, or adding an external network dependency unless Anthony has explicitly delegated that decision.
- No real emails, texts, e-prescribing, clearinghouse connections, mobile apps, or paid services in v0.1.
- Keep this file current when commands, ports, or structure change.

## Environment
- Windows 11 ARM64 on BIGBOX. Container images must be ARM64 and pinned.
- Docker Desktop/WSL is managed by Hermes under Anthony's delegation. Medplum and Postgres are reached over localhost; do not expose Ollama on `0.0.0.0`.
- Model: `mistral-5-nano:latest` through Ollama at `http://localhost:11434/v1`.
- Repository: `anthonyrs06/ehr-practice` (public, synthetic code only).

## Commands
<!-- Filled in during M0 and kept current -->
- Install: `npm ci`
- Test: `npm test`
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Run app: `npm run dev` (web), `npm start` (health/static server)
- Seed synthetic data: TBD

## Ports
<!-- Filled in during M0 -->
- Medplum API: TBD
- Web app: 5173 (Vite development)
- Postgres: TBD
- Ollama: 11434 (loopback only)
