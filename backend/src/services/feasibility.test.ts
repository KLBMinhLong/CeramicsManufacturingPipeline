import { describe, it, expect } from "vitest";
import { calculateFeasibility } from "../services/feasibility.service.js";

// ═══════════════════════════════════════════════════════════════
//   Unit Tests — Feasibility Calculation (Workshop Capacity)
//   Source of truth: business-spec.md
// ═══════════════════════════════════════════════════════════════

describe("calculateFeasibility(quantity, deadlineDays, committed)", () => {
  it("small order + generous deadline → feasible", () => {
    const result = calculateFeasibility(50, 30);
    expect(result.status).toBe("feasible");
    expect(result.totalDaysRequired).toBeGreaterThan(0);
    expect(result.bottleneckStage).toBeDefined();
    expect(result.bottleneckStage.label).toBeDefined();
    expect(result.note).toContain("Khả thi");
  });

  it("large order + tight deadline → not_feasible or at_risk", () => {
    const result = calculateFeasibility(2000, 3);
    expect(["not_feasible", "at_risk"]).toContain(result.status);
  });

  it("no deadline → always feasible (no time pressure)", () => {
    const result = calculateFeasibility(500, null);
    expect(result.status).toBe("feasible");
    expect(result.note).toContain("Không có hạn giao gấp");
  });

  it("zero or negative quantity → returns feasible with safe defaults", () => {
    const result = calculateFeasibility(0, 10);
    expect(result.status).toBe("feasible");
  });

  it("stageBreakdown contains all 6 stages", () => {
    const result = calculateFeasibility(100, 15);
    const stages = Object.keys(result.stageBreakdown);
    expect(stages).toContain("forming");
    expect(stages).toContain("drying_trimming");
    expect(stages).toContain("decorating");
    expect(stages).toContain("glazing");
    expect(stages).toContain("firing");
    expect(stages).toContain("qc_packaging");
    expect(stages.length).toBe(6);
  });

  it("committed capacity increases lead time", () => {
    const noCommitted = calculateFeasibility(200, 20);
    const withCommitted = calculateFeasibility(200, 20, {
      forming: 500,
      drying_trimming: 500,
      decorating: 500,
      glazing: 500,
      firing: 500,
      qc_packaging: 500,
    });
    expect(withCommitted.totalDaysRequired).toBeGreaterThanOrEqual(noCommitted.totalDaysRequired);
  });

  it("at_risk when lead time is close to deadline", () => {
    // Find a combination that produces at_risk
    // With 200 items and ~5 day deadline, it should be close
    const result = calculateFeasibility(200, 5);
    expect(["at_risk", "not_feasible"]).toContain(result.status);
  });

  it("bottleneckStage identifies the slowest stage", () => {
    const result = calculateFeasibility(500, 30);
    expect(result.bottleneckStage.stage).toBeDefined();
    expect(result.bottleneckStage.days).toBeGreaterThan(0);
    // The bottleneck should have the largest days value among all stages
    const maxDays = Math.max(
      ...Object.values(result.stageBreakdown).map((s) => s.daysRequired)
    );
    expect(result.bottleneckStage.days).toBeCloseTo(maxDays, 0);
  });
});
