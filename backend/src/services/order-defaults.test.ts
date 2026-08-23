import { describe, it, expect } from "vitest";
import {
  resolveFiringTemp,
  estimateClayKg,
  resolvePriority,
  failsSanityCheck,
  normalizeGlazeType,
} from "../services/order-defaults.js";

// ═══════════════════════════════════════════════════════════════
//   Unit Tests — Deterministic Order Computation (order-defaults)
//   Source of truth: ai-prompts.md §6 & §7, business-spec.md
// ═══════════════════════════════════════════════════════════════

describe("resolveFiringTemp(aiTemp, glazeRaw)", () => {
  it("explicit temperature always wins over glaze default", () => {
    expect(resolveFiringTemp(1220, "men lam")).toBe(1220);
    expect(resolveFiringTemp(1100, "men ngọc")).toBe(1100);
    expect(resolveFiringTemp(900, "da lươn")).toBe(900);
  });

  it("null AI temp → 'men lam' defaults to 1280°C", () => {
    expect(resolveFiringTemp(null, "men lam")).toBe(1280);
  });

  it("null AI temp → 'men ngọc' defaults to 1250°C", () => {
    expect(resolveFiringTemp(null, "men ngọc")).toBe(1250);
  });

  it("null AI temp → 'celadon' defaults to 1250°C (alias for men ngọc)", () => {
    expect(resolveFiringTemp(null, "celadon")).toBe(1250);
  });

  it("null AI temp → 'da lươn' defaults to 1200°C", () => {
    expect(resolveFiringTemp(null, "da lươn")).toBe(1200);
  });

  it("null AI temp + unknown glaze → falls back to 1200°C (safe mid-range)", () => {
    expect(resolveFiringTemp(null, "men trắng")).toBe(1200);
    expect(resolveFiringTemp(null, "unspecified")).toBe(1200);
    expect(resolveFiringTemp(null, "")).toBe(1200);
  });

  it("case-insensitive glaze matching", () => {
    expect(resolveFiringTemp(null, "Men Lam")).toBe(1280);
    expect(resolveFiringTemp(null, "MEN NGỌC")).toBe(1250);
    expect(resolveFiringTemp(null, "DA LƯƠN")).toBe(1200);
  });

  it("partial match within longer glaze string", () => {
    expect(resolveFiringTemp(null, "men lam cobalt")).toBe(1280);
    expect(resolveFiringTemp(null, "men ngọc cao cấp")).toBe(1250);
  });
});

describe("estimateClayKg(productType, quantity, heightCm)", () => {
  // Base rates per ai-prompts.md §6:
  // vase: 2.4kg, bowl: 0.8kg, jar: 1.5kg, figurine: 0.5kg, other: 1.0kg
  // Height adjustment: only for vase and jar, factor = heightCm / 35

  it("vase: 200 pieces at baseline height (35cm) → 200 * 2.4 = 480kg", () => {
    expect(estimateClayKg("vase", 200, 35)).toBe(480);
  });

  it("vase: null height → uses base rate (no height scaling)", () => {
    expect(estimateClayKg("vase", 100, null)).toBe(240);
  });

  it("vase: taller than baseline (40cm) → scaled up", () => {
    // 2.4 * (40/35) * 100 = 274.28... → rounded to 274.3
    expect(estimateClayKg("vase", 100, 40)).toBe(274.3);
  });

  it("bowl: 50 pieces → 50 * 0.8 = 40kg (no height scaling)", () => {
    expect(estimateClayKg("bowl", 50, null)).toBe(40);
    // height is ignored for bowls
    expect(estimateClayKg("bowl", 50, 20)).toBe(40);
  });

  it("jar: 100 pieces at 35cm → 100 * 1.5 = 150kg", () => {
    expect(estimateClayKg("jar", 100, 35)).toBe(150);
  });

  it("jar: height scaling applies", () => {
    // 1.5 * (28/35) * 100 = 120.0
    expect(estimateClayKg("jar", 100, 28)).toBe(120);
  });

  it("figurine: 10 pieces → 10 * 0.5 = 5kg (no height scaling)", () => {
    expect(estimateClayKg("figurine", 10, null)).toBe(5);
    expect(estimateClayKg("figurine", 10, 20)).toBe(5);
  });

  it("other: 25 pieces → 25 * 1.0 = 25kg", () => {
    expect(estimateClayKg("other", 25, null)).toBe(25);
  });

  it("single piece edge case", () => {
    expect(estimateClayKg("vase", 1, null)).toBe(2.4);
    expect(estimateClayKg("bowl", 1, null)).toBe(0.8);
  });
});

describe("resolvePriority(deadlineDays, explicitlyUrgent)", () => {
  it("explicitly urgent → always urgent regardless of deadline", () => {
    expect(resolvePriority(null, true)).toBe("urgent");
    expect(resolvePriority(30, true)).toBe("urgent");
    expect(resolvePriority(1, true)).toBe("urgent");
  });

  it("deadline <= 5 days → urgent", () => {
    expect(resolvePriority(1, false)).toBe("urgent");
    expect(resolvePriority(3, false)).toBe("urgent");
    expect(resolvePriority(5, false)).toBe("urgent");
  });

  it("deadline > 5 days → normal", () => {
    expect(resolvePriority(6, false)).toBe("normal");
    expect(resolvePriority(10, false)).toBe("normal");
    expect(resolvePriority(30, false)).toBe("normal");
  });

  it("no deadline + not explicitly urgent → normal", () => {
    expect(resolvePriority(null, false)).toBe("normal");
  });
});

describe("failsSanityCheck(order)", () => {
  const valid = { firingTempCelsius: 1200, quantity: 100, clayEstimateKg: 50 };

  it("valid params → passes (returns false)", () => {
    expect(failsSanityCheck(valid)).toBe(false);
  });

  it("temp below 800°C → fails", () => {
    expect(failsSanityCheck({ ...valid, firingTempCelsius: 799 })).toBe(true);
  });

  it("temp exactly 800°C → passes (boundary)", () => {
    expect(failsSanityCheck({ ...valid, firingTempCelsius: 800 })).toBe(false);
  });

  it("temp above 1400°C → fails", () => {
    expect(failsSanityCheck({ ...valid, firingTempCelsius: 1401 })).toBe(true);
  });

  it("temp exactly 1400°C → passes (boundary)", () => {
    expect(failsSanityCheck({ ...valid, firingTempCelsius: 1400 })).toBe(false);
  });

  it("quantity > 5000 → fails", () => {
    expect(failsSanityCheck({ ...valid, quantity: 5001 })).toBe(true);
  });

  it("quantity exactly 5000 → passes (boundary)", () => {
    expect(failsSanityCheck({ ...valid, quantity: 5000 })).toBe(false);
  });

  it("clay <= 0 → fails", () => {
    expect(failsSanityCheck({ ...valid, clayEstimateKg: 0 })).toBe(true);
    expect(failsSanityCheck({ ...valid, clayEstimateKg: -1 })).toBe(true);
  });
});

describe("normalizeGlazeType(glazeRaw)", () => {
  it("trims and returns non-empty string as-is", () => {
    expect(normalizeGlazeType("men lam")).toBe("men lam");
    expect(normalizeGlazeType("  men ngọc  ")).toBe("men ngọc");
  });

  it("empty string → 'unspecified'", () => {
    expect(normalizeGlazeType("")).toBe("unspecified");
    expect(normalizeGlazeType("   ")).toBe("unspecified");
  });
});
