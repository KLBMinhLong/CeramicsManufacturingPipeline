import { z } from "zod";
import type { Stage } from "@prisma/client";

export const PRODUCT_TYPE_MAP: Record<string, string> = {
  vase: "Bình gốm",
  bowl: "Chén / Bát",
  jar: "Lọ / Hũ",
  figurine: "Tượng gốm",
  other: "Khác",
};

export const AiOutputSchema = z.object({
  product_type: z.enum(["vase", "bowl", "jar", "figurine", "other"]),
  quantity: z.number().int().positive(),
  pattern: z.string().nullable(),
  glaze_type_raw: z.string(),
  height_cm: z.number().positive().nullable(),
  firing_temp_celsius: z.number().nullable(),
  deadline_days: z.number().int().positive().nullable(),
  explicitly_urgent: z.boolean(),
  missing_fields: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
});

export type AiOutput = z.infer<typeof AiOutputSchema>;

export const aiOutputJsonSchema = z.toJSONSchema(AiOutputSchema);

export const CreateOrderBodySchema = z.object({
  rawDescription: z.string().min(1, "rawDescription is required"),
});

export const UpdateStageBodySchema = z.object({
  toStage: z.enum([
    "forming",
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
    "qc_packaging",
  ]),
  note: z.string().optional(),
  actor: z.string().optional(),
});

export const QcResultBodySchema = z.object({
  defectCount: z.number().int().min(0),
});

export const ApproveOrderBodySchema = z.object({
  note: z.string().optional(),
  approvedBy: z.string().optional(),
});

export const RejectOrderBodySchema = z.object({
  reason: z.string().min(1, "Lý do từ chối là bắt buộc"),
  rejectedBy: z.string().optional(),
});

export const EditOrderBodySchema = z.object({
  productType: z.string().optional(),
  quantity: z.number().int().positive().optional(),
  glazeType: z.string().optional(),
  heightCm: z.number().positive().nullable().optional(),
  firingTempCelsius: z.number().int().positive().optional(),
  pattern: z.string().nullable().optional(),
  deadlineDays: z.number().int().positive().nullable().optional(),
  priority: z.enum(["normal", "urgent"]).optional(),
  note: z.string().optional(),
});

export const OverrideFeasibilityBodySchema = z.object({
  reason: z.string().min(1, "Lý do phê duyệt vượt hạn mức là bắt buộc"),
  overriddenBy: z.string().optional(),
});

export const ReworkBodySchema = z.object({
  quantity: z.number().int().positive(),
  targetStage: z.enum([
    "forming",
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
  ]),
  reason: z.string().min(1, "Lý do làm lại là bắt buộc"),
});

export const ScrapBodySchema = z.object({
  scrapQuantity: z.number().int().positive(),
  reason: z.string().min(1, "Lý do hủy phế phẩm là bắt buộc"),
});

export type UpdateStageBody = z.infer<typeof UpdateStageBodySchema>;
export type EditOrderBody = z.infer<typeof EditOrderBodySchema>;
export type ApproveOrderBody = z.infer<typeof ApproveOrderBodySchema>;
export type RejectOrderBody = z.infer<typeof RejectOrderBodySchema>;
export type ReworkBody = z.infer<typeof ReworkBodySchema>;
export type ScrapBody = z.infer<typeof ScrapBodySchema>;

export { type Stage };
