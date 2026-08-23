# Technical Architecture — Ceramics Workshop Pipeline System (MVP)

> **Document Status**: This describes the **IMPLEMENTED MVP** architecture
> 
> **Companion documents**: 
> - [business-spec.md](./business-spec.md) defines **what** the system does (nghiệp vụ)
> - [enhanced-features.md](./enhanced-features.md) defines features not yet implemented
> - This file defines **how** the MVP is built — repo layout, database schema, API contracts, and integration details

## 1. Stack summary

| Layer         | Technology                          |
| ------------- | ----------------------------------- |
| Frontend      | Astro + TailwindCSS                 |
| Backend       | Node.js + TypeScript, Express       |
| Database      | PostgreSQL, accessed via Prisma ORM |
| AI extraction | Gemini API (Google)                 |
| Chat alerts   | Telegram Bot API                    |

**Two separate services** (frontend and backend run independently, communicating over HTTP), per your architecture choice — this is closer to a "real" production split and demonstrates backend API design clearly, at the cost of running two dev servers locally instead of one.

## 2. Repo structure

```
CeramicsManufacturingPipeline/
├── AGENTS.md                    # agent build order + hard constraints (Cursor)
├── README.md                    # setup, demo, architecture summary (for graders)
├── docker-compose.yml           # local Postgres — see §10
├── .gitignore
├── .cursor/
│   └── commands/
│       └── verify.md            # /verify self-check workflow
├── backend/
│   ├── src/
│   │   ├── index.ts                 # Express app entrypoint
│   │   ├── routes/
│   │   │   ├── orders.routes.ts
│   │   │   └── alerts.routes.ts
│   │   ├── controllers/
│   │   │   └── orders.controller.ts
│   │   ├── services/
│   │   │   ├── ai.service.ts        # Gemini calls, prompt, JSON validation
│   │   │   ├── telegram.service.ts  # sendMessage helpers, templates
│   │   │   ├── orders.service.ts    # stage transition logic, defect rate calc
│   │   │   └── order-defaults.ts    # firing temp / clay / priority (see ai-prompts.md §6)
│   │   ├── constants/
│   │   │   └── stages.ts            # STAGE_ORDER, labels, canTransition
│   │   ├── prompts/
│   │   │   └── order-extraction.ts  # Gemini system prompt text
│   │   ├── utils/
│   │   │   └── serialize-order.ts   # GOM-{orderSeq} serialization
│   │   ├── db/
│   │   │   └── prisma.ts            # Prisma client singleton
│   │   │   └── order.schema.ts      # zod schemas (request validation + AI output validation)
│   │   ├── middleware/
│   │   │   └── error-handler.ts
│   │   └── config/
│   │       └── env.ts               # typed env var loader
│   ├── prisma/
│   │   └── schema.prisma
│   ├── scripts/
│   │   └── test-ai-extraction.ts    # 8 regression cases — ai-prompts.md §8
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── layouts/
│   │   │   └── Layout.astro         # header + brand shell
│   │   ├── styles/
│   │   │   └── global.css
│   │   ├── pages/
│   │   │   ├── index.astro          # Kanban board (main view)
│   │   │   └── orders/[id].astro    # order detail view (optional)
│   │   ├── components/
│   │   │   ├── KanbanBoard.tsx      # client island — needs interactivity
│   │   │   ├── OrderCard.astro
│   │   │   └── NewOrderForm.tsx     # client island — form submit + loading state
│   │   └── lib/
│   │       └── api.ts               # fetch wrapper to backend base URL
│   ├── astro.config.mjs
│   ├── tailwind.config.mjs
│   ├── package.json
│   └── .env.example
└── docs/
    ├── README.md                # index of spec documents
    ├── business-spec.md         # what the system does (nghiệp vụ)
    ├── architecture.md          # how it's built (this file)
    ├── ai-prompts.md            # Gemini prompt, zod schema, regression tests
    └── ui-guidelines.md         # brand / Kanban UX (gomthuduc.vn)
```

**Why `.tsx` islands inside Astro**: the Kanban board and the order form need client-side state (loading, polling, form input) — Astro components are static by default, so anything interactive should be a small React/Preact island with `client:load`, while the rest of the page stays static Astro markup.

## 3. Database schema (Prisma)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Stage {
  forming
  drying_trimming
  decorating
  glazing
  firing
  qc_packaging
}

enum Priority {
  normal
  urgent
}

enum OrderStatus {
  active
  needs_review   // AI extraction failed validation — needs manual fix
  completed
}

enum AlertSeverity {
  info
  critical
}

model Order {
  id                 String      @id @default(uuid())
  orderSeq           Int         @unique @default(autoincrement()) // used to derive "GOM-88" — see note below
  rawDescription     String
  aiRawResponse      Json?       // raw AI output, kept for debugging/audit even if parsing later fails
  productType        String
  quantity            Int
  pattern            String?
  glazeType          String
  heightCm           Float?
  firingTempCelsius  Int
  clayEstimateKg     Float
  deadlineDays       Int?
  priority           Priority    @default(normal)
  currentStage       Stage       @default(forming)
  status             OrderStatus @default(active)
  deletedAt          DateTime?   // soft delete — never hard-delete an order
  createdAt          DateTime    @default(now())
  updatedAt          DateTime    @updatedAt

  stageLogs          StageLog[]
  alerts             Alert[]

  @@index([currentStage])
  @@index([deletedAt])
}

model StageLog {
  id         String   @id @default(uuid())
  orderId    String
  order      Order    @relation(fields: [orderId], references: [id])
  fromStage  Stage?
  toStage    Stage
  note       String?
  createdAt  DateTime @default(now())

  @@index([orderId])
}

model Alert {
  id          String        @id @default(uuid())
  orderId     String
  order       Order         @relation(fields: [orderId], references: [id])
  severity    AlertSeverity
  message     String
  defectCount Int?
  defectRate  Float?
  resolved    Boolean       @default(false)
  createdAt   DateTime      @default(now())

  @@index([orderId])
}
```

**Why these changes from the first draft:**

1. **`orderCode` → `orderSeq` (autoincrement int)**. The original draft implied manually computing "the next GOM-N" — that's a race condition if two orders are created at nearly the same time (both could read "last was 87" and both save "GOM-88"). `orderSeq` uses Postgres's native autoincrement, which is safe under concurrency. The API layer derives the display code as `` `GOM-${order.orderSeq}` `` when serializing responses — no need to store the formatted string.
2. **`deletedAt` (soft delete)**. If someone creates an order by mistake, you don't want to hard-delete it — that breaks the audit trail (`stageLogs`, `alerts` referencing it) and looks sloppy to a grader inspecting the DB. `DELETE /api/orders/:id` should just set `deletedAt = now()`; all `GET` list queries filter `WHERE deletedAt IS NULL`.
3. **`aiRawResponse Json?`**. Stores exactly what the AI returned, even on a row that ends up `needs_review`. Without this, when extraction goes wrong you have no way to see *why* — was the JSON malformed, or did it just guess a wrong number? This single field makes debugging the AI step dramatically easier, and costs nothing.
4. **`Alert.severity` as enum, not raw string**. A bare `String` lets a typo like `"critcal"` silently slip through with no error. The enum makes it a compile-time and DB-level constraint.
5. **Explicit indexes**. `currentStage` is queried on every Kanban board load — without an index, that's a full table scan once you have more than a handful of rows. Cheap to add now, easy to forget later.

## 4. API endpoints

| Method     | Path                          | Description                                                                   | Request body                          | Response                          |
| ---------- | ----------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- | --------------------------------- |
| `POST`   | `/api/orders`               | Create order from free text; triggers AI extraction                           | `{ rawDescription: string }`        | `Order`                         |
| `GET`    | `/api/orders`               | List all orders (Kanban board data)                                           | — (optional`?stage=` query)        | `Order[]`                       |
| `GET`    | `/api/orders/:id`           | Order detail incl. stage history + alerts                                     | —                                    | `Order & { stageLogs, alerts }` |
| `PATCH`  | `/api/orders/:id/stage`     | Move order to next stage                                                      | `{ toStage: Stage, note?: string }` | Updated`Order`                  |
| `POST`   | `/api/orders/:id/qc-result` | Log QC defect count; computes rate, creates alert, sends Telegram if critical | `{ defectCount: number }`           | `Alert \| null`                  |
| `GET`    | `/api/alerts`               | Recent alerts feed (optional, for a sidebar/log view)                         | —                                    | `Alert[]`                       |
| `DELETE` | `/api/orders/:id`           | Soft-delete an order (sets`deletedAt`, doesn't remove the row)              | —                                    | `204 No Content`                |

All endpoints return JSON. Errors follow `{ error: string }` with an appropriate HTTP status (400 for validation, 404 for not found, 500 for unexpected).

**Note**: `orderCode` (e.g. `"GOM-88"`) shown in every response below is not a stored column — it's derived from `orderSeq` at serialization time: `` `GOM-${order.orderSeq}` ``. Every `GET` list query also filters `deletedAt IS NULL`.

## 5. Stage transition logic

```ts
const STAGE_ORDER: Stage[] = [
  "forming",
  "drying_trimming",
  "decorating",
  "glazing",
  "firing",
  "qc_packaging",
];

function canTransition(current: Stage, target: Stage): boolean {
  const currentIdx = STAGE_ORDER.indexOf(current);
  const targetIdx = STAGE_ORDER.indexOf(target);
  return targetIdx === currentIdx + 1; // forward-only, one step at a time
}
```

**Assumption**: MVP supports forward-only transitions (no "send back for rework"). If a piece fails QC, that's handled via the defect-rate alert, not a backward stage move — reworking is out of scope per `business-spec.md` §8.

## 6. AI integration (Gemini)

**Implementation details (prompt text, Interactions API call shape, zod schema, post-processing, regression tests):** see [`ai-prompts.md`](./ai-prompts.md) — that file is the source of truth; this section is a summary.

- `ai.service.ts` calls Gemini via the Interactions API with structured JSON output, validates with `AiOutputSchema`, then runs deterministic post-processing (`order-defaults.ts`) for firing temp, clay estimate, and priority.
- On validation failure: retry once; if still failing, save with `status: needs_review` and store `aiRawResponse`.

### Reliability & validation checks

Layer these checks (expanded in ai-prompts.md):

1. **Structured output** — `response_format` with JSON schema derived from zod (`z.toJSONSchema()`), not prompt-only JSON requests.
2. **Few-shot examples** in the system prompt (3 cases in ai-prompts.md §4).
3. **Schema validation (zod)** on parsed response.
4. **Business-rule sanity bounds** after post-processing (800–1400°C, quantity ≤ 5000, positive clay estimate).
5. **Regression script** — `backend/scripts/test-ai-extraction.ts` (8 cases, ai-prompts.md §8).
6. **Store `aiRawResponse`** on every attempt for audit/debug.

## 7. Telegram integration

- Create a bot via **@BotFather** on Telegram (`/newbot`), get the bot token.
- Add the bot to a group chat, then retrieve the group's `chat_id` (e.g. via `https://api.telegram.org/bot<TOKEN>/getUpdates` after sending a message in the group).
- `telegram.service.ts` wraps two message templates:

```ts
// Info-level (every stage completion)
function stageCompletedMessage(orderCode: string, stage: Stage, detail?: string): string {
  return `Mẻ gốm #${orderCode} đã ${stageLabel(stage)}${detail ? ` — ${detail}` : ""}`;
}

// Critical (QC defect rate > 10%)
function criticalDefectMessage(orderCode: string, defectCount: number, quantity: number, rate: number): string {
  return `🔴 Công đoạn QC phát hiện ${defectCount}/${quantity} sản phẩm lỗi (${(rate * 100).toFixed(0)}%) ở mẻ #${orderCode} → Cần quản lý xưởng xử lý`;
}
```

- Sending is a simple `POST` to `https://api.telegram.org/bot<TOKEN>/sendMessage` with `chat_id` and `text` — no extra SDK required, plain `fetch` is enough.
- The inline confirm-button (bonus feature from the brief) needs a Telegram webhook endpoint to receive button callbacks — treat as stretch goal, only after the core flow works end-to-end.

## 8. Frontend data flow

**Visual design & UX:** [`ui-guidelines.md`](./ui-guidelines.md) — brand-aligned với gomthuduc.vn, Kanban layout, Tailwind tokens.

- `lib/api.ts` centralizes `fetch` calls to `PUBLIC_API_BASE_URL` (backend URL).
- `KanbanBoard.tsx` polls `GET /api/orders` every 5–10s (`setInterval` + cleanup on unmount) and re-renders the 6 columns grouped by `currentStage`.
- `NewOrderForm.tsx` posts to `POST /api/orders`, shows a loading state while the AI call runs (can take a few seconds), then either shows the parsed result or an error/needs-review state.
- Clicking "advance stage" on a card calls `PATCH /api/orders/:id/stage` and optimistically updates local state, falling back to a re-fetch on error.

## 9. Environment variables

**`backend/.env.example`**

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gom_thu_duc
GEMINI_API_KEY=your_gemini_api_key
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_group_chat_id
PORT=4000
```

**`frontend/.env.example`**

```
PUBLIC_API_BASE_URL=http://localhost:4000
```

## 10. Database: Docker Postgres

Postgres runs locally via Docker instead of a hosted free tier. Add this to the **repo root** (not inside `backend/`, so it's the first thing visible):

**`docker-compose.yml`**

```yaml
services:
  postgres:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: gom_thu_duc
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

This makes `docker compose up -d` the single command a grader needs to get a working Postgres instance — no account signup, no cloud dependency, matches your `DATABASE_URL` above exactly.

## 11. Running locally (summary — full steps go in the root `README.md`)

```bash
# 1. Start Postgres
docker compose up -d

# 2. Backend (separate terminal)
cd backend
npm install
npx prisma migrate dev
npm run dev        # http://localhost:4000

# 3. Frontend (separate terminal)
cd frontend
npm install
npm run dev         # http://localhost:4321
```

## 12. Assumptions made in this document (MVP Scope)

- **Backend framework**: Express (not Fastify) — larger ecosystem, more tutorials/AI-assistant familiarity, fine for this scope.
- **ORM**: Prisma — good TypeScript ergonomics and migration workflow.
- **Database**: Postgres via Docker (`docker-compose.yml` at repo root), not a hosted free tier — simplest for local dev and for a grader to spin up with zero signup.
- **No authentication**: single shared view, per `business-spec.md` §8. For role-based auth, see [enhanced-features.md §5](./enhanced-features.md#5-user-management--role-based-authorization).
- **Forward-only stage transitions**: no rework/backward flow in MVP. For rework handling, see [enhanced-features.md §4](./enhanced-features.md#4-rework--scrap-handling).
- **Single shared Telegram group**: no per-order chat threads.
- **Order deletion is soft** (`deletedAt`), never a hard `DELETE FROM`.
- **Local-only run for demo**: deployment (e.g. Railway/Render for backend, Vercel for frontend) is a nice-to-have, not required for grading — the brief asks for a repo + README + video, not a live URL.
- **Order = Batch**: current model combines business request and production unit into one entity. For separation, see [enhanced-features.md §8](./enhanced-features.md#8-order-vs-batch-separation).
- **Auto-approval**: orders with valid AI extraction immediately enter production. For manager review, see [enhanced-features.md §1](./enhanced-features.md#1-manager-review--approval-workflow).
- **No capacity planning**: orders accepted regardless of workshop capacity. For feasibility checking, see [enhanced-features.md §2](./enhanced-features.md#2-feasibility--capacity-planning).

Adjust any of these and update this file if your implementation diverges — keep it as the source of truth while building.
