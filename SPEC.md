# Practice OS — Build Spec v0.1

Owner: Anthony Sadarangani · Builder: Hermes on BIGBOX · Date: 2026-12-28

## 1. What we're building
An EHR and practice-operations system for a behavioral-health group practice, similar in scope to mdhub.ai.
**Humans are the practitioners. The system is the infrastructure and operations around them so the business runs.**
Clinicians see patients and make every clinical and billing decision. Software and AI agents do the intake, drafting, scheduling, coordination, auditing, and paperwork, and route everything that needs a human to one place.

### Design principle: one approval screen
Each clinician has a single Approvals screen. Anything that needs a human (unsigned notes, billing exceptions, intake flags, care-coordination messages) lands there as a card with **Approve / Edit / Reject**. Agents never take a clinical or billing action without that sign-off.

## 2. Hard rules (non-negotiable)
1. **Synthetic data only** during the build. No real patient data (PHI) anywhere until Milestone 5 is complete and Anthony signs off.
2. **Local inference only for anything that will touch PHI.** No cloud model APIs in the product's runtime path.
3. **No extra spend.** Free and open-source components only. Perplexity Pro is used by Anthony for research, not by the product.
4. **Human sign-off** on every clinical and billing action (see the approval screen).
5. **Every change goes through a branch and a pull request.** On 2026-12-28 Anthony delegated merge and `main`-push authority to Hermes to keep progress; PR review and verification remain required.
6. Ask before deleting data or changing auth. External network dependencies require approval unless Anthony has explicitly delegated that decision.

## 3. Environment
| Item | Value |
|---|---|
| Machine | BIGBOX: Microsoft Surface RTX Spark Dev Box, Windows 11, NVIDIA Grace ARM CPU, 128 GB unified memory |
| Builder | Hermes Agent, running natively on Windows |
| Build sandbox | Hermes Docker terminal backend (`TERMINAL_ENV=docker`), Docker Desktop for Windows on ARM |
| Model | Local only. Mistral 5 Nano Preview (quantized) for all work, main agent and subagents. Served by Ollama at `http://localhost:11434/v1`, context 64K |
| Repo | `~/ehr-practice`, hosted on GitHub, CI on GitHub Actions |
| Product runtime (later) | NemoClaw on Ubuntu WSL2, set up in Milestone 5 |

All container images must have ARM64 builds.

## 4. Architecture
- **Clinical data backend:** Medplum (open-source FHIR server) on Postgres, run with Docker Compose. All clinical data is stored as FHIR resources (Patient, Practitioner, Appointment, Encounter, DocumentReference / Composition for notes, Task for approvals, Claim for billing).
- **Web app:** chart UI, schedule, Approvals screen, admin. Talks only to Medplum's API.
- **Agent layer:**
  - **Hermes workers** (inside NemoClaw in production) for admissions and intake, scribing and note drafting, and care coordination.
  - **Event bridge:** listens for Medplum changes (new appointment, finished encounter, new intake) and turns them into agent jobs.
  - **Paperclip** (MIT) as the control plane: roles, job queue, budgets, and status for the agent team.
  - **LangChain Deep Agents** for long-running back-office jobs: chart audits and claim scrubbing.
- **Approvals:** every agent output that needs a human is written as a FHIR `Task` assigned to a clinician and shown on the Approvals screen.

## 5. Milestones and acceptance criteria

### M0 — Repo and dev loop
- Repo scaffolded, `AGENTS.md` in place, GitHub Actions running lint and tests on every PR.
- `docker compose up -d` starts Medplum and Postgres. A health-check endpoint has a test.
- **Done when:** a PR adding the health check passes CI and is merged under Anthony's delegated authority.

### M1 — Core EHR on synthetic data
- Seed script creating 5 synthetic behavioral-health patients, 3 clinicians, and 2 weeks of appointments.
- Chart UI: patient list, patient chart (demographics, problems, meds, notes timeline), schedule view.
- Note editor using SOAP and DAP templates, with signing.
- **Done when:** a clinician can open a patient, write and sign a note, and see it in the timeline.

### M2 — Approval screen and note drafter
- Approvals screen listing FHIR `Task`s per clinician with Approve / Edit / Reject.
- Local note drafter: takes a synthetic session transcript and drafts a note with the local model, saved as unsigned and routed to Approvals.
- **Done when:** a drafted note shows up on Approvals, and approving it signs it into the chart.

### M3 — Practice operations
- Intake: online intake form, insurance details, consent capture, with flags routed to Approvals.
- Scheduling: book, reschedule, cancel, reminders (logged locally, nothing actually sent).
- Billing: CPT/ICD coding suggestions on signed notes, claim drafts, and billing exceptions routed to Approvals.
- **Done when:** a synthetic patient can go from intake to a booked visit to a signed note to a draft claim, with every human decision on Approvals.

### M4 — Agent team
- Paperclip control plane, the event bridge, and Hermes workers for intake, scribing, and care coordination.
- Deep Agents jobs for nightly chart audits (missing signatures, overdue notes) and claim scrubbing.
- **Done when:** finishing a synthetic encounter automatically produces a draft note, coding suggestions, and any follow-up tasks on Approvals, with no manual steps.

### M5 — Production runtime (lock-down before any real data)
- Install Ubuntu WSL2 and NemoClaw. Move the agent workers into NemoClaw/OpenShell sandboxes with deny-by-default network access, using the same local Ollama instance as the build (only one copy of each model loaded).
- Auth with roles (clinician, admin, biller), audit log of every read and write, encryption at rest, and backups.
- Security review with `hermes-security`, with all findings fixed or accepted by Anthony.
- **Done when:** Anthony signs off. Only after that can real data be considered.

## 6. How to work (for Hermes)
- Plan each milestone into small tasks first, and post the plan for review before building.
- One task per branch and per pull request. Use subagents with worktree isolation, at most 10 at a time.
- Write tests first where practical. A task is done only when tests, lint, and a browser check of the affected screens pass.
- Run `hermes-security` before requesting a merge.
- Keep `AGENTS.md` up to date when commands, ports, or structure change.
- If blocked or unsure about scope, stop and ask instead of guessing.

## 7. Out of scope for v0.1
Real patient data, e-prescribing, insurance clearinghouse connections, patient-facing mobile apps, sending real emails or texts, and any paid service.
