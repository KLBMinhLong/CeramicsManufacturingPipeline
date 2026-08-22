import type { AiOutput } from "../schemas/order.schema.js";

const GLAZE_TEMP_DEFAULTS: { keywords: string[]; temp: number }[] = [
  { keywords: ["men lam"], temp: 1280 },
  { keywords: ["men ngọc", "celadon"], temp: 1250 },
  { keywords: ["da lươn"], temp: 1200 },
];

export function resolveFiringTemp(aiTemp: number | null, glazeRaw: string): number {
  if (aiTemp !== null) return aiTemp;
  const match = GLAZE_TEMP_DEFAULTS.find((g) =>
    g.keywords.some((k) => glazeRaw.toLowerCase().includes(k))
  );
  return match?.temp ?? 1200;
}

const CLAY_KG_PER_PIECE_BASE: Record<AiOutput["product_type"], number> = {
  vase: 2.4,
  bowl: 0.8,
  jar: 1.5,
  figurine: 0.5,
  other: 1.0,
};

const BASELINE_HEIGHT_CM = 35;

export function estimateClayKg(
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

export function resolvePriority(
  deadlineDays: number | null,
  explicitlyUrgent: boolean
): "normal" | "urgent" {
  if (explicitlyUrgent) return "urgent";
  if (deadlineDays !== null && deadlineDays <= 5) return "urgent";
  return "normal";
}

export function failsSanityCheck(o: {
  firingTempCelsius: number;
  quantity: number;
  clayEstimateKg: number;
}): boolean {
  return (
    o.firingTempCelsius < 800 ||
    o.firingTempCelsius > 1400 ||
    o.quantity > 5000 ||
    o.clayEstimateKg <= 0
  );
}

export function normalizeGlazeType(glazeRaw: string): string {
  const trimmed = glazeRaw.trim();
  return trimmed.length > 0 ? trimmed : "unspecified";
}
