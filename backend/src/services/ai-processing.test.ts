import { describe, it, expect } from "vitest";
import { processAiOutput, detectMissingFieldsAndWarnings } from "../services/ai.service.js";
import type { AiOutput } from "../schemas/order.schema.js";

// ═══════════════════════════════════════════════════════════════
//   Unit Tests — AI Post-Processing Pipeline (processAiOutput)
//   Tests the deterministic layer that runs AFTER Gemini returns
//   Source of truth: ai-prompts.md §6/§7
// ═══════════════════════════════════════════════════════════════

const baseAiOutput: AiOutput = {
  product_type: "vase",
  quantity: 200,
  pattern: "hoa sen (lotus)",
  glaze_type_raw: "men lam",
  height_cm: 35,
  firing_temp_celsius: 1280,
  deadline_days: 10,
  explicitly_urgent: false,
};

describe("processAiOutput (deterministic post-processing)", () => {
  it("Case #1: Fully-specified order → status 'active' with correct computed fields", () => {
    const result = processAiOutput(baseAiOutput);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.productType).toBe("vase");
      expect(result.fields.quantity).toBe(200);
      expect(result.fields.pattern).toBe("hoa sen (lotus)");
      expect(result.fields.glazeType).toBe("men lam");
      expect(result.fields.heightCm).toBe(35);
      expect(result.fields.firingTempCelsius).toBe(1280); // explicit wins
      expect(result.fields.clayEstimateKg).toBe(480); // 2.4 * 200 * (35/35)
      expect(result.fields.deadlineDays).toBe(10);
      expect(result.fields.priority).toBe("normal"); // 10 days > 5
    }
  });

  it("Case #2: Missing optional fields → nulls preserved, temp defaults via glaze", () => {
    const input: AiOutput = {
      product_type: "bowl",
      quantity: 50,
      pattern: null,
      glaze_type_raw: "men ngọc",
      height_cm: null,
      firing_temp_celsius: null,
      deadline_days: null,
      explicitly_urgent: false,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.firingTempCelsius).toBe(1250); // men ngọc default
      expect(result.fields.clayEstimateKg).toBe(40); // 0.8 * 50
      expect(result.fields.priority).toBe("normal");
      expect(result.fields.pattern).toBeNull();
      expect(result.fields.heightCm).toBeNull();
    }
  });

  it("Case #3: explicitly_urgent + unspecified glaze → urgent + fallback temp", () => {
    const input: AiOutput = {
      product_type: "jar",
      quantity: 15,
      pattern: null,
      glaze_type_raw: "unspecified",
      height_cm: null,
      firing_temp_celsius: null,
      deadline_days: 3,
      explicitly_urgent: true,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.priority).toBe("urgent");
      expect(result.fields.firingTempCelsius).toBe(1200); // fallback
    }
  });

  it("Case #4: da lươn glaze → default temp 1200°C", () => {
    const input: AiOutput = {
      product_type: "vase",
      quantity: 100,
      pattern: null,
      glaze_type_raw: "da lươn",
      height_cm: 40,
      firing_temp_celsius: null,
      deadline_days: 20,
      explicitly_urgent: false,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.firingTempCelsius).toBe(1200); // da lươn
      expect(result.fields.priority).toBe("normal"); // 20 days > 5
      // clay: 2.4 * (40/35) * 100 = 274.3
      expect(result.fields.clayEstimateKg).toBe(274.3);
    }
  });

  it("Case #5: Figurine + urgent phrase → urgent priority", () => {
    const input: AiOutput = {
      product_type: "figurine",
      quantity: 10,
      pattern: null,
      glaze_type_raw: "unspecified",
      height_cm: null,
      firing_temp_celsius: null,
      deadline_days: null,
      explicitly_urgent: true,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.priority).toBe("urgent");
      expect(result.fields.clayEstimateKg).toBe(5); // 0.5 * 10
    }
  });

  it("Case #6: Explicit temp wins over glaze lookup", () => {
    const input: AiOutput = {
      product_type: "bowl",
      quantity: 300,
      pattern: null,
      glaze_type_raw: "men trắng",
      height_cm: null,
      firing_temp_celsius: 1220,
      deadline_days: 15,
      explicitly_urgent: false,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("active");

    if (result.status === "active") {
      expect(result.fields.firingTempCelsius).toBe(1220); // explicit wins
    }
  });

  it("Sanity check: temp out of range → needs_review", () => {
    const input: AiOutput = {
      ...baseAiOutput,
      firing_temp_celsius: 2000, // over 1400
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("needs_review");
  });

  it("Sanity check: quantity > 5000 → needs_review", () => {
    const input: AiOutput = {
      ...baseAiOutput,
      quantity: 10000,
    };
    const result = processAiOutput(input);
    expect(result.status).toBe("needs_review");
  });
});

describe("detectMissingFieldsAndWarnings", () => {
  it("fully specified → no missing fields", () => {
    const { missingFields } = detectMissingFieldsAndWarnings(baseAiOutput);
    expect(missingFields).toEqual([]);
  });

  it("missing quantity → flags 'quantity' as missing", () => {
    const { missingFields } = detectMissingFieldsAndWarnings({
      ...baseAiOutput,
      quantity: 0,
    });
    expect(missingFields).toContain("quantity");
  });

  it("product_type = 'other' → flags 'product_type' as missing", () => {
    const { missingFields } = detectMissingFieldsAndWarnings({
      ...baseAiOutput,
      product_type: "other",
    });
    expect(missingFields).toContain("product_type");
  });

  it("glaze_type_raw = 'unspecified' → flags 'glaze_type' as missing", () => {
    const { missingFields } = detectMissingFieldsAndWarnings({
      ...baseAiOutput,
      glaze_type_raw: "unspecified",
    });
    expect(missingFields).toContain("glaze_type");
  });

  it("no deadline → flags 'deadline_days' as missing", () => {
    const { missingFields } = detectMissingFieldsAndWarnings({
      ...baseAiOutput,
      deadline_days: null,
    });
    expect(missingFields).toContain("deadline_days");
  });

  it("vase without height → generates warning (not missing field)", () => {
    const { missingFields, warnings } = detectMissingFieldsAndWarnings({
      ...baseAiOutput,
      height_cm: null,
    });
    // height_cm is optional, not a missing field
    expect(missingFields).not.toContain("height_cm");
    expect(warnings.some((w) => w.includes("kích thước"))).toBe(true);
  });
});
