import { GoogleGenAI } from "@google/genai";
import { AiOutputSchema, aiOutputJsonSchema, type AiOutput } from "../schemas/order.schema.js";
import { ORDER_EXTRACTION_SYSTEM_PROMPT, GEMINI_MODEL, preprocessVietnameseNumbers } from "../prompts/order-extraction.js";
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
  missingFields?: string[];
  warnings?: string[];
};

export type ExtractionResult =
  | { status: "active"; fields: ProcessedOrderFields; aiRawResponse: unknown }
  | { status: "needs_review"; missingFields: string[]; warnings: string[]; aiRawResponse: unknown };

// ── Gemini client ──────────────────────────────────────────

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

// ── Candidate models for automatic quota fallback ───────────
const CANDIDATE_MODELS = [
  GEMINI_MODEL,
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
].filter((m, idx, arr) => arr.indexOf(m) === idx);

async function callModel(rawDescription: string, correctionNote?: string): Promise<string> {
  const input = correctionNote
    ? `${rawDescription}\n\n(Your previous response was invalid: ${correctionNote}. Return ONLY the JSON object, no other text.)`
    : rawDescription;

  let lastError: unknown = null;

  // Try each candidate model if quota or transient error happens
  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: input,
        config: {
          systemInstruction: ORDER_EXTRACTION_SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseSchema: aiOutputJsonSchema,
        },
      });

      if (response.text) {
        return response.text;
      }
    } catch (err: unknown) {
      lastError = err;
      const errStr = String(err);
      const isQuotaOrTransient =
        errStr.includes("503") ||
        errStr.includes("429") ||
        errStr.includes("RESOURCE_EXHAUSTED") ||
        errStr.includes("UNAVAILABLE") ||
        errStr.includes("NOT_FOUND");

      console.warn(`[ai.service] Model ${model} encountered error (${errStr.slice(0, 90)}...), attempting next fallback model...`);
      if (isQuotaOrTransient) {
        continue; // Fallback to next model immediately
      }
      throw err;
    }
  }

  throw lastError || new Error("All candidate Gemini models exhausted quota or failed");
}

export function detectMissingFieldsAndWarnings(aiOutput: Partial<AiOutput>): {
  missingFields: string[];
  warnings: string[];
} {
  const missing: string[] = [];
  const warns: string[] = [];

  if (!aiOutput.quantity || aiOutput.quantity <= 0) {
    missing.push("quantity");
    warns.push("Chưa có số lượng sản phẩm");
  }
  if (!aiOutput.product_type || aiOutput.product_type === "other") {
    missing.push("product_type");
    warns.push("Chưa xác định rõ loại sản phẩm (bình, chén, lọ...)");
  }
  if (!aiOutput.glaze_type_raw || aiOutput.glaze_type_raw === "unspecified") {
    missing.push("glaze_type");
    warns.push("Chưa chỉ định dòng men gốm");
  }
  if (aiOutput.deadline_days === null || aiOutput.deadline_days === undefined) {
    missing.push("deadline_days");
    warns.push("Không có hạn giao cụ thể (tiến độ tiêu chuẩn)");
  }
  if (aiOutput.firing_temp_celsius === null || aiOutput.firing_temp_celsius === undefined) {
    warns.push("Nhiệt độ nung tự động tính theo loại men");
  }
  if (!aiOutput.height_cm && (aiOutput.product_type === "vase" || aiOutput.product_type === "jar")) {
    warns.push("Chưa rõ kích thước chiều cao sản phẩm");
  }

  return { missingFields: missing, warnings: warns };
}

// ── Post-processing (deterministic) ────────────────────────

export function processAiOutput(aiOutput: AiOutput): ExtractionResult {
  const firingTempCelsius = resolveFiringTemp(aiOutput.firing_temp_celsius, aiOutput.glaze_type_raw);
  const clayEstimateKg = estimateClayKg(aiOutput.product_type, aiOutput.quantity, aiOutput.height_cm);
  const priority = resolvePriority(aiOutput.deadline_days, aiOutput.explicitly_urgent);

  const { missingFields, warnings } = detectMissingFieldsAndWarnings(aiOutput);

  if (failsSanityCheck({ firingTempCelsius, quantity: aiOutput.quantity, clayEstimateKg })) {
    return {
      status: "needs_review",
      missingFields: ["quantity", "firing_temp_celsius"],
      warnings: ["Thông số nằm ngoài giới hạn an toàn xưởng gốm (nhiệt độ 800-1400°C, đất sét > 0)"],
      aiRawResponse: aiOutput,
    };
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
      missingFields,
      warnings,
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
  // Preprocessing: Convert Vietnamese number words to digits for better AI accuracy
  const preprocessedDescription = preprocessVietnameseNumbers(rawDescription);

  let rawText: string;
  let parsed: unknown;
  let validated: ReturnType<typeof AiOutputSchema.safeParse>;

  // First attempt
  try {
    rawText = await callModel(preprocessedDescription);
  } catch (err) {
    console.error("[ai.service] Gemini call failed:", err);
    return {
      status: "needs_review",
      missingFields: ["quantity", "product_type"],
      warnings: ["Lỗi kết nối AI: " + String(err)],
      aiRawResponse: { error: String(err) },
    };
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
      return {
        status: "needs_review",
        missingFields: ["quantity", "product_type"],
        warnings: ["AI không trả về đúng định dạng sau khi thử lại"],
        aiRawResponse: parsed ?? rawText!,
      };
    }
    parsed = safeJsonParse(rawText);
    validated = AiOutputSchema.safeParse(parsed);
  }

  // If still failing after retry → needs_review (never drop the order)
  if (!validated.success) {
    console.warn("[ai.service] Second attempt also failed validation → needs_review");
    return {
      status: "needs_review",
      missingFields: ["quantity", "product_type"],
      warnings: ["Thiếu các trường bắt buộc (số lượng, loại sản phẩm) trong mô tả đơn hàng"],
      aiRawResponse: parsed ?? rawText!,
    };
  }

  // Success → deterministic post-processing
  return processAiOutput(validated.data);
}
