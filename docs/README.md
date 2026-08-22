# Documentation index

Spec documents for **Đề 2 — Ceramics Manufacturing Pipeline** (Gốm Thủ Đức technical test).

| File                                  | Purpose                                                              | Read when                  |
| ------------------------------------- | -------------------------------------------------------------------- | -------------------------- |
| [business-spec.md](./business-spec.md) | Nghiệp vụ: 6 công đoạn, intake, alerts, dashboard, out-of-scope | Before any feature work    |
| [architecture.md](./architecture.md)   | Stack, repo layout, Prisma schema, API, env vars, local run          | Before scaffolding code    |
| [ai-prompts.md](./ai-prompts.md)       | Gemini prompt, zod schema, post-processing, 8 regression cases       | Before`ai.service.ts`    |
| [ui-guidelines.md](./ui-guidelines.md) | Look & feel theo gomthuduc.vn, Kanban layout, design tokens          | Before frontend (bước 6) |

**Agent workflow:** root [`AGENTS.md`](../AGENTS.md) defines build order and hard constraints. Run [`.cursor/commands/verify.md`](../.cursor/commands/verify.md) (`/verify`) after each major step.

**Conflict resolution:** if code disagrees with these specs, the specs win unless you explicitly change them first.
