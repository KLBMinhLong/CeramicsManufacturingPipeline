# Enhanced Features (Implemented & Roadmap)

> **Status**: 5/11 features IMPLEMENTED (95-100% complete)
> - ✅ Manager Approval (90%)
> - ✅ Feasibility & Capacity Planning (100%)  
> - ✅ Missing Fields Detection & Human-in-Loop (100%)
> - ✅ Rework/Scrap Handling (100%)
> - ✅ Production Logs & Actor Tracking (100%)
> 
> **Active Branch**: `feature/enhanced-production-pipeline`
> 
> **Purpose**: Roadmap for extending the system from demo/evaluation scope to production-ready manufacturing execution system (MES).

---

## Table of Contents

1. [Manager Review & Approval Workflow](#1-manager-review--approval-workflow)
2. [Feasibility & Capacity Planning](#2-feasibility--capacity-planning)
3. [Missing Fields Detection & Human-in-Loop](#3-missing-fields-detection--human-in-loop)
4. [Rework & Scrap Handling](#4-rework--scrap-handling)
5. [User Management & Role-Based Authorization](#5-user-management--role-based-authorization)
6. [Fine-Grained Step State Machine](#6-fine-grained-step-state-machine)
7. [Telegram Webhook & Bidirectional Control](#7-telegram-webhook--bidirectional-control)
8. [Order vs Batch Separation](#8-order-vs-batch-separation)
9. [Production Log & Actor Tracking](#9-production-log--actor-tracking)
10. [Batch Hold, Cancel, and Override](#10-batch-hold-cancel-and-override)
11. [Dashboard KPIs & Reporting](#11-dashboard-kpis--reporting)

---

## 1. Manager Review & Approval Workflow

### Current MVP Behavior

Orders with valid AI extraction are **auto-approved** and immediately enter production:
```
AI extraction success → Create Order (status: active) → Start at forming stage
```

### Enhanced Behavior

Orders must pass through Manager review before production starts:

```
AI extraction → Validation → Order (status: READY_FOR_REVIEW)
                                          ↓
                             [Manager Review Screen]
                                          ↓
                    ┌─────────────────────┼─────────────────────┐
                    ↓                     ↓                     ↓
                APPROVE                  EDIT                REJECT
                    ↓                     ↓                     ↓
             Create Batch          Update fields →        Set REJECTED
                                   Recalculate →           (archive)
                                   Review again
```

### Why This Matters

- **Quality gate**: Prevents bad orders from consuming production capacity
- **Audit trail**: Explicit approval creates accountability
- **Flexibility**: Manager can adjust quantities, deadlines, or specifications before committing

### Implementation Requirements

**Database:**
```prisma
enum OrderStatus {
  DRAFT
  ANALYZING
  NEEDS_INPUT
  READY_FOR_REVIEW  // ← New state
  APPROVED          // ← New state
  REJECTED          // ← New state
  CANCELLED
}

model Order {
  // ...existing fields
  approvedBy     String?   // User ID
  approvedAt     DateTime?
  rejectedBy     String?
  rejectedAt     DateTime?
  rejectionReason String?
}
```

**API Endpoints:**
```
POST /api/orders/:id/approve
  Body: { note?: string }
  Returns: Order
  Side effects:
    - Set status = APPROVED
    - Set approvedBy, approvedAt
    - Create ProductionBatch
    - Log approval action

POST /api/orders/:id/reject
  Body: { reason: string }
  Returns: Order
  Side effects:
    - Set status = REJECTED
    - Set rejectedBy, rejectedAt, rejectionReason
    - Log rejection

PATCH /api/orders/:id/edit
  Body: { quantity?, deadline_days?, firing_temp?, ... }
  Returns: Order
  Side effects:
    - Update fields
    - Recalculate feasibility, clay estimate, priority
    - Keep status = READY_FOR_REVIEW (needs re-approval if feasibility changes)
```

**UI Screens:**

1. **Manager Review Screen** (`/orders/:id/review`)
   - Show raw input, extracted fields side-by-side
   - Inline edit for each field
   - Feasibility indicator (green/yellow/red)
   - Missing fields warning
   - Approve / Reject / Edit buttons

2. **Orders List filtering**
   - Tab: "Pending Review" (count badge)
   - Sort by: priority, deadline, created date

---

## 2. Feasibility & Capacity Planning

### Current MVP Behavior

**No capacity checking** - all orders are accepted regardless of deadline or workshop capacity.

### Enhanced Behavior

Before approval, system calculates if the order can be fulfilled:

```
Order quantity + deadline
        ↓
Capacity Engine
        ↓
    ┌───┴───┬─────────┬──────────────┐
    ↓       ↓         ↓              ↓
 FEASIBLE AT_RISK NOT_FEASIBLE OVERRIDDEN
   (OK)   (Warn)   (Block)      (Manager bypass)
```

### Feasibility Logic

**Example calculation:**

```typescript
// Input
const order = { quantity: 200, deadline_days: 3 };
const capacityConfig = {
  forming: 100,          // pieces/day
  drying_trimming: 150,
  decorating: 120,
  glazing: 150,
  firing: 200,           // pieces/batch
  qc_packaging: 200,
};

// Calculate minimum time required
const bottleneck = Math.max(
  200 / 100,  // forming: 2 days
  200 / 120,  // decorating: 1.67 days (bottleneck!)
  ...
);
// bottleneck = 2 days

// Compare with deadline
if (bottleneck <= deadline_days * 0.7) {
  return "FEASIBLE";  // Has buffer
} else if (bottleneck <= deadline_days) {
  return "AT_RISK";   // Tight but possible
} else {
  return "NOT_FEASIBLE";  // Cannot meet deadline
}
```

**Committed quantity tracking:**
```typescript
// For each stage, track occupied capacity
const committedQuantity = await prisma.batch.aggregate({
  where: {
    status: { in: ["IN_PROGRESS", "CREATED"] },
    currentStage: stage,
    deadline: { gte: new Date(), lte: deadline },
  },
  _sum: { quantity: true },
});

const availableCapacity = dailyCapacity - committedQuantity;
```

### Implementation Requirements

**Database:**
```prisma
model CapacityConfig {
  id          String @id @default(uuid())
  stepType    Stage
  dailyCapacity Int?
  batchCapacity Int?
  active      Boolean @default(true)
  @@unique([stepType])
}

model Order {
  // ...existing
  feasibilityStatus String? // FEASIBLE | AT_RISK | NOT_FEASIBLE | OVERRIDDEN
  feasibilityNote   String?
  overriddenBy      String?
  overrideReason    String?
}
```

**API Endpoints:**
```
GET /api/feasibility/check/:orderId
  Returns: {
    status: "FEASIBLE" | "AT_RISK" | "NOT_FEASIBLE",
    bottleneck: { stage: "decorating", required_days: 1.67 },
    available_days: 3,
    warnings: ["Decorating capacity at 85%"]
  }

POST /api/orders/:id/override-feasibility
  Body: { reason: string }
  Authorization: Manager only
  Returns: Order (feasibilityStatus = OVERRIDDEN)
```

**UI:**
- Feasibility indicator on review screen
  - 🟢 Green: FEASIBLE
  - 🟡 Yellow: AT_RISK (show warning, allow approve)
  - 🔴 Red: NOT_FEASIBLE (require override + reason)
- Override modal with reason text field

---

## 3. Missing Fields Detection & Human-in-Loop

### Current MVP Behavior

AI extraction either **succeeds** (all fields populated) or **fails** (status: needs_review, placeholder values).

No guidance on *what* is missing.

### Enhanced Behavior

System detects **which specific fields are missing** and prompts user to fill them:

```
AI extraction → Missing fields: [deadline, firing_temp]
                        ↓
               Order (status: NEEDS_INPUT)
                        ↓
             UI shows form with 2 fields
                        ↓
               User fills deadline=10, temp=1280
                        ↓
               Re-validate → status: READY_FOR_REVIEW
```

### Implementation Requirements

**AI Output Schema Update:**
```typescript
export const AiOutputSchema = z.object({
  // ...existing fields
  missingFields: z.array(z.string()),  // ← New field
  warnings: z.array(z.string()),       // ← New field
});

// Example AI output
{
  "product_type": "vase",
  "quantity": 200,
  "glaze_type_raw": "men lam",
  "firing_temp_celsius": null,  // ← Missing
  "deadline_days": null,         // ← Missing
  "missingFields": ["firing_temp_celsius", "deadline_days"],
  "warnings": ["No deadline specified - may delay scheduling"]
}
```

**Prompt Update:**
Add instruction to AI:
```
If any REQUIRED field cannot be extracted, list it in "missingFields" array.
If information seems ambiguous or unusual, add a note to "warnings" array.

Required fields: product_type, quantity, glaze_type_raw
Conditionally required: firing_temp_celsius (if not inferrable from glaze), deadline_days
```

**Database:**
```prisma
enum OrderStatus {
  // ...
  NEEDS_INPUT  // ← New state
}

model Order {
  missingFields Json? // Store array of field names
  warnings      Json? // Store array of warning messages
}
```

**API:**
```
PATCH /api/orders/:id/fill-missing
  Body: {
    firing_temp_celsius: 1280,
    deadline_days: 10
  }
  Returns: Order
  Side effects:
    - Update fields
    - Recalculate clay estimate, priority, feasibility
    - If missingFields now empty → status = READY_FOR_REVIEW
```

**UI:**
- **Missing Fields Form** (`/orders/:id/fill-missing`)
  - Show only the missing fields
  - Each field has:
    - Label + help text
    - Input (number, text, select)
    - Validation
  - Submit → Call `/fill-missing` endpoint
  - On success → Redirect to review screen

---

## 4. Rework & Scrap Handling

### Current MVP Behavior

QC creates alert if defect rate > 10%, but **no workflow** for actually handling the defective pieces.

Batch stays at `qc_packaging` stage forever.

### Enhanced Behavior

When QC fails, Manager must decide:

```
QC Inspection → defectCount / quantity > 10%
                        ↓
              QC Status = FAIL
                        ↓
            [Manager Decision Screen]
                        ↓
         ┌──────────────┴───────────────┐
         ↓                              ↓
    REWORK (retry)                 SCRAP (discard)
         ↓                              ↓
Select target step           Record scrap quantity
(e.g. glazing)                Reduce output quantity
         ↓                              ↓
Reset batch to that step      Complete batch
Retry workflow →             (passed qty only)
```

### Rework Logic

**Rules:**
- Can only rework to **valid previous steps** (not arbitrary)
- For glaze defect → rework from `glazing`
- For shape defect → rework from `forming`
- Rework creates new `Rework` record (audit)
- Rework quantity tracked separately

**Example:**
```
Batch #GOM-88: 200 pieces
QC finds: 24 cracked glaze → 12% defect rate
Manager decides: REWORK 24 pieces from glazing

System actions:
1. Create Rework(batchId, quantity=24, targetStep=glazing, reason="cracked glaze")
2. Update Batch(currentStage=glazing, status=IN_PROGRESS, note="Rework 24 pieces")
3. Log: "Manager initiated rework of 24 pieces to glazing"
4. Alert workers via Telegram
```

**Batch then flows:**
```
glazing → firing → qc_packaging again → hopefully PASS this time
```

### Implementation Requirements

**Database:**
```prisma
model Rework {
  id          String   @id @default(uuid())
  batchId     String
  batch       Batch    @relation(fields: [batchId], references: [id])
  quantity    Int
  targetStep  Stage
  reason      String
  createdBy   String   // Manager who decided
  createdAt   DateTime @default(now())
  resolvedAt  DateTime?
  status      String   @default("PENDING") // PENDING | IN_PROGRESS | COMPLETED
}

model Batch {
  // ...
  reworks  Rework[]
  scrapQty Int @default(0)
}
```

**API:**
```
POST /api/batches/:id/rework
  Body: {
    quantity: 24,
    targetStep: "glazing",
    reason: "cracked glaze"
  }
  Authorization: Manager only
  Returns: Rework
  Side effects:
    - Create Rework record
    - Update Batch(currentStage = targetStep, status = IN_PROGRESS)
    - Create ProductionLog
    - Send Telegram notification

POST /api/batches/:id/scrap
  Body: {
    quantity: 24,
    reason: "unfixable cracks"
  }
  Authorization: Manager only
  Returns: Batch
  Side effects:
    - Increment Batch.scrapQty
    - If (quantity - scrapQty) acceptable → Mark COMPLETED
    - Create ProductionLog
```

**UI:**
- **QC Decision Modal** (triggered when QC defect > threshold)
  - Show: "24/200 pieces failed (12%)"
  - Options:
    - [ ] Rework → Select target step dropdown + reason textarea
    - [ ] Scrap → Reason textarea
    - [ ] Accept with reduced output (if policy allows)
  - Submit → Call appropriate endpoint

---

## 5. User Management & Role-Based Authorization

### Current MVP Behavior

**No authentication** - single shared view.

### Enhanced Behavior

Two roles with different permissions:

| Action | MANAGER | WORKER |
|--------|---------|--------|
| Create order | ✅ | ❌ |
| Review/approve order | ✅ | ❌ |
| Start/complete step | ✅ | ✅ |
| Submit QC | ✅ | ✅ (if assigned) |
| Rework/scrap decision | ✅ | ❌ |
| Override feasibility | ✅ | ❌ |
| View all batches | ✅ | ✅ (assigned only) |
| Delete order | ✅ | ❌ |

### Implementation Requirements

**Database:**
```prisma
enum UserRole {
  MANAGER
  WORKER
}

model User {
  id            String   @id @default(uuid())
  name          String
  email         String?  @unique
  role          UserRole
  telegramUserId String? @unique // For Telegram auth
  active        Boolean  @default(true)
  createdAt     DateTime @default(now())
}

model ProductionStep {
  // ...
  assignedUserId String?
  assignedUser   User?   @relation(fields: [assignedUserId], references: [id])
}
```

**Authorization Middleware:**
```typescript
// backend/src/middleware/auth.ts
export function requireRole(role: UserRole) {
  return (req, res, next) => {
    const user = req.user; // From session/JWT
    if (!user || user.role !== role) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  };
}

// Usage
router.post("/orders/:id/approve", requireRole("MANAGER"), approveOrder);
router.post("/batches/:id/steps/:stepId/start", authenticate, startStep);
// authenticate = any logged-in user, then check assignment in handler
```

**Telegram User Mapping:**
```typescript
// When receiving Telegram callback
const telegramUserId = callbackQuery.from.id;
const user = await prisma.user.findUnique({
  where: { telegramUserId: String(telegramUserId) }
});

if (!user) {
  return bot.answerCallbackQuery(callbackQuery.id, {
    text: "You are not registered in the system",
    show_alert: true
  });
}

// Check authorization
if (action === "approve" && user.role !== "MANAGER") {
  return bot.answerCallbackQuery(callbackQuery.id, {
    text: "Only managers can approve orders",
    show_alert: true
  });
}
```

**UI:**
- **Demo User Switcher** (since no real auth in MVP)
  - Dropdown: [ MANAGER | WORKER ]
  - Stores in localStorage
  - All API calls send `X-Demo-User-Role: MANAGER` header
  - Backend respects this in non-production mode

---

## 6. Fine-Grained Step State Machine

### Current MVP Behavior

Batch has `currentStage` (which stage it's at).

No tracking of:
- When a step **started**
- Who is **working on it**
- Whether it's **paused**

### Enhanced Behavior

Each ProductionStep is a separate entity with its own state:

```
ProductionStep states:
  PENDING → IN_PROGRESS → COMPLETED
             ↓             ↑
          ON_HOLD ────────┘
             ↓
           FAILED
```

**Rules:**
- Worker must **Start** step before marking it complete
- While IN_PROGRESS, can **Hold** (pause)
- Can **Resume** from ON_HOLD back to IN_PROGRESS
- If FAILED → Manager investigates → may allow retry or rework

### Implementation Requirements

**Database:**
```prisma
enum StepStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  ON_HOLD
  FAILED
}

model ProductionStep {
  id          String     @id @default(uuid())
  batchId     String
  batch       Batch      @relation(fields: [batchId], references: [id])
  stepType    Stage
  sequence    Int        // 1-6
  status      StepStatus @default(PENDING)
  assignedUserId String?
  startedAt   DateTime?
  completedAt DateTime?
  failedAt    DateTime?
  failureReason String?
  note        String?
  createdAt   DateTime   @default(now())

  @@unique([batchId, stepType])
}

model Batch {
  // Remove currentStage, derive from steps instead
  steps ProductionStep[]
}
```

**API:**
```
POST /api/batches/:id/steps/:stepId/start
  Body: { note?: string }
  Returns: ProductionStep
  Preconditions:
    - step.status === PENDING
    - previous step status === COMPLETED (or this is first step)
  Side effects:
    - Set status = IN_PROGRESS, startedAt = now()
    - Create ProductionLog

POST /api/batches/:id/steps/:stepId/complete
  Body: { note?: string }
  Returns: ProductionStep
  Preconditions:
    - step.status === IN_PROGRESS
  Side effects:
    - Set status = COMPLETED, completedAt = now()
    - Unlock next step (set to PENDING if was waiting)
    - Send Telegram notification

POST /api/batches/:id/steps/:stepId/hold
  Body: { reason: string }
  Returns: ProductionStep
  Side effects:
    - Set status = ON_HOLD
    - Create ProductionLog

POST /api/batches/:id/steps/:stepId/resume
  Returns: ProductionStep
  Preconditions:
    - step.status === ON_HOLD
  Side effects:
    - Set status = IN_PROGRESS

POST /api/batches/:id/steps/:stepId/fail
  Body: { reason: string }
  Returns: ProductionStep
  Side effects:
    - Set status = FAILED, failedAt = now(), failureReason
    - Create critical alert
    - Notify manager
```

**UI:**
- **Step Execution Screen** (`/batches/:id/steps/:stepId`)
  - Show step details, batch info
  - Action buttons (context-aware):
    - If PENDING + previous complete → [Start Step]
    - If IN_PROGRESS → [Complete Step] [Hold] [Report Failure]
    - If ON_HOLD → [Resume] [Report Failure]
    - If FAILED → (Manager only) [Allow Retry]
  - Timer showing elapsed time since start
  - Note field for completion

---

## 7. Telegram Webhook & Bidirectional Control

### Current MVP Behavior

**One-way** communication:
- Backend → Telegram (send notifications only)

### Enhanced Behavior

**Two-way** communication:
- Backend → Telegram (send with inline buttons)
- Telegram → Backend (receive button clicks)

**Example flow:**
```
Backend sends:
  "Mẻ gốm #GOM-88 ready for glazing"
  [Start Glazing] [Report Issue]

Worker taps [Start Glazing] on Telegram

Telegram sends callback to webhook:
  POST https://api.example.com/telegram/webhook
  {
    "callback_query": {
      "id": "...",
      "from": { "id": 123456 },
      "data": "start_step:batch-uuid:glazing"
    }
  }

Backend:
  1. Verify signature
  2. Parse data → extract batch ID + action
  3. Look up user by telegram ID
  4. Check authorization (is this user assigned to this step?)
  5. If authorized → Start step
  6. Send confirmation: "✅ You started glazing for #GOM-88"
  7. Update Kanban board (real-time event)
```

### Implementation Requirements

**Telegram Bot Setup:**
```bash
# Set webhook URL
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://api.example.com/telegram/webhook"}'
```

**API Endpoint:**
```typescript
// POST /api/telegram/webhook
export async function handleTelegramWebhook(req, res) {
  // 1. Verify it's really from Telegram (signature check)
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (req.headers['x-telegram-bot-api-secret-token'] !== secretToken) {
    return res.status(403).send();
  }

  const update = req.body;

  // 2. Handle callback query (button click)
  if (update.callback_query) {
    const { from, data } = update.callback_query;
    const telegramUserId = from.id;

    // 3. Resolve user
    const user = await prisma.user.findUnique({
      where: { telegramUserId: String(telegramUserId) }
    });

    if (!user) {
      return bot.answerCallbackQuery(update.callback_query.id, {
        text: "You are not registered",
        show_alert: true
      });
    }

    // 4. Parse action
    const [action, batchId, stepType] = data.split(":");

    // 5. Execute action with authorization
    try {
      switch (action) {
        case "start_step":
          await startStep(batchId, stepType, user.id);
          await bot.answerCallbackQuery(update.callback_query.id, {
            text: `✅ Started ${stepType}`
          });
          break;
        case "complete_step":
          await completeStep(batchId, stepType, user.id);
          await bot.answerCallbackQuery(update.callback_query.id, {
            text: `✅ Completed ${stepType}`
          });
          break;
        // ... more actions
      }
    } catch (error) {
      await bot.answerCallbackQuery(update.callback_query.id, {
        text: `❌ ${error.message}`,
        show_alert: true
      });
    }
  }

  res.status(200).send("OK");
}
```

**Telegram Message with Buttons:**
```typescript
await bot.sendMessage(chatId, 
  "🟠 Mẻ gốm #GOM-88 - GLAZING READY\nProduct: Bình gốm\nQuantity: 200",
  {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "Start Glazing", callback_data: "start_step:batch-uuid:glazing" }
        ],
        [
          { text: "Report Issue", callback_data: "report_issue:batch-uuid:glazing" }
        ]
      ]
    }
  }
);
```

---

## 8. Order vs Batch Separation

### Current MVP Behavior

**Order = Batch** (one entity does both jobs).

### Enhanced Behavior

**Order** = Business request
**Batch** = Production execution unit

**Why separate?**
- One Order might create **multiple Batches** (if quantity too large, split across weeks)
- Order can be **edited/cancelled** before approval without affecting in-flight production
- Batch has immutable `specificationSnapshot` (locked at approval time)

### Implementation Requirements

**Database:**
```prisma
model OrderRequest {
  id              String   @id @default(uuid())
  orderCode       String   @unique  // GOM-88
  rawDescription  String
  aiAnalysisId    String?
  status          OrderStatus @default(DRAFT)
  createdAt       DateTime @default(now())
  createdBy       String

  analyses AIAnalysis[]
  batches  ProductionBatch[]
}

model AIAnalysis {
  id              String   @id @default(uuid())
  orderId         String
  order           OrderRequest @relation(fields: [orderId], references: [id])
  rawResponse     Json
  parsedJson      Json
  status          String   // VALID | INVALID | NEEDS_REVIEW
  missingFields   Json?
  warnings        Json?
  model           String   // "gemini-3.6-flash"
  createdAt       DateTime @default(now())
}

model ProductionBatch {
  id                    String   @id @default(uuid())
  batchCode             String   @unique  // GOM-88-B1 (if order split)
  orderId               String
  order                 OrderRequest @relation(fields: [orderId], references: [id])
  specificationSnapshot Json     // Locked copy of approved spec
  quantity              Int
  priority              Priority
  deadline              DateTime?
  feasibilityStatus     String?
  status                String   @default(CREATED)
  createdAt             DateTime @default(now())

  steps    ProductionStep[]
  qc       QCInspection[]
  reworks  Rework[]
  logs     ProductionLog[]
  alerts   Alert[]
}
```

**Workflow:**
```
1. User creates OrderRequest
2. AI analyzes → AIAnalysis record
3. Manager reviews → Approves OrderRequest
4. System creates ProductionBatch with specificationSnapshot
5. Workers execute ProductionBatch
6. Batch completes → OrderRequest shows progress (1/1 batches complete)
```

---

## 9. Production Log & Actor Tracking

### Current MVP Behavior

Only `StageLog` (from_stage → to_stage).

No record of:
- **Who** performed action
- **Why** (reason for override/reject)
- Non-stage actions (hold, fail, rework)

### Enhanced Behavior

Every significant action creates a `ProductionLog`:

```typescript
{
  id: "uuid",
  batchId: "batch-uuid",
  actorType: "USER | SYSTEM",
  actorId: "user-uuid",
  action: "STEP_STARTED | STEP_COMPLETED | BATCH_CREATED | QC_FAILED | REWORK_INITIATED | ...",
  stepType: "glazing" | null,
  message: "Worker John started glazing",
  severity: "INFO | WARNING | ERROR | CRITICAL",
  metadata: { ... },  // JSON with action-specific details
  createdAt: "2026-08-23T10:00:00Z"
}
```

### Implementation Requirements

**Database:**
```prisma
enum ActorType {
  USER
  SYSTEM
}

enum ActionType {
  BATCH_CREATED
  STEP_STARTED
  STEP_COMPLETED
  STEP_HELD
  STEP_FAILED
  QC_SUBMITTED
  QC_PASSED
  QC_FAILED
  REWORK_INITIATED
  REWORK_COMPLETED
  SCRAP_RECORDED
  BATCH_COMPLETED
  BATCH_CANCELLED
  OVERRIDE_FEASIBILITY
  MANAGER_APPROVED
  MANAGER_REJECTED
}

model ProductionLog {
  id        String     @id @default(uuid())
  batchId   String
  batch     Batch      @relation(fields: [batchId], references: [id])
  actorType ActorType
  actorId   String?    // User ID or null for SYSTEM
  actor     User?      @relation(fields: [actorId], references: [id])
  action    ActionType
  stepType  Stage?
  message   String
  severity  String     @default("INFO")
  metadata  Json?
  createdAt DateTime   @default(now())

  @@index([batchId, createdAt])
}
```

**Usage:**
```typescript
// Every service method that changes state
await createProductionLog({
  batchId: batch.id,
  actorType: "USER",
  actorId: req.user.id,
  action: "STEP_COMPLETED",
  stepType: "glazing",
  message: `${req.user.name} completed glazing`,
  severity: "INFO",
  metadata: { note: "Smooth finish" }
});
```

**UI:**
- **Batch Timeline** (vertical timeline component)
  - Icons for each action type
  - Actor name + avatar
  - Timestamp (relative: "2 hours ago")
  - Expandable metadata

---

## 10. Batch Hold, Cancel, and Override

### Current MVP Behavior

Once created, batch must complete or stay stuck.

No way to:
- **Pause** production temporarily
- **Cancel** if no longer needed
- **Override** rules in exceptional cases

### Enhanced Behavior

**Batch States:**
```
CREATED → IN_PROGRESS → QC_PENDING → COMPLETED
            ↓             ↓
         ON_HOLD      CANCELLED
```

**Actions:**
- **Hold**: Pause all steps, free up capacity
  - Requires: Manager approval + reason
  - Effect: All PENDING/IN_PROGRESS steps → ON_HOLD
  - Can resume later
  
- **Cancel**: Abandon batch entirely
  - Requires: Manager approval + reason
  - Effect: Set status = CANCELLED, soft-delete
  - Cannot resume
  
- **Override**: Bypass validation rules
  - Example: Proceed despite NOT_FEASIBLE
  - Requires: Manager role + explicit reason
  - Logs override in audit trail

### Implementation Requirements

**API:**
```
POST /api/batches/:id/hold
  Body: { reason: string }
  Authorization: Manager
  Returns: Batch
  Side effects:
    - Set batch.status = ON_HOLD
    - Set all steps.status IN_PROGRESS → ON_HOLD
    - Create ProductionLog
    - Send Telegram notification

POST /api/batches/:id/resume
  Authorization: Manager
  Returns: Batch
  Side effects:
    - Set batch.status = IN_PROGRESS
    - Set steps ON_HOLD → back to IN_PROGRESS or PENDING
    - Create ProductionLog

POST /api/batches/:id/cancel
  Body: { reason: string }
  Authorization: Manager
  Returns: Batch
  Side effects:
    - Set batch.status = CANCELLED, cancelledAt = now()
    - Set all steps → CANCELLED
    - Create ProductionLog
    - Send Telegram notification
```

---

## 11. Dashboard KPIs & Reporting

### Current MVP Behavior

Only Kanban board (current state view).

No metrics:
- Batch completion rate
- Average cycle time
- Defect rate trends
- Capacity utilization

### Enhanced Behavior

**Dashboard Summary Screen** with KPIs:

```
┌─────────────────────────────────────────────────┐
│ Dashboard - Gốm Thủ Đức                         │
├─────────────────────────────────────────────────┤
│                                                 │
│ 📊 Production Overview (Last 30 Days)          │
│                                                 │
│  • Batches Completed: 24                       │
│  • Batches In Progress: 8                      │
│  • Batches On Hold: 2                          │
│  • Average Cycle Time: 7.2 days                │
│  • Overall Defect Rate: 4.8%                   │
│                                                 │
│ ⚠️  Critical Alerts: 3                         │
│  - #GOM-92: QC defect 12% (2h ago)            │
│  - #GOM-87: Deadline at risk (5h ago)         │
│  - #GOM-85: Step failed (1d ago)              │
│                                                 │
│ 🏭 Capacity Utilization (Today)                │
│  Forming:     ████████░░ 80%                   │
│  Decorating:  ██████████ 95% ⚠️                │
│  Glazing:     ██████░░░░ 60%                   │
│  Firing:      ████░░░░░░ 45%                   │
│                                                 │
└─────────────────────────────────────────────────┘
```

**Implementation:**
```
GET /api/dashboard/summary
  Returns: {
    batches: {
      completed_30d: 24,
      in_progress: 8,
      on_hold: 2,
      cancelled_30d: 1
    },
    metrics: {
      avg_cycle_time_days: 7.2,
      defect_rate_30d: 0.048,
      on_time_completion_rate: 0.85
    },
    critical_alerts: Alert[],
    capacity: {
      forming: { used: 80, available: 100 },
      ...
    }
  }
```

---

## Conclusion

These enhanced features represent the **full scope** from the original specification. Implementing them would transform the system from a demo/evaluation project into a production-ready Manufacturing Execution System (MES).

**Priority order for implementation:**
1. Manager approval workflow (prevents bad orders)
2. User management + authorization (security)
3. Feasibility checking (prevents over-commitment)
4. Fine-grained step tracking (better monitoring)
5. Rework/scrap handling (exception resolution)
6. Telegram webhook (improved UX)
7. Dashboard KPIs (visibility)
8. Order/Batch separation (scalability)

**MVP vs Full Spec:**
- MVP proves technical execution
- Full spec addresses enterprise requirements

Both are valid for their intended scope.
