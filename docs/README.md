# Documentation Index — Ceramics Manufacturing Pipeline

> **Đề 2: Hệ Thống Điều Phối & Giám Sát Quy Trình Sản Xuất Xưởng Gốm**  
> Technical assignment for Gốm Thủ Đức

---

## Quick Navigation

### 📋 Core Documentation (MVP - Currently Implemented)

| Document | Purpose | Read When |
|----------|---------|-----------|
| **[business-spec.md](./business-spec.md)** | Business workflow: 6 production stages, AI extraction, QC rules, alert thresholds | Before any feature work |
| **[architecture.md](./architecture.md)** | Tech stack, repo layout, database schema, API contracts, environment setup | Before scaffolding code |
| **[ai-prompts.md](./ai-prompts.md)** | Gemini prompt design, JSON schema, post-processing logic, 8 regression test cases | Before implementing `ai.service.ts` |
| **[ui-guidelines.md](./ui-guidelines.md)** | Visual design system aligned with gomthuduc.vn brand, Kanban layout, UX patterns | Before frontend work (step 6) |
| **[telegram-bot-setup.md](./telegram-bot-setup.md)** | Hướng dẫn cấu hình Telegram Bot từ A–Z (@BotFather, permissions, webhook/polling) | Khi thiết lập bot & group chat |
| **[telegram-bot-user-guide.md](./telegram-bot-user-guide.md)** | Sổ tay hướng dẫn sử dụng bot cho Admin và Nhân viên (Nút bấm, lệnh chat, tạo đơn AI) | Khi vận hành điều phối qua Telegram |

### 🚀 Enhanced Specification (Full Scope - Not Yet Implemented)

| Document | Purpose | Status |
|----------|---------|--------|
| **[full-specification.md](./full-specification.md)** | Master document explaining MVP vs Full Spec, design principles, entity/workflow/API comparison | ⚠️ Reference for complete scope |
| **[enhanced-features.md](./enhanced-features.md)** | Detailed specs for 11 advanced features: Manager Review, Feasibility Planning, Rework/Scrap, User Management, Step State Machine, Telegram Webhook, Production Logs, Dashboard KPIs | 📝 Roadmap for future phases |

---

## Document Relationship

```
┌─────────────────────────────────────────────────────────────┐
│                  full-specification.md                      │
│         (Master reference: MVP ⟷ Full Spec mapping)        │
└──────────────────────┬──────────────────────────────────────┘
                       │
         ┌─────────────┴──────────────┐
         ↓                            ↓
┌────────────────────┐      ┌──────────────────────┐
│   MVP IMPLEMENTED  │      │ ENHANCED (NOT BUILT) │
│   (Core Docs)      │      │                      │
├────────────────────┤      ├──────────────────────┤
│ business-spec.md   │      │ enhanced-features.md │
│ architecture.md    │      │   ├─ Manager Review  │
│ ai-prompts.md      │      │   ├─ Feasibility     │
│ ui-guidelines.md   │      │   ├─ Rework/Scrap    │
│                    │      │   ├─ User Mgmt       │
│                    │      │   ├─ Fine-Grained    │
│                    │      │   │   Step States    │
│                    │      │   ├─ Telegram        │
│                    │      │   │   Webhook        │
│                    │      │   ├─ Order/Batch     │
│                    │      │   │   Separation     │
│                    │      │   ├─ Production Logs │
│                    │      │   ├─ Batch Hold/     │
│                    │      │   │   Cancel         │
│                    │      │   └─ Dashboard KPIs  │
└────────────────────┘      └──────────────────────┘
```

---

## Understanding Scope: MVP vs Full Spec

### Current MVP Implementation ✅

The **current codebase** implements a **simplified, demo-ready system** focused on:

1. **AI Order Extraction** — Natural language → structured data (Gemini integration)
2. **6-Stage Sequential Workflow** — Forward-only stage transitions with validation
3. **QC Defect Tracking** — 10% threshold-based critical alerts
4. **Telegram Notifications** — One-way alerts (send only)
5. **Real-time Kanban Board** — Polling-based status monitoring
6. **Audit Trail** — Stage logs and soft-delete preservation

**Why this scope?**
- 3-day build timeline for technical evaluation
- Demonstrates core competencies: AI integration, state management, real-time monitoring
- Intentionally avoids complexity that would obscure the core workflow

### Full Specification Scope 📋

The **original assignment document** describes a **production-ready Manufacturing Execution System (MES)** that would include:

- **Human-in-the-Loop Gates** — Manager approval before production, QC decision workflows
- **Capacity Planning** — Feasibility checks (FEASIBLE/AT_RISK/NOT_FEASIBLE)
- **Missing Fields Detection** — AI identifies gaps, user fills them interactively
- **Exception Handling** — Rework target selection, scrap quantity tracking
- **Role-Based Authorization** — MANAGER vs WORKER permissions, Telegram user mapping
- **Fine-Grained Step Control** — PENDING → IN_PROGRESS → COMPLETED/ON_HOLD/FAILED states
- **Interactive Telegram Control** — Bidirectional webhook with inline button actions
- **Order/Batch Separation** — Business request vs production execution units
- **Actor Tracking** — Who did what, when, and why (production logs)
- **Dashboard Analytics** — KPIs, cycle time, defect trends, capacity utilization

**Why not implemented in MVP?**
- These features target **enterprise workflow complexity** beyond demo scope
- Each adds 1-2 days of implementation (collectively: 3+ weeks)
- Core technical competence can be proven without them

---

## Reading Guide by Role

### For Evaluators (Grading This Assignment)

**Start here:**
1. Root [README.md](../README.md) — Project overview, setup instructions, video demo link
2. [business-spec.md](./business-spec.md) — What the system does (business logic)
3. [architecture.md](./architecture.md) — How it's built (tech decisions)
4. Run `/verify` command to validate implementation

**Then explore:**
- [ai-prompts.md](./ai-prompts.md) — AI integration design (rubric: 30 points)
- [full-specification.md](./full-specification.md) — Scope management transparency

### For Developers (Extending This System)

**Implementing MVP features:**
1. [business-spec.md](./business-spec.md) §1-8 — Current requirements
2. [architecture.md](./architecture.md) — DB schema, API contracts, tech stack
3. [ai-prompts.md](./ai-prompts.md) — AI service implementation details
4. [ui-guidelines.md](./ui-guidelines.md) — Design system, component patterns
5. Root [AGENTS.md](../AGENTS.md) — Build order, hard constraints, definition of done

**Adding enhanced features:**
1. [full-specification.md](./full-specification.md) — Design principles that apply to both MVP and Full Spec
2. [enhanced-features.md](./enhanced-features.md) — Pick a feature category (e.g., §4 Rework & Scrap)
3. Follow migration path in [full-specification.md](./full-specification.md) (§ Migration Path)

### For Product Owners (Understanding Scope)

**Quick overview:**
- [full-specification.md](./full-specification.md) §Executive Summary — 2-minute read
- [business-spec.md](./business-spec.md) §1-2 — Current workflow
- [enhanced-features.md](./enhanced-features.md) — Table of contents (feature roadmap)

**Deep dive:**
- [full-specification.md](./full-specification.md) §Workflow Comparison — MVP vs Full Spec workflows side-by-side

---

## Conflict Resolution Rules

If you find contradictions between documents, this is the precedence order:

1. **Root [AGENTS.md](../AGENTS.md)** — Hard constraints, non-negotiable rules (deadline, rubric, MVP scope)
2. **[business-spec.md](./business-spec.md)** — Current implemented business logic
3. **[architecture.md](./architecture.md)** — Current technical implementation
4. **[ai-prompts.md](./ai-prompts.md)** — AI service contract
5. **[full-specification.md](./full-specification.md)** — Overarching design principles
6. **[enhanced-features.md](./enhanced-features.md)** — Future features (informational only)

**Golden Rule:** If your code disagrees with these specs, **the specs win** unless you explicitly update them first (with commit message explaining why).

---

## Workflow Integration

### Agent-Driven Development

**Before any code work:**
```bash
# Read source of truth documents
1. Check AGENTS.md build order
2. Identify which step you're on (1-7)
3. Read corresponding docs/ file for that step
```

**After each major step:**
```bash
# Validate your work
/verify   # Runs .cursor/commands/verify.md
          # Checks: DB migrations, AI test cases, API smoke tests
```

### Update Discipline

When changing requirements or architecture:
1. **Update docs first** — Edit the relevant .md file(s)
2. **Commit docs separately** — Before implementation code
3. **Reference in code** — Comments like `// See business-spec.md §3.2`
4. **Run regression tests** — Especially `scripts/test-ai-extraction.ts` if touching AI logic

---

## Quick Start (For New Developers)

**Day 1 — Orientation:**
```bash
# Read in this order (45 min total)
1. Root README.md                    # 5 min — Project overview
2. docs/business-spec.md §1-2       # 10 min — What we're building
3. docs/architecture.md §1-5        # 15 min — Tech stack, DB, API
4. docs/full-specification.md       # 10 min — Scope boundaries
5. AGENTS.md                         # 5 min — Build rules
```

**Day 1 — Environment Setup:**
```bash
# Follow architecture.md §10 Local Development
docker compose up -d
cd backend && npm install && npx prisma migrate dev
cd frontend && npm install && npm run dev
```

**Day 2+ — Implementation:**
- Follow AGENTS.md build order (§ Thứ tự build)
- Read focused docs per step (ai-prompts.md for step 3, ui-guidelines.md for step 6)
- Run `/verify` after each step

---

## Maintenance Notes

### When to Update Each Document

| Document | Update When |
|----------|-------------|
| **business-spec.md** | Change MVP workflow rules, stage logic, QC thresholds |
| **architecture.md** | Change DB schema, add API endpoints, modify tech stack |
| **ai-prompts.md** | Change Gemini prompt, add/modify test cases, update post-processing |
| **ui-guidelines.md** | Change design tokens, add UI patterns |
| **full-specification.md** | Change design principles or scope boundaries |
| **enhanced-features.md** | Plan/prioritize future features |
| **This README** | Add new docs, change reading order, update conflict resolution rules |

### Version History

- **23 Aug 2026** — Documentation reorganization after receiving full specification document
  - Added `full-specification.md` (master scope document)
  - Added `enhanced-features.md` (11 advanced features not in MVP)
  - Updated `business-spec.md` and `architecture.md` with MVP status headers
  - Rewrote this README to clarify MVP vs Full Spec scope
- **22 Aug 2026** — Initial MVP documentation (business-spec, architecture, ai-prompts, ui-guidelines)

---

## External Resources

- **Brand Reference:** [gomthuduc.vn](https://gomthuduc.vn/) — Visual design inspiration (not workflow)
- **Gemini API Docs:** [ai.google.dev/gemini-api](https://ai.google.dev/gemini-api/docs) — Verify model aliases
- **Assignment Rubric:** See AGENTS.md — 40pts Core Logic, 30pts AI, 15pts Presentation, 15pts UI

---

**Questions or conflicts?** Start with [full-specification.md](./full-specification.md) §Document Organization for the big picture, then drill into specific docs per your needs.
