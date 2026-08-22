import { GoogleGenAI } from "@google/genai";
import { AiOutputSchema, aiOutputJsonSchema, type AiOutput } from "../schemas/order.schema.js";
import { ORDER_EXTRACTION_SYSTEM_PROMPT, GEMINI_MODEL } from "../prompts/order-extraction.js";
import {
  estimateClayKg,
  failsSanityCheck,
  normalizeGlazeType,
  resolveFiringTemp,
  resolvePriority,
} from "./order-defaults.js";

// ── Types ──────────────────────────────────────────────────

export type ProcessedOrderFields = {
  productType: string;
  quantity: number;
  pattern: string | null;
  glazeType: string;
  heightCm: number | null;
  firingTempCelsius: number;
  clayEstimateKg: number;
  deadlineDays: number | null;
  priority: "normal" | "urgent";
};

export type ExtractionResult =
  | { status: "active"; fields: ProcessedOrderFields; aiRawResponse: unknown }
  | { status: "needs_review"; aiRawResponse: unknown };

// ── Gemini client ──────────────────────────────────────────

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

// ── Core: call Gemini model ────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callModel(rawDescription: string, correctionNote?: string): Promise<string> {
  const input = correctionNote
    ? `${rawDescription}\n\n(Your previous response was invalid: ${correctionNote}. Return ONLY the JSON object, no other text.)`
    : rawDescription;

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: input,
        config: {
          systemInstruction: ORDER_EXTRACTION_SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseSchema: aiOutputJsonSchema,
        },
      });

      return response.text ?? "";
    } catch (err: unknown) {
      const errStr = String(err);
      const isTransient = errStr.includes("503") || errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || errStr.includes("UNAVAILABLE");
      if (isTransient && attempt < maxAttempts) {
        const delayMs = attempt * 3000;
        console.warn(`[ai.service] Gemini transient error (${errStr.slice(0, 80)}...), retrying in ${delayMs / 1000}s (attempt ${attempt}/${maxAttempts})...`);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }

  return "";
}

// ── Post-processing (deterministic) ────────────────────────

export function processAiOutput(aiOutput: AiOutput): ExtractionResult {
  const firingTempCelsius = resolveFiringTemp(aiOutput.firing_temp_celsius, aiOutput.glaze_type_raw);
  const clayEstimateKg = estimateClayKg(aiOutput.product_type, aiOutput.quantity, aiOutput.height_cm);
  const priority = resolvePriority(aiOutput.deadline_days, aiOutput.explicitly_urgent);

  if (failsSanityCheck({ firingTempCelsius, quantity: aiOutput.quantity, clayEstimateKg })) {
    return { status: "needs_review", aiRawResponse: aiOutput };
  }

  return {
    status: "active",
    fields: {
      productType: aiOutput.product_type,
      quantity: aiOutput.quantity,
      pattern: aiOutput.pattern,
      glazeType: normalizeGlazeType(aiOutput.glaze_type_raw),
      heightCm: aiOutput.height_cm,
      firingTempCelsius,
      clayEstimateKg,
      deadlineDays: aiOutput.deadline_days,
      priority,
    },
    aiRawResponse: aiOutput,
  };
}

// ── Safe JSON parse ────────────────────────────────────────

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ── Main extraction function ───────────────────────────────

export async function extractOrderInfo(rawDescription: string): Promise<ExtractionResult> {
  let rawText: string;
  let parsed: unknown;
  let validated: ReturnType<typeof AiOutputSchema.safeParse>;

  // First attempt
  try {
    rawText = await callModel(rawDescription);
  } catch (err) {
    console.error("[ai.service] Gemini call failed:", err);
    return { status: "needs_review", aiRawResponse: { error: String(err) } };
  }

  parsed = safeJsonParse(rawText);
  validated = AiOutputSchema.safeParse(parsed);

  // Retry once on validation failure (ai-prompts.md §5)
  if (!validated.success) {
    console.warn("[ai.service] First attempt failed validation, retrying…");
    try {
      rawText = await callModel(rawDescription, "schema validation failed");
    } catch (err) {
      console.error("[ai.service] Gemini retry call failed:", err);
      return { status: "needs_review", aiRawResponse: parsed ?? rawText! };
    }
    parsed = safeJsonParse(rawText);
    validated = AiOutputSchema.safeParse(parsed);
  }

  // If still failing after retry → needs_review (never drop the order)
  if (!validated.success) {
    console.warn("[ai.service] Second attempt also failed validation → needs_review");
    return { status: "needs_review", aiRawResponse: parsed ?? rawText! };
  }

  // Success → deterministic post-processing
  return processAiOutput(validated.data);
}
