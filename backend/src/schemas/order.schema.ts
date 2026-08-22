import { z } from "zod";
import type { Stage } from "@prisma/client";

export const AiOutputSchema = z.object({
  product_type: z.enum(["vase", "bowl", "jar", "figurine", "other"]),
  quantity: z.number().int().positive(),
  pattern: z.string().nullable(),
  glaze_type_raw: z.string(),
  height_cm: z.number().positive().nullable(),
  firing_temp_celsius: z.number().nullable(),
  deadline_days: z.number().int().positive().nullable(),
  explicitly_urgent: z.boolean(),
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
});

export const QcResultBodySchema = z.object({
  defectCount: z.number().int().min(0),
});

export type UpdateStageBody = z.infer<typeof UpdateStageBodySchema>;

export { type Stage };
