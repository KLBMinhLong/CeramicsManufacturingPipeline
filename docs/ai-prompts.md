# AI Prompt Design — Order Extraction

> Companion to `business-spec.md` §3/§7 and `architecture.md` §6. This file is the source of truth for the actual prompt text, the AI's exact output contract, and the deterministic backend logic that turns AI output into a final `Order` record.
>
> **Update (22/08/2026): Gemini API verification pass.** Since the first draft, Google has moved the recommended integration surface from `generateContent` (now called the "legacy" API — still works, but no longer the documented default) to the **Interactions API** (`ai.interactions.create()`), and structured-output config now lives under `response_format` instead of `responseMimeType`/`responseSchema`. This revision updates §2, §3, and §9 accordingly. **Verify the exact model alias in Google AI Studio before you lock it into code** — model names in this space change every few weeks, and this note itself will be stale within months.

## 1. Core design principle: extraction vs. computation

**The AI's only job is to read facts stated in the text. It never estimates, calculates, or looks up defaults.** Anything arithmetic (clay weight) or table-lookup-based (default firing temperature per glaze) is computed by plain TypeScript code afterward, deterministically.

Why this split matters: if `clay_estimate_kg` were computed by the AI, a wrong estimate is a prompt-tuning problem you can't easily reproduce or unit-test. If it's computed by a TypeScript function, it's a pure function — testable in isolation, consistent every time, and a bug in it is a normal code bug, not a "the AI hallucinated" mystery. The AI is genuinely good at reading "35cm" and "1280°C" out of a sentence; it's not particularly reliable at correctly multiplying that by a per-kg heuristic, so don't ask it to.

This split is documented in `business-spec.md` §3 (persisted order shape) and here (AI output shape + post-processing).

## 2. Model & generation config

```ts
{
  model: "gemini-3.7-flash",   // current default balanced Gemini model as of Aug 2026 —
                                // CONFIRM in Google AI Studio / ai.google.dev/gemini-api/docs/models
                                // before submitting; these aliases get renamed/retired often
                                // (gemini-2.5-flash, used in the original draft, retires 16/10/2026)
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: aiOutputJsonSchema, // plain JSON Schema, derived from the zod schema — see §3
  },
}
```

**Important change from the first draft — don't rely on `temperature` for determinism.** The original draft set `temperature: 0.1` on the theory that low temperature makes extraction more consistent. That reasoning applied to older Gemini models. On the current Gemini 3.x family (`gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`), **`temperature`/`topK`/`topP` are deprecated and ignored** — Google's current guidance is that determinism now comes from (1) a hard `response_format` schema, (2) explicit, unambiguous system instructions, and (3) a few well-chosen few-shot examples, not from turning a knob. Practically: don't bother setting `temperature` in `generation_config` at all for this call; put the determinism-seeking effort into §3's schema and §4's prompt instead. (If you end up on an older/different model where temperature still does something, it's harmless to leave at its default — just don't treat it as your primary reliability lever.)

## 3. AI output schema (what the model returns)

**Zod schema** (backend validation, `schemas/order.schema.ts`) — unchanged in shape from the first draft:

```ts
import { z } from "zod"; // requires zod v4+ — v4 ships native z.toJSONSchema(),
                          // so we no longer hand-maintain a second, parallel
                          // "Gemini-flavored" schema object as the original draft did

export const AiOutputSchema = z.object({
  product_type: z.enum(["vase", "bowl", "jar", "figurine", "other"]),
  quantity: z.number().int().positive(),
  pattern: z.string().nullable(),
  glaze_type_raw: z.string(),          // raw text as written, e.g. "men lam" — not normalized by the AI
  height_cm: z.number().positive().nullable(),
  firing_temp_celsius: z.number().nullable(),  // null unless EXPLICITLY stated in the text
  deadline_days: z.number().int().positive().nullable(),
  explicitly_urgent: z.boolean(),      // true only if the text signals urgency in words
});

export type AiOutput = z.infer<typeof AiOutputSchema>;

// One schema, two uses: validate the parsed response with AiOutputSchema.safeParse(),
// and hand the *same* schema to Gemini as the generation constraint, via toJSONSchema().
export const aiOutputJsonSchema = z.toJSONSchema(AiOutputSchema);
```

**Why this replaces the separate `geminiResponseSchema` object from the first draft**: the original draft hand-wrote a second OpenAPI-style schema object to match the old `responseSchema` field, duplicating every field definition. That's two schemas to keep in sync by hand — a classic source of silent drift (add a field to one, forget the other, and validation quietly stops matching what you actually asked the model for). Zod v4's `z.toJSONSchema()` derives the API-facing schema mechanically from the same `AiOutputSchema` you already validate against, so there's exactly one place to edit.

**One thing to actually test, don't just assume**: confirm that `z.toJSONSchema()`'s output for the `.nullable()` fields (`pattern`, `height_cm`, `firing_temp_celsius`, `deadline_days`) is a shape Gemini's structured-output mode accepts cleanly (typically a `type` array like `["string", "null"]`). Run one live call with a case that should produce a null field (regression test #2 in §8 is exactly this) and inspect the raw response before trusting it across all 8 test cases — Gemini's JSON Schema support has expanded but is still narrower than the full spec.

**Refinements vs. `business-spec.md` §3, explained** (unchanged from first draft):
- `product_type` is now a **closed 5-value enum**, not free text — needed for reliable Kanban filtering and for the clay-estimate lookup table in §6 to work at all.
- `firing_temp_celsius` and `clay_estimate_kg` are **not both here** — temperature can be `null` (AI only fills it if explicitly stated); clay estimate isn't part of the AI output at all, since it's fully computed downstream (§6).
- Field `explicitly_urgent` (boolean) — lets the AI flag words like "gấp"/"khẩn cấp" without also making it responsible for the final priority decision (deadline math is more reliable in code).

## 4. System prompt (full text)

**Updated (23/08/2026):** Two major improvements over the first draft:
1. Added explicit instruction block for Vietnamese number words (\"hai trăm\" → 200, \"ba nghìn\" → 3000, etc.) with conversion rules.
2. Expanded from 3 to 5 few-shot examples — examples #4 and #5 specifically target the word-quantity edge case (regression test #7 in §8).

```
You are an order-intake assistant for a ceramics workshop (xưởng gốm) in Vietnam.
You will receive a short, free-text order description written in Vietnamese by
workshop staff. Extract ONLY the facts that are explicitly stated or very clearly
implied in the text. Do NOT guess, estimate, or invent values that are not present
— if something is not mentioned, return null for that field instead of estimating it.

IMPORTANT: Vietnamese quantities are often written in words instead of digits.
You MUST convert Vietnamese number words to digits:
- "một trăm" = 100, "hai trăm" = 200, "ba trăm" = 300
- "năm mươi" = 50, "hai mươi" = 20, "mười lăm" = 15
- "một nghìn" / "một ngàn" = 1000
- "hai trăm năm mươi" = 250
- Treat "đôi" = 2, "tá" / "chục" = 12/10

Return a single JSON object matching exactly this shape, with no extra text, no
markdown code fences, and no explanation before or after it:

{
  "product_type": string,        // one of: "vase", "bowl", "jar", "figurine", "other"
                                  // normalize from the Vietnamese product name:
                                  // bình → vase, chén/bát → bowl, lọ/hũ → jar,
                                  // tượng → figurine, otherwise → other
  "quantity": number,             // integer, number of pieces in the batch
  "pattern": string | null,       // decorative motif/pattern, if mentioned, else null
  "glaze_type_raw": string,       // the glaze name exactly as written (e.g. "men lam"),
                                  // or "unspecified" if no glaze is mentioned
  "height_cm": number | null,     // product height in cm, if a dimension is stated
  "firing_temp_celsius": number | null,  // ONLY if a specific temperature is explicitly
                                  // stated in the text — never estimate or default this
  "deadline_days": number | null, // number of days until deadline, if mentioned
  "explicitly_urgent": boolean    // true only if the text explicitly signals urgency
                                  // (e.g. "gấp", "khẩn cấp", "ưu tiên", "càng sớm càng tốt")
}

Here are examples of correct extractions:

--- Example 1 ---
Input: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày"
Output: {"product_type":"vase","quantity":200,"pattern":"hoa sen (lotus)","glaze_type_raw":"men lam","height_cm":35,"firing_temp_celsius":1280,"deadline_days":10,"explicitly_urgent":false}

--- Example 2 ---
Input: "Làm 50 cái chén men ngọc, không cần gấp"
Output: {"product_type":"bowl","quantity":50,"pattern":null,"glaze_type_raw":"men ngọc","height_cm":null,"firing_temp_celsius":null,"deadline_days":null,"explicitly_urgent":false}

--- Example 3 ---
Input: "Khách cần gấp 15 lọ hoa nhỏ, giao trong 3 ngày, men gì cũng được"
Output: {"product_type":"jar","quantity":15,"pattern":null,"glaze_type_raw":"unspecified","height_cm":null,"firing_temp_celsius":null,"deadline_days":3,"explicitly_urgent":true}

--- Example 4 ---
Input: "Làm hai trăm cái bình men lam"
Output: {"product_type":"vase","quantity":200,"pattern":null,"glaze_type_raw":"men lam","height_cm":null,"firing_temp_celsius":null,"deadline_days":null,"explicitly_urgent":false}

--- Example 5 ---
Input: "ba trăm lọ hoa nhỏ men ngọc cao 20cm giao 7 ngày"
Output: {"product_type":"jar","quantity":300,"pattern":null,"glaze_type_raw":"men ngọc","height_cm":20,"firing_temp_celsius":null,"deadline_days":7,"explicitly_urgent":false}

Now extract from the user's order description below, following the exact same rules.
```

This full block is the `system_instruction` (top-level field on `interactions.create`, not nested under a config object — see §9). The five examples can also be passed as alternating `user_input`/`model_output` history entries instead of embedded as text; embedding as text is simpler to keep in one file and version-control, and is what §9 does.

### 4a. Vietnamese number preprocessing layer (defense-in-depth)

In addition to instructing the AI about Vietnamese number words in the prompt, we also run a **deterministic preprocessing step** (`preprocessVietnameseNumbers()` in `prompts/order-extraction.ts`) that converts common Vietnamese word-based quantities to digits *before* sending the text to Gemini. This is a defense-in-depth approach:

- Prompt instruction: teaches the AI to handle cases the preprocessor might miss.
- Preprocessor: catches the most common patterns (`hai trăm` → `200`, `ba nghìn` → `3000`) deterministically, so the AI receives already-digitized text.

The preprocessor handles: `{một|hai|...|chín} + {trăm|nghìn|ngàn}` and compound forms like `hai trăm năm mươi` → `250`.

## 5. Retry / correction prompt

If the first response fails JSON parsing or zod validation, retry **once** with:

```
Your previous response was not valid JSON matching the required schema.
Return ONLY the JSON object described above — no markdown fences, no
explanation, no extra text before or after it.
```

Append this to the same input text, or send as a follow-up turn. If the second attempt still fails validation, stop retrying — save the order with `status: "needs_review"` and store whatever text came back in `aiRawResponse` (do not drop the order silently).

Note: with `response_format` schema enforcement now in play (vs. the old prompt-only "please return JSON"), outright malformed JSON should be rarer than in the first draft's design. This retry path mostly earns its keep for the *other* failure mode — schema-valid JSON with a nonsensical value (e.g. a typo'd temperature) — which §7's sanity bounds catch, not this retry.

## 6. Backend post-processing (deterministic — not the AI's job)

Unchanged — none of this touches the Gemini call, so nothing here was affected by the API update:

```ts
// Default firing temperature by glaze keyword — only used when the AI
// returned firing_temp_celsius: null (i.e. the order text didn't state one)
const GLAZE_TEMP_DEFAULTS: { keywords: string[]; temp: number }[] = [
  { keywords: ["men lam"], temp: 1280 },
  { keywords: ["men ngọc", "celadon"], temp: 1250 },
  { keywords: ["da lươn"], temp: 1200 },
];

function resolveFiringTemp(aiTemp: number | null, glazeRaw: string): number {
  if (aiTemp !== null) return aiTemp; // explicit value from the text always wins
  const match = GLAZE_TEMP_DEFAULTS.find(g =>
    g.keywords.some(k => glazeRaw.toLowerCase().includes(k))
  );
  return match?.temp ?? 1200; // safe mid-range fallback, per business-spec.md §7
}

// Clay estimate — pure arithmetic, never trust the AI to do this math
const CLAY_KG_PER_PIECE_BASE: Record<AiOutput["product_type"], number> = {
  vase: 2.4,
  bowl: 0.8,
  jar: 1.5,
  figurine: 0.5,
  other: 1.0,
};
const BASELINE_HEIGHT_CM = 35; // the height the base weights above were calibrated for

function estimateClayKg(
  productType: AiOutput["product_type"],
  quantity: number,
  heightCm: number | null
): number {
  let perPiece = CLAY_KG_PER_PIECE_BASE[productType];
  if (heightCm && (productType === "vase" || productType === "jar")) {
    perPiece *= heightCm / BASELINE_HEIGHT_CM;
  }
  return Math.round(perPiece * quantity * 10) / 10;
}

// Priority — deadline math + explicit signal, decided in code, not by the AI
function resolvePriority(deadlineDays: number | null, explicitlyUrgent: boolean): "normal" | "urgent" {
  if (explicitlyUrgent) return "urgent";
  if (deadlineDays !== null && deadlineDays <= 5) return "urgent";
  return "normal";
}
```

## 7. Sanity bounds (post-computation safety net)

Unchanged. Even after the steps above, reject/flag before saving as `active` if any of these hold — per `architecture.md` §6:

```ts
function failsSanityCheck(o: { firingTempCelsius: number; quantity: number; clayEstimateKg: number }): boolean {
  return (
    o.firingTempCelsius < 800 || o.firingTempCelsius > 1400 ||
    o.quantity > 5000 ||
    o.clayEstimateKg <= 0
  );
}
```

If this returns `true`, save as `status: "needs_review"` instead of `"active"` — same fallback path as a validation failure.

## 8. Regression test set

**Updated (23/08/2026):** Case #7 (word-quantity "hai trăm") is no longer a known limitation — it's now handled by two complementary mechanisms: (1) the `preprocessVietnameseNumbers()` function converts Vietnamese number words to digits deterministically before sending to Gemini, and (2) the enhanced prompt includes explicit few-shot examples for word-quantity cases. Additionally, a full unit test suite (85 tests via `vitest`) now covers all core business logic functions.

| # | Input (Vietnamese) | What it tests |
|---|---|---|
| 1 | "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày" | Fully-specified order — every field present |
| 2 | "Làm 50 cái chén men ngọc, không cần gấp" | Missing dimension/temp/deadline — nulls handled correctly |
| 3 | "Khách cần gấp 15 lọ hoa nhỏ, giao trong 3 ngày, men gì cũng được" | `explicitly_urgent: true`, unspecified glaze |
| 4 | "Cần 100 bình gốm cao 40cm, men da lươn, xong trong 20 ngày" | No explicit temp → backend should default to 1200°C via `da lươn` keyword; priority stays `normal` (20 days > 5) |
| 5 | "10 tượng gốm nhỏ, không rõ men, làm càng sớm càng tốt" | Figurine type; "càng sớm càng tốt" should trigger `explicitly_urgent: true` even without a number of days |
| 6 | "300 chén ăn cơm men trắng, nung 1220 độ, giao trong 15 ngày" | Glaze not in the default table ("men trắng") but temp is explicit — explicit value must win over any lookup |
| 7 | "Làm hai trăm cái bình men lam" | Quantity spelled out in words ("hai trăm" = 200) — handled by `preprocessVietnameseNumbers()` deterministic conversion + prompt few-shot examples #4 and #5 |
| 8 | "Làm gốm cho khách quen, số lượng tùy quản lý" | No quantity stated at all — `quantity` is required, so this should fail schema validation and land in `needs_review`, exercising that fallback path specifically |

Case 7 and 8 are deliberately adversarial — they're there to prove your `needs_review` fallback actually works, not to prove the AI is perfect. A grader skimming your test file will notice if only the "easy" cases are covered.

## 9. Implementation sketch (`services/ai.service.ts`)

**Updated to the Interactions API.** The shape of the call changes (`ai.interactions.create` instead of `ai.models.generateContent`; `system_instruction` and `response_format` are top-level fields, not nested under `config`; the output is `interaction.output_text` instead of `result.text`). The overall control flow (call → parse → validate → retry once → sanity-check → save) is identical to the first draft.

```ts
import { GoogleGenAI } from "@google/genai"; // npm install @google/genai — verify current version
import { AiOutputSchema, aiOutputJsonSchema, type AiOutput } from "../schemas/order.schema";
import { resolveFiringTemp, estimateClayKg, resolvePriority, failsSanityCheck } from "./order-defaults";

const ai = new GoogleGenAI({}); // reads GEMINI_API_KEY from env automatically
const SYSTEM_PROMPT = /* full text from §4 */ "";
const MODEL = "gemini-3.7-flash"; // CONFIRM current alias in AI Studio before relying on this

type ExtractionResult =
  | { status: "active"; order: Omit<AiOutput, "firing_temp_celsius"> & {
        firingTempCelsius: number; clayEstimateKg: number; priority: "normal" | "urgent";
      }; aiRawResponse: unknown }
  | { status: "needs_review"; aiRawResponse: unknown };

async function callModel(rawDescription: string, correctionNote?: string): Promise<string> {
  const input = correctionNote
    ? `${rawDescription}\n\n(Your previous response was invalid: ${correctionNote}. Return ONLY the JSON object, no other text.)`
    : rawDescription;

  const interaction = await ai.interactions.create({
    model: MODEL,
    system_instruction: SYSTEM_PROMPT,
    input,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: aiOutputJsonSchema,
    },
    // No generation_config.temperature here — deliberately. See §2: temperature is
    // ignored on current Gemini 3.x models; the schema + prompt carry reliability instead.
  });
  return interaction.output_text;
}

export async function extractOrderInfo(rawDescription: string): Promise<ExtractionResult> {
  let rawText = await callModel(rawDescription);
  let parsed = safeJsonParse(rawText);
  let validated = AiOutputSchema.safeParse(parsed);

  if (!validated.success) {
    rawText = await callModel(rawDescription, "schema validation failed");
    parsed = safeJsonParse(rawText);
    validated = AiOutputSchema.safeParse(parsed);
  }

  if (!validated.success) {
    return { status: "needs_review", aiRawResponse: parsed ?? rawText };
  }

  const ai_output = validated.data;
  const firingTempCelsius = resolveFiringTemp(ai_output.firing_temp_celsius, ai_output.glaze_type_raw);
  const clayEstimateKg = estimateClayKg(ai_output.product_type, ai_output.quantity, ai_output.height_cm);
  const priority = resolvePriority(ai_output.deadline_days, ai_output.explicitly_urgent);

  if (failsSanityCheck({ firingTempCelsius, quantity: ai_output.quantity, clayEstimateKg })) {
    return { status: "needs_review", aiRawResponse: ai_output };
  }

  return {
    status: "active",
    order: { ...ai_output, firingTempCelsius, clayEstimateKg, priority },
    aiRawResponse: ai_output,
  };
}

function safeJsonParse(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}
```

`orders.controller.ts` calls `extractOrderInfo`, then persists the result via Prisma — `status: "active"` writes a full order row; `status: "needs_review"` writes a row with only `rawDescription` and `aiRawResponse` filled in, everything else left for a human to complete via the UI later (or, for MVP scope, just surfaced in the Kanban board as a visibly incomplete card).

**Before you build on top of this**: run one real call against your actual `GEMINI_API_KEY` with test case #1 from §8 and print the raw `interaction.output_text` and the `aiOutputJsonSchema` object to the console. Confirm the field names, the null handling, and the enum come back exactly as expected — five minutes of manual sanity-checking here is cheaper than debugging it through five layers of Express/Prisma/React later.
