# Work Routing

How to decide who handles what.

## Routing Table

| Work Type | Route To | Examples |
|-----------|----------|----------|
| Architecture & scope | Holden | Major design choices, trade-offs, design direction |
| Build, tooling, packaging, CI/CD | Amos | Dependency/version management, build scripts, CI setup |
| Testing & validation | Naomi | Unit tests, edge cases, bug regression checks |
| Frontend implementation & UI | Alex | User interfaces, accessibility, frontend integration |
| Code review | Holden | Review PRs, validate architecture fit, quality gates |
| Session logging | Scribe | Automatic — never needs routing |
| Backlog & work triage | Ralph | Work queue, status, follow-up monitoring |

## Rules

1. **Eager by default** — spawn all agents who could usefully start work, including anticipatory downstream work.
2. **Scribe always runs** after substantial work, always as `mode: "background"`. Never blocks.
3. **Quick facts → coordinator answers directly.** Don't spawn an agent for "what port does the server run on?"
4. **When two agents could handle it**, pick the one whose domain is the primary concern.
5. **"Team, ..." → fan-out.** Spawn all relevant agents in parallel as `mode: "background"`.
6. **Anticipate downstream work.** If a feature is being built, spawn the tester to write test cases from requirements simultaneously.
