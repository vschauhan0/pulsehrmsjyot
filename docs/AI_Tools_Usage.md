# AI Tools Usage – PulseHR

## Tool used

| Tool | How it was used |
|---|---|
| **Claude Code** (Anthropic's agentic coding CLI, running the Claude Opus 5.5 model) inside the Antigravity IDE extension | Main development assistant for the whole project. It ran shell commands, wrote and edited files, ran builds and tests, and called the API with `curl`. |

No other AI tools (such as GitHub Copilot, ChatGPT or v0) were used.

Two non-AI generators were used:
- `create-next-app` scaffolded the project.
- The `shadcn` CLI generated the UI primitives under `src/components/ui/`.

## What the AI produced

- **Architecture and database design.** It designed the Prisma schema, enums, indexes and relations, and hand-wrote the SQL migration for CHECK constraints, the partial unique index and the payroll-lock, snapshot-immutability and append-only-audit triggers.
- **Backend code.** It wrote the service layer (attendance, regularization, payroll, employees, departments, dashboards, reports, audit, auth), the session authentication, the API wrapper with centralized errors and role checks, the Zod schemas and the 29 REST route handlers.
- **Frontend code.** It wrote all pages, layouts, dialogs, tables and charts using the shadcn/ui primitives.
- **Business policies.** It proposed the rules for timezone, overnight sessions, missed punch-out, long sessions, presence versus completeness, and no inferred absence. They are documented in the README.
- **Seed data, tests and scripts.** It wrote the seed script, the unit and integration tests, the smoke-test script and the admin-recovery script.
- **Documentation.** It drafted the README, this note, the three PDF sources (HTML printed to PDF with headless Chrome) and the ER diagram (Mermaid, rendered locally).

## What was verified, and how

Everything listed below was run during development. "Verified" means it was executed and the output was checked, not just written.

| Check | Result |
|---|---|
| `tsc --noEmit` (TypeScript strict) | No errors |
| `eslint` | No errors |
| `next build` (production build) | Succeeded |
| `prisma migrate deploy` on PostgreSQL 18 | All 3 migrations applied; triggers present |
| Seed script | 3 departments, 1 HR, 3 managers, 12 employees, about 1,000 sessions, 3 regularizations, 1 locked month |
| Direct SQL `UPDATE` on a locked month | Rejected by the trigger (`PAYROLL_PERIOD_LOCKED`) |
| Vitest: 22 unit + 31 integration tests | **53 / 53 passing** (run several times) |
| API checks with `curl` against the production build | Auth, role restrictions, punching, duplicate prevention, cross-origin rejection, regularization validation, department scoping, payroll generate/lock, HTTP 423 after lock, scoped CSV |
| `scripts/smoke-test.mjs` (22 end-to-end checks) | All passing locally |
| Server-side render of all 25 pages for each role | All return their page; requests to another role's pages redirect |

## What was not verified

- **Visual and interactive UI testing in a browser.** The browser automation could not reach the local server (connection refused), so layout, responsiveness and client-side interactions were not checked visually. The Regularize dialog, Payroll Lock dialog, forms and charts compiled, built and rendered on the server, and their APIs were tested, but a human should review the UI on desktop and mobile.
- **Live deployment.** Vercel and Neon deployment needs the repository owner's accounts, so it was not carried out. The configuration and step-by-step instructions are in the README.
- **Load and performance testing** was not done.

## Responsibility

AI-generated code and documents were treated as suggestions. Each was checked by the compiler, linter, the automated tests or direct API calls, as listed above. The project owner remains responsible for reviewing the code, the policies and the UI before submission or production use.
