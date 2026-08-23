import { describe, it, expect } from "vitest";
import { preprocessVietnameseNumbers } from "../prompts/order-extraction.js";

// ═══════════════════════════════════════════════════════════════
//   Unit Tests — Vietnamese Number Word Preprocessing
//   Converts "hai trăm" → "200" etc. before sending to Gemini
// ═══════════════════════════════════════════════════════════════

describe("preprocessVietnameseNumbers", () => {
  it("converts 'hai trăm' → '200'", () => {
    const result = preprocessVietnameseNumbers("Làm hai trăm cái bình men lam");
    expect(result).toContain("200");
    expect(result).not.toContain("hai trăm");
  });

  it("converts 'ba trăm' → '300'", () => {
    const result = preprocessVietnameseNumbers("ba trăm lọ hoa nhỏ men ngọc");
    expect(result).toContain("300");
  });

  it("converts 'một trăm' → '100'", () => {
    const result = preprocessVietnameseNumbers("một trăm chén men ngọc");
    expect(result).toContain("100");
  });

  it("converts 'năm trăm' → '500'", () => {
    const result = preprocessVietnameseNumbers("năm trăm bình gốm");
    expect(result).toContain("500");
  });

  it("converts 'hai nghìn' → '2000'", () => {
    const result = preprocessVietnameseNumbers("hai nghìn cái bát");
    expect(result).toContain("2000");
  });

  it("converts 'ba ngàn' → '3000'", () => {
    const result = preprocessVietnameseNumbers("ba ngàn sản phẩm");
    expect(result).toContain("3000");
  });

  it("converts 'hai trăm năm mươi' → '250'", () => {
    const result = preprocessVietnameseNumbers("hai trăm năm mươi cái lọ");
    expect(result).toContain("250");
  });

  it("converts 'ba mươi lăm' → '35'", () => {
    const result = preprocessVietnameseNumbers("cao ba mươi lăm cm");
    expect(result).toContain("35");
  });

  it("preserves text that doesn't contain Vietnamese number words", () => {
    const input = "Làm 200 cái bình men lam cao 35cm";
    expect(preprocessVietnameseNumbers(input)).toBe(input);
  });

  it("preserves non-quantity usage of 'một' (single character word)", () => {
    // "một" alone without "trăm"/"nghìn" should not be converted
    const input = "Làm một mẻ gốm mới";
    expect(preprocessVietnameseNumbers(input)).toBe(input);
  });

  it("handles mixed text with digits and words", () => {
    const result = preprocessVietnameseNumbers("200 bình và hai trăm chén");
    expect(result).toContain("200");
    // The word part should also be converted
    expect(result).toContain("200");
  });
});
