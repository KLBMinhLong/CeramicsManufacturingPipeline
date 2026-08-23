import { describe, it, expect } from "vitest";
import {
  canTransition,
  getNextStage,
  formatOrderCode,
  STAGE_ORDER,
  QC_CRITICAL_DEFECT_RATE,
} from "../constants/stages.js";

// ═══════════════════════════════════════════════════════════════
//   Unit Tests — Stage Transition Validation (canTransition)
//   Source of truth: architecture.md §5, business-spec.md
// ═══════════════════════════════════════════════════════════════

describe("STAGE_ORDER constant", () => {
  it("should have exactly 6 stages in correct sequential order", () => {
    expect(STAGE_ORDER).toEqual([
      "forming",
      "drying_trimming",
      "decorating",
      "glazing",
      "firing",
      "qc_packaging",
    ]);
    expect(STAGE_ORDER.length).toBe(6);
  });
});

describe("canTransition(current, target)", () => {
  it("✅ allows forming → drying_trimming", () => {
    expect(canTransition("forming", "drying_trimming")).toBe(true);
  });

  it("✅ allows drying_trimming → decorating", () => {
    expect(canTransition("drying_trimming", "decorating")).toBe(true);
  });

  it("✅ allows decorating → glazing", () => {
    expect(canTransition("decorating", "glazing")).toBe(true);
  });

  it("✅ allows glazing → firing", () => {
    expect(canTransition("glazing", "firing")).toBe(true);
  });

  it("✅ allows firing → qc_packaging", () => {
    expect(canTransition("firing", "qc_packaging")).toBe(true);
  });

  it("❌ rejects forming → decorating (skips drying_trimming)", () => {
    expect(canTransition("forming", "decorating")).toBe(false);
  });

  it("❌ rejects forming → qc_packaging (jumping from start to end)", () => {
    expect(canTransition("forming", "qc_packaging")).toBe(false);
  });

  it("❌ rejects qc_packaging → forming (backward transition)", () => {
    expect(canTransition("qc_packaging", "forming")).toBe(false);
  });

  it("❌ rejects forming → forming (same stage)", () => {
    expect(canTransition("forming", "forming")).toBe(false);
  });

  it("❌ rejects firing → glazing (backward by 1 step)", () => {
    expect(canTransition("firing", "glazing")).toBe(false);
  });

  it("❌ rejects glazing → qc_packaging (skip by 1 step)", () => {
    expect(canTransition("glazing", "qc_packaging")).toBe(false);
  });

  it("validates every valid consecutive pair", () => {
    for (let i = 0; i < STAGE_ORDER.length - 1; i++) {
      expect(canTransition(STAGE_ORDER[i]!, STAGE_ORDER[i + 1]!)).toBe(true);
    }
  });

  it("rejects every non-consecutive pair", () => {
    for (let i = 0; i < STAGE_ORDER.length; i++) {
      for (let j = 0; j < STAGE_ORDER.length; j++) {
        if (j !== i + 1) {
          expect(canTransition(STAGE_ORDER[i]!, STAGE_ORDER[j]!)).toBe(false);
        }
      }
    }
  });
});

describe("getNextStage(current)", () => {
  it("forming → drying_trimming", () => {
    expect(getNextStage("forming")).toBe("drying_trimming");
  });

  it("firing → qc_packaging", () => {
    expect(getNextStage("firing")).toBe("qc_packaging");
  });

  it("qc_packaging → null (no next stage, terminal)", () => {
    expect(getNextStage("qc_packaging")).toBeNull();
  });
});

describe("formatOrderCode(orderSeq)", () => {
  it("formats single digit", () => {
    expect(formatOrderCode(1)).toBe("GOM-1");
  });

  it("formats double digit", () => {
    expect(formatOrderCode(42)).toBe("GOM-42");
  });

  it("formats large number", () => {
    expect(formatOrderCode(1234)).toBe("GOM-1234");
  });
});

describe("QC_CRITICAL_DEFECT_RATE constant", () => {
  it("should be 10% (0.1) per business-spec.md §5", () => {
    expect(QC_CRITICAL_DEFECT_RATE).toBe(0.1);
  });
});
