/**
 * AI extraction regression tests — docs/ai-prompts.md §8
 *
 * Run: npm run test:ai (from backend/)
 * Requires GEMINI_API_KEY in .env
 */

import "dotenv/config";
import { extractOrderInfo } from "../src/services/ai.service.js";

const CASES = [
  {
    id: 1,
    input:
      "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày",
    note: "Fully-specified order",
    expectStatus: "active" as const,
    expectFields: {
      productType: "vase",
      quantity: 200,
      firingTempCelsius: 1280,
      priority: "normal",
    },
  },
  {
    id: 2,
    input: "Làm 50 cái chén men ngọc, không cần gấp",
    note: "Missing optional fields → nulls",
    expectStatus: "active" as const,
    expectFields: {
      productType: "bowl",
      quantity: 50,
      firingTempCelsius: 1250, // default for men ngọc
      priority: "normal",
    },
  },
  {
    id: 3,
    input: "Khách cần gấp 15 lọ hoa nhỏ, giao trong 3 ngày, men gì cũng được",
    note: "explicitly_urgent + unspecified glaze",
    expectStatus: "active" as const,
    expectFields: {
      productType: "jar",
      quantity: 15,
      priority: "urgent",
    },
  },
  {
    id: 4,
    input: "Cần 100 bình gốm cao 40cm, men da lươn, xong trong 20 ngày",
    note: "Default temp 1200 via da lươn",
    expectStatus: "active" as const,
    expectFields: {
      productType: "vase",
      quantity: 100,
      firingTempCelsius: 1200,
      priority: "normal",
    },
  },
  {
    id: 5,
    input: "10 tượng gốm nhỏ, không rõ men, làm càng sớm càng tốt",
    note: "Figurine + urgent phrase",
    expectStatus: "active" as const,
    expectFields: {
      productType: "figurine",
      quantity: 10,
      priority: "urgent",
    },
  },
  {
    id: 6,
    input: "300 chén ăn cơm men trắng, nung 1220 độ, giao trong 15 ngày",
    note: "Explicit temp wins",
    expectStatus: "active" as const,
    expectFields: {
      productType: "bowl",
      quantity: 300,
      firingTempCelsius: 1220,
      priority: "normal",
    },
  },
  {
    id: 7,
    input: "Làm hai trăm cái bình men lam",
    note: "Word quantity — adversarial (may or may not parse 200)",
    expectStatus: "active" as const,
    expectFields: {
      productType: "vase",
    },
  },
  {
    id: 8,
    input: "Làm gốm cho khách quen, số lượng tùy quản lý",
    note: "Missing quantity → needs_review (tests fallback path)",
    expectStatus: "needs_review" as const,
    expectFields: {},
  },
] as const;

function checkFields(
  result: { status: string; fields?: Record<string, unknown> },
  expectFields: Record<string, unknown>
): string[] {
  const errors: string[] = [];
  if (result.status !== "active" || !("fields" in result) || !result.fields) return errors;
  const fields = result.fields;
  for (const [key, expected] of Object.entries(expectFields)) {
    const actual = fields[key];
    if (actual !== expected) {
      errors.push(`  ✗ ${key}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }
  return errors;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCaseWithRetry(
  input: string,
  expectStatus: "active" | "needs_review",
  maxRetries = 3,
  baseDelay = 15000
): ReturnType<typeof extractOrderInfo> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await extractOrderInfo(input);
      if (
        result.status === "needs_review" &&
        expectStatus === "active" &&
        result.aiRawResponse &&
        typeof result.aiRawResponse === "object" &&
        "error" in (result.aiRawResponse as Record<string, unknown>)
      ) {
        const errStr = String((result.aiRawResponse as Record<string, unknown>).error);
        const isTransient =
          errStr.includes("503") ||
          errStr.includes("429") ||
          errStr.includes("RESOURCE_EXHAUSTED") ||
          errStr.includes("UNAVAILABLE");
        if (isTransient && attempt < maxRetries) {
          const delay = baseDelay * (attempt + 1);
          console.log(`   ⏳ Transient API error (503/429), waiting ${delay / 1000}s before retry (attempt ${attempt + 1}/${maxRetries})…`);
          await sleep(delay);
          continue;
        }
      }
      return result;
    } catch (err: unknown) {
      const isRateLimit =
        err instanceof Error &&
        (err.message.includes("429") || err.message.includes("503") || err.message.includes("RESOURCE_EXHAUSTED") || err.message.includes("UNAVAILABLE"));
      if (isRateLimit && attempt < maxRetries) {
        const delay = baseDelay * (attempt + 1);
        console.log(`   ⏳ Rate limited, waiting ${delay / 1000}s before retry (attempt ${attempt + 1}/${maxRetries})…`);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
  throw new Error("Unreachable");
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("  AI Extraction Regression Tests — 8 cases (ai-prompts.md §8)");
  console.log("  Free tier: 5 req/min — adding 15s delay between cases");
  console.log("═══════════════════════════════════════════════════════════════\n");

  let passed = 0;
  let failed = 0;
  const DELAY_BETWEEN_CASES = 15_000; // 15 seconds

  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i]!;

    // Add delay between cases (skip before first case)
    if (i > 0) {
      console.log(`   ⏳ Waiting ${DELAY_BETWEEN_CASES / 1000}s (rate limit)…\n`);
      await sleep(DELAY_BETWEEN_CASES);
    }

    console.log(`── Case #${c.id}: ${c.note} ──`);
    console.log(`   Input: "${c.input.slice(0, 70)}${c.input.length > 70 ? "…" : ""}"`);

    try {
      const result = await runCaseWithRetry(c.input, c.expectStatus);
      console.log(`   Status: ${result.status} (expected: ${c.expectStatus})`);

      const statusOk = result.status === c.expectStatus;
      if (!statusOk) {
        console.log(`   ✗ FAIL — wrong status`);
        failed++;
        console.log(`   Raw: ${JSON.stringify(result.aiRawResponse)}\n`);
        continue;
      }

      if (result.status === "active") {
        console.log(`   Fields: ${JSON.stringify(result.fields, null, 2)}`);
        const fieldErrors = checkFields(
          result as { status: string; fields: Record<string, unknown> },
          c.expectFields as Record<string, unknown>
        );
        if (fieldErrors.length > 0) {
          console.log(`   ✗ FAIL — field mismatches:`);
          fieldErrors.forEach((e) => console.log(e));
          failed++;
        } else {
          console.log(`   ✓ PASS`);
          passed++;
        }
      } else {
        console.log(`   ✓ PASS (correctly identified as needs_review)`);
        console.log(`   Raw: ${JSON.stringify(result.aiRawResponse)}`);
        passed++;
      }
    } catch (err) {
      console.log(`   ✗ ERROR: ${err}`);
      failed++;
    }
    console.log();
  }

  console.log("═══════════════════════════════════════════════════════════════");
  console.log(`  Results: ${passed} passed, ${failed} failed, ${CASES.length} total`);
  console.log("═══════════════════════════════════════════════════════════════");

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

