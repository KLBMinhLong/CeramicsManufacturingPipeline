# Ceramics Manufacturing Pipeline - Complete Specification

> **Document Type**: Master specification combining business requirements, technical architecture, and implementation guidance
> 
> **Status**: This document represents the FULL scope from the original technical assignment. The current MVP implementation is a simplified subset focused on core workflow demonstration.

## Document Organization

This specification is organized into focused documents:

1. **[business-spec.md](./business-spec.md)** - Business workflow, 6 production stages, AI extraction, QC rules (MVP IMPLEMENTED)
2. **[architecture.md](./architecture.md)** - Tech stack, database schema, API contracts, deployment (MVP IMPLEMENTED)
3. **[ai-prompts.md](./ai-prompts.md)** - AI prompt design, validation, regression tests (MVP IMPLEMENTED)
4. **[enhanced-features.md](./enhanced-features.md)** - Advanced features beyond MVP (NOT YET IMPLEMENTED)
5. **[ui-guidelines.md](./ui-guidelines.md)** - Design system, brand colors, UX patterns (MVP IMPLEMENTED)

---

## Executive Summary

### What This System Does

Digitizes the ceramic production workflow at Gốm Thủ Đức workshop:
- **Order Intake**: Natural language → AI extraction → structured data
- **Workflow**: 6-stage sequential production pipeline (forming → drying → decorating → glazing → firing → QC)
- **Monitoring**: Real-time Kanban board tracking each batch
- **Alerts**: Telegram notifications for stage completion and critical QC failures

### Current Implementation Status (MVP)

**✅ IMPLEMENTED (Core Features)**
- AI order extraction with Gemini
- 6-stage forward-only workflow
- QC defect tracking with 10% threshold alerts
- Telegram notifications (send only)
- Kanban board with real-time polling
- Order detail timeline and alerts feed
- Soft-delete audit trail

**❌ NOT IMPLEMENTED (Enhanced Features)**
- Manager approval workflow
- Feasibility/capacity checking
- Missing fields detection with human-in-loop
- Rework/scrap handling
- User/role management (MANAGER vs WORKER)
- Telegram webhook (receive actions)
- Order/Batch separation
- Step-level state machine (start/complete/hold/fail)
- Production logs with actor tracking
- Batch hold/cancel/override

---

## Scope Management

### MVP Philosophy (Current Implementation)

The current system demonstrates:
1. **End-to-end pipeline** from natural language input to completed production batch
2. **AI integration** with robust error handling and fallback
3. **State management** with server-side validation
4. **Real-time monitoring** via polling
5. **Exception alerting** via Telegram

### Full Specification Scope (This Document)

The complete system (as designed in the original assignment) would include:
- Human-in-the-loop approval gates
- Capacity planning and scheduling
- Fine-grained authorization and audit
- Exception handling workflows (rework, scrap)
- Interactive Telegram control

**Why the difference?**
- MVP targets 3-day build for demo/evaluation
- Full spec targets production-ready manufacturing execution system (MES)
- Current implementation proves core technical competence
- Enhanced features require workflow complexity that extends beyond demo scope

---

## Key Design Principles (Applies to Both MVP and Full Spec)

### 1. AI as Extraction Layer, Not Decision Layer

✅ **AI's job**: Read facts from text
- "200 bình gốm" → `quantity: 200`, `product_type: "vase"`
- "nung 1280°C" → `firing_temp_celsius: 1280`
- "gấp" → `explicitly_urgent: true`

❌ **AI does NOT**:
- Calculate clay estimate (backend formula)
- Decide priority (backend deadline math)
- Set default firing temperature (backend lookup table)

### 2. Backend Enforces Business Rules

- Stage transition validation (forward-only, sequential)
- QC threshold calculation (>10% triggers critical alert)
- Soft-delete only (audit trail preservation)
- Sanity bounds (temperature 800-1400°C, quantity ≤ 5000)

### 3. Never Drop Data

- Failed AI extraction → `status: needs_review`, save `aiRawResponse`
- Invalid transition → HTTP 400, no state change
- Telegram failure → log error, production transaction commits
- Duplicate action → idempotent/no-op

### 4. Human-in-the-Loop (Full Spec Only)

```
AI extraction → Validation → [Manager Review] → Production → [QC Decision] → Complete
                                     ↑                              ↑
                                Human Gate                     Human Gate
```

MVP simplifies by auto-approving valid extractions and not implementing rework flow.

---

## Core Entities

### MVP Data Model

```
Order (combines OrderRequest + ProductionBatch from full spec)
  ├── rawDescription (user input)
  ├── aiRawResponse (AI output)
  ├── productType, quantity, glazeType, etc. (extracted + computed)
  ├── currentStage (forming → ... → qc_packaging)
  ├── status (active | needs_review | completed)
  └── Relations:
      ├── stageLogs[] (audit trail)
      └── alerts[] (QC results)
```

### Full Spec Data Model

```
OrderRequest
  └── AIAnalysis (may regenerate multiple times)

ProductionBatch (created after Manager approval)
  ├── specificationSnapshot (immutable once approved)
  ├── ProductionStep[] (6 steps with individual states)
  ├── QCInspection[]
  ├── Rework[]
  ├── ProductionLog[] (actor, action, timestamp)
  └── Notification[]

User (role: MANAGER | WORKER)
  └── telegramUserId (for auth)
```

---

## Workflow Comparison

### MVP Workflow

```
User Input (natural language)
    ↓
AI Extraction
    ↓
[Schema Validation]
    ├── Valid → Create Order (status: active)
    └── Invalid → Create Order (status: needs_review)
    ↓
6 Sequential Stages (forward-only transitions)
    ↓
QC Check
    ├── Defect rate ≤ 10% → Info notification
    └── Defect rate > 10% → Critical alert
    ↓
[Manual] Mark as completed (no auto-transition from qc_packaging)
```

### Full Spec Workflow

```
User Input
    ↓
AI Extraction
    ↓
[Missing Fields Check]
    ├── Missing → NEEDS_INPUT → User fills → Re-validate
    └── Complete → Continue
    ↓
[Feasibility Check]
    ├── Capacity available → FEASIBLE
    ├── Tight deadline → AT_RISK
    └── Not achievable → NOT_FEASIBLE
    ↓
[Manager Review]
    ├── Approve → Create Batch
    ├── Edit → Recalculate → Approve
    ├── Reject → REJECTED
    └── Override (NOT_FEASIBLE) → OVERRIDDEN + reason → Create Batch
    ↓
Batch Creation (6 ProductionSteps initialized)
    ↓
Worker Execution (per step: PENDING → IN_PROGRESS → COMPLETED)
    ├── Can HOLD
    ├── Can FAIL → Alert
    └── Can start next step only if previous COMPLETED
    ↓
QC Inspection
    ├── PASS (defect ≤ threshold) → COMPLETED
    └── FAIL (defect > threshold) → Manager Decision
        ├── REWORK → Select target step → Retry workflow
        └── SCRAP → Record scrap quantity → Complete with reduced output
    ↓
Batch COMPLETED
```

---

## API Comparison

### MVP Endpoints (Implemented)

```
POST   /api/orders                    Create order (AI extraction)
GET    /api/orders                    List orders
GET    /api/orders/:id                Order detail
PATCH  /api/orders/:id/stage          Advance to next stage
POST   /api/orders/:id/qc-result      Log QC result
DELETE /api/orders/:id                Soft-delete
GET    /api/alerts                    List alerts
```

### Full Spec Endpoints (Not Implemented)

```
POST   /api/orders/:id/analyze        Trigger AI analysis
POST   /api/orders/:id/reanalyze      Regenerate if needed
POST   /api/orders/:id/approve        Manager approve
POST   /api/orders/:id/reject         Manager reject
POST   /api/orders/:id/override-feasibility  Manager override with reason
GET    /api/batches                   List production batches
POST   /api/batches/:id/steps/:stepId/start    Start step
POST   /api/batches/:id/steps/:stepId/complete Complete step
POST   /api/batches/:id/steps/:stepId/hold     Hold step
POST   /api/batches/:id/steps/:stepId/fail     Fail step
POST   /api/batches/:id/rework        Create rework
POST   /api/telegram/webhook          Receive Telegram actions
GET    /api/dashboard/summary         KPI/stats
```

---

## Testing Strategy

### MVP Testing

**Implemented:**
- ✅ 8 AI regression test cases (scripts/test-ai-extraction.ts)
- ✅ Manual API testing via frontend
- ✅ Transient error retry in AI service

**Missing:**
- ❌ Unit tests for business logic functions
- ❌ Integration tests for stage transitions
- ❌ E2E tests for full workflows

### Full Spec Testing Requirements

```
Unit Tests:
  - canTransition() - all valid/invalid combinations
  - estimateClayKg() - all product types + height variations
  - resolveFiringTemp() - glaze lookup + fallback
  - failsSanityCheck() - boundary conditions

Integration Tests:
  - Stage transition with validation failure
  - QC defect rate calculation
  - Telegram notification retry
  - Soft-delete filter correctness

E2E Tests:
  - Happy path: order → AI → stages → QC pass → complete
  - Missing fields → needs_input → fill → continue
  - Not feasible → manager override → create batch
  - QC fail → rework → complete
  - Telegram action authorization

Edge Cases (from spec §16):
  - Thiếu quantity → NEEDS_INPUT
  - Capacity gần full → AT_RISK
  - Worker skip step → Reject
  - Double Complete → Idempotent
  - Telegram user wrong role → Unauthorized
```

---

## Migration Path (MVP → Full Spec)

If extending the MVP to full spec:

### Phase 1: Data Model Extension
- Add `User` table (id, role, telegramUserId)
- Split `Order` into `OrderRequest` + `ProductionBatch`
- Add `ProductionStep` (separate from batch)
- Add `AIAnalysis`, `Rework`, `CapacityConfig`

### Phase 2: Workflow Gates
- Implement `NEEDS_INPUT` detection + UI for filling
- Implement feasibility engine (capacity check)
- Add Manager approval endpoints + UI

### Phase 3: Fine-Grained Step Control
- Step state machine (PENDING → IN_PROGRESS → COMPLETED/FAILED/ON_HOLD)
- Authorization per step (worker assignment)
- Start/complete tracking with timestamps

### Phase 4: Exception Handling
- Rework target step selection + workflow reset
- Scrap quantity tracking
- Manager override with reason logging

### Phase 5: Telegram Bidirectional
- Webhook endpoint + signature verification
- Inline button action handling
- User role resolution from Telegram ID

---

## Conclusion

**Current MVP** demonstrates:
- ✅ AI integration competence
- ✅ State machine implementation
- ✅ Real-time monitoring
- ✅ Exception alerting
- ✅ Clean architecture

**Full Specification** extends to:
- Human-in-the-loop gates
- Capacity planning
- Fine-grained authorization
- Rework/scrap workflows
- Interactive control

Both are valid systems for their intended scope. The MVP proves technical execution; the full spec addresses enterprise manufacturing requirements.

---

## References

- [business-spec.md](./business-spec.md) - Current MVP business logic
- [enhanced-features.md](./enhanced-features.md) - Full spec features not yet implemented
- [architecture.md](./architecture.md) - Technical implementation details
- Original assignment document (Ceramics-Manufacturing-Pipeline-Specification.docx)
