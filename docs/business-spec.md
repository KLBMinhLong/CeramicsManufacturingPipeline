# Business Specification — Ceramics Workshop Pipeline System (MVP)

> **Document Status**: This describes the **IMPLEMENTED MVP** (Minimum Viable Product) scope
> 
> **For Full Specification**: See [full-specification.md](./full-specification.md) for complete feature set
> 
> **For Enhanced Features**: See [enhanced-features.md](./enhanced-features.md) for features not yet implemented
>
> **Note on sourcing**: This document is derived from the technical assignment brief provided by Gốm Thủ Đức (Ceramics Manufacturing Pipeline challenge) plus standard handmade-ceramics production domain knowledge.

## 1. Company context

- **Company**: Gốm Thủ Đức — a ceramics workshop/manufacturer.
- **Domain**: Handmade/semi-handmade ceramics production (vases, bowls, decorative pottery), produced in batches ("mẻ gốm") that move through a fixed sequence of physical production stages.
- **Problem being solved**: Orders currently flow through the workshop with limited visibility — staff and managers don't have a single place to see what stage each batch is at, and issues (e.g. cracked glaze after firing) aren't surfaced quickly. This system digitizes intake, tracks stage progress, and pushes real-time alerts to a chat channel.

## 2. Production pipeline (6 stages)

The physical workflow is fixed and sequential — every batch passes through all 6 stages in order, no skipping.

| # | Stage (VN) | Stage (EN) | Stage code (enum) | What happens |
|---|---|---|---|---|
| 1 | Tạo hình mộc | Forming | `forming` | Wet clay is shaped into the raw form (by hand or mold) |
| 2 | Phơi sấy & Sửa mộc | Drying & trimming | `drying_trimming` | Raw piece air-dries; edges/surface are trimmed and refined |
| 3 | Vẽ họa tiết | Decorating | `decorating` | Motifs/patterns are hand-painted or applied |
| 4 | Tráng men | Glazing | `glazing` | Glaze coating is applied before firing |
| 5 | Nung lò | Firing | `firing` | Batch is fired in the kiln at the specified temperature |
| 6 | Kiểm định chất lượng & Đóng gói | QC & packaging | `qc_packaging` | Fired pieces are inspected for defects (cracks, glaze flaws) and packaged |

**Transition rule**: a batch can only move to the next stage in sequence (`forming → drying_trimming → decorating → glazing → firing → qc_packaging`). No skipping stages via the API — this is validated server-side, not just in the UI.

## 3. Step 1 — Order intake & AI extraction

### Input
Free-text order description entered by a staff member via the web form. Example (from brief):

> "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày"

### AI extraction → persisted order

**Source of truth for prompt, AI output schema, post-processing, and regression tests:** [`ai-prompts.md`](./ai-prompts.md).

Design split (see ai-prompts.md §1):

- **Gemini extracts only facts stated in the text** (product type, quantity, glaze name, dimensions, explicit firing temp, deadline, urgency signals).
- **Backend computes deterministically:** default firing temperature (§7 lookup table), clay estimate (§7 heuristics), and final `priority`.

Example **persisted order** after AI extraction + backend post-processing (what the API/DB stores):

```json
{
  "product_type": "vase",
  "quantity": 200,
  "pattern": "hoa sen (lotus)",
  "glaze_type": "men lam",
  "height_cm": 35,
  "firing_temp_celsius": 1280,
  "clay_estimate_kg": 480,
  "deadline_days": 10,
  "priority": "normal"
}
```

| Field | Source | Notes |
|---|---|---|
| `product_type` | AI | Enum: `vase`, `bowl`, `jar`, `figurine`, `other` |
| `quantity` | AI | Required; missing/invalid → `needs_review` |
| `pattern` | AI | Optional |
| `glaze_type` | AI → normalized from `glaze_type_raw` | Required |
| `height_cm` | AI | Optional |
| `firing_temp_celsius` | AI if explicit, else backend default (§7) | |
| `clay_estimate_kg` | Backend only | Never from the model — see ai-prompts.md §6 |
| `deadline_days` | AI | Optional |
| `priority` | Backend only | `urgent` if `deadline_days ≤ 5` or explicit urgency in text |

**Validation**: AI output is validated with zod (`AiOutputSchema` in ai-prompts.md §3). Retry once on parse/schema failure; if still failing, save with `status: needs_review` and store raw response in `aiRawResponse` — never drop the order silently.

## 4. Step 2 — Multi-step workflow

- On successful intake, a new batch record is created with `current_stage = forming` and a unique `order_code`.
- **Order code convention**: `GOM-<sequential integer>`, e.g. `GOM-88`, `GOM-89` — global auto-incrementing counter, not reset per day/month.
- Staff move a batch to the next stage via the web Kanban board (click or drag). Each transition is:
  1. Validated server-side (must be the immediate next stage — forward-only, no skipping, no backward/rework — see §8).
  2. Recorded in a `stage_logs` audit table (`from_stage`, `to_stage`, `timestamp`, optional `note`).
  3. Followed by a chat notification (see §5).

## 5. Step 3 — Alerts & reporting via chat

### Info-level notification (every stage transition)
Sent to the chat group whenever a batch completes a stage. Format matches the brief's example:

> "Mẻ gốm #GOM-88 đã vào lò nung — nhiệt độ 1280°C"

Generic template: `Mẻ gốm #{order_code} đã {action theo stage} — {key detail if relevant}`

### Critical / red alert (QC defect threshold)
Triggered specifically at the `qc_packaging` stage when a defect is logged.

**Threshold**: defect rate **> 10% of batch quantity** (percentage-based, not absolute count — e.g. for a 200-piece batch, more than 20 defective pieces triggers a red alert; for smaller batches this scales proportionally).

Example message (adapted from brief):

> 🔴 "Công đoạn QC phát hiện 24/200 sản phẩm nứt men (12%) ở mẻ #GOM-88 → Cần quản lý xưởng xử lý"

Below the 10% threshold, defects are still logged (for record-keeping / reporting) but do **not** trigger a red/urgent alert — only the standard info-level completion message.

### (Bonus, optional) Inline confirm button
Telegram/Slack message includes an inline button (e.g. "✅ Xác nhận hoàn thành") that lets a staff member confirm stage completion directly from chat, without opening the web app. Requires a webhook endpoint to receive the button callback and update the batch's stage server-side. Treat as a stretch goal — implement only after the core flow (intake → workflow → alerts → dashboard) is fully working.

## 6. Step 4 — Web dashboard

- **Kanban board**: 6 columns, one per stage, cards = batches. Each card shows `order_code`, `product_type`, `quantity`, and a priority indicator for `urgent` batches.
- **Realtime updates**: simple polling (e.g. every 5–10s) is sufficient for MVP — no WebSocket required.
- **Batch detail view** (optional but recommended): clicking a card shows the full extracted JSON, stage history (from `stage_logs`), and any logged defects/alerts.

## 7. Domain defaults (assumptions — adjust if real data becomes available)

Used by the AI/backend when the order description doesn't specify a value:

| Glaze type | Default firing temp (°C) | Notes |
|---|---|---|
| Men lam (blue glaze) | 1280 | High-fire stoneware/porcelain glaze |
| Men ngọc (celadon) | 1250 | |
| Men da lươn (eel-skin glaze) | 1200 | |
| Unspecified / unknown | 1200 | Safe mid-range default |

**Clay estimate default**: ~2.4 kg of clay per medium-sized piece (e.g. a 30–40cm vase) — scale down for smaller items (bowls ≈ 0.8kg, small figurines ≈ 0.5kg) if `product_type` and `height_cm` suggest a smaller piece. Implemented in backend code (`estimateClayKg` in ai-prompts.md §6), not by the LLM.

## 8. Out of scope for this MVP

To keep the 3-day build achievable, the following are explicitly **not** required:

### Not Implemented (See [enhanced-features.md](./enhanced-features.md) for details)

- **Manager approval workflow** - Orders auto-approved if AI extraction succeeds
- **Feasibility/capacity checking** - No FEASIBLE/AT_RISK/NOT_FEASIBLE status
- **Missing fields detection** - No NEEDS_INPUT state with guided form
- **Rework/scrap handling** - QC creates alert but no workflow to handle defects
- **User authentication / role-based permissions** - Single shared view
- **Telegram webhook (receive actions)** - Send-only, no inline button callbacks
- **Order vs Batch separation** - Order = Batch in current model
- **Fine-grained step states** - No PENDING → IN_PROGRESS → COMPLETED per step
- **Batch hold/cancel** - No way to pause or abandon in-flight production
- **Dashboard KPIs** - No metrics/reporting beyond current Kanban view

### Simplified in MVP

- **Stage transitions** - Direct advance without individual step start/complete
- **Production logs** - Only StageLog, no actor tracking or detailed audit
- **QC workflow** - Creates alert if >10%, but no enforce rework/scrap decision

### Future Enhancements

See [enhanced-features.md](./enhanced-features.md) for roadmap to extend MVP to full MES (Manufacturing Execution System).
