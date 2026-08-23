/** System prompt for order extraction — source: docs/ai-prompts.md §4 */

export const ORDER_EXTRACTION_SYSTEM_PROMPT = `You are an order-intake assistant for a ceramics workshop (xưởng gốm) in Vietnam.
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

Now extract from the user's order description below, following the exact same rules.`;

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.7-flash";

// ── Vietnamese number preprocessing ────────────────────────
// Converts common Vietnamese word-based quantities to digits
// before sending to Gemini, to improve extraction reliability.

const VN_UNITS: Record<string, number> = {
  "không": 0, "một": 1, "hai": 2, "ba": 3, "bốn": 4, "bón": 4,
  "năm": 5, "sáu": 6, "bảy": 7, "bẩy": 7, "tám": 8, "chín": 9,
  "mười": 10, "mươi": 10, "mười một": 11, "mười hai": 12, "mười ba": 13,
  "mười bốn": 14, "mười lăm": 15, "mười sáu": 16, "mười bảy": 17,
  "mười tám": 18, "mười chín": 19,
};

const VN_NUMBER_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  // "hai trăm năm mươi" → 250
  [/\b(một|hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+nghìn\b/gi, (m) => {
    const d = VN_UNITS[m[1]!.toLowerCase()] ?? 0;
    return String(d * 1000);
  }],
  [/\b(một|hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+ngàn\b/gi, (m) => {
    const d = VN_UNITS[m[1]!.toLowerCase()] ?? 0;
    return String(d * 1000);
  }],
  [/\b(một|hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+trăm\s+(một|hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+mươi\s*(lăm|một|hai|ba|bốn|năm|sáu|bảy|tám|chín)?\b/gi, (m) => {
    const h = VN_UNITS[m[1]!.toLowerCase()] ?? 0;
    const t = VN_UNITS[m[2]!.toLowerCase()] ?? 0;
    let u = 0;
    if (m[3]) {
      u = m[3].toLowerCase() === "lăm" ? 5 : (VN_UNITS[m[3].toLowerCase()] ?? 0);
    }
    return String(h * 100 + t * 10 + u);
  }],
  [/\b(một|hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+trăm\b/gi, (m) => {
    const d = VN_UNITS[m[1]!.toLowerCase()] ?? 0;
    return String(d * 100);
  }],
  [/\b(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+mươi\s*(lăm|một|hai|ba|bốn|năm|sáu|bảy|tám|chín)?\b/gi, (m) => {
    const t = VN_UNITS[m[1]!.toLowerCase()] ?? 0;
    let u = 0;
    if (m[2]) {
      u = m[2].toLowerCase() === "lăm" ? 5 : (VN_UNITS[m[2].toLowerCase()] ?? 0);
    }
    return String(t * 10 + u);
  }],
];

/**
 * Preprocesses Vietnamese text to convert word-based numbers to digits.
 * This runs BEFORE sending to Gemini to improve extraction accuracy.
 */
export function preprocessVietnameseNumbers(text: string): string {
  let result = text;
  for (const [pattern, replacer] of VN_NUMBER_PATTERNS) {
    result = result.replace(pattern, (...args) => {
      // Build match array from replace args
      const match = args as unknown as RegExpMatchArray;
      return replacer(match);
    });
  }
  return result;
}
