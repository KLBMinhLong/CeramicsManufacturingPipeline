import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { getWorkshopCapacityStatus, updateCapacityConfig } from "../services/feasibility.service.js";
import type { Stage } from "@prisma/client";

export const capacityRouter = Router();

const UpdateCapacityBodySchema = z.object({
  stepType: z.enum([
    "forming",
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
    "qc_packaging",
  ]),
  dailyCapacity: z.number().int().positive("Định mức ngày phải lớn hơn 0"),
  batchCapacity: z.number().int().positive().nullable().optional(),
});

capacityRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const status = await getWorkshopCapacityStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

capacityRouter.patch("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = UpdateCapacityBodySchema.parse(req.body);
    await updateCapacityConfig(body.stepType as Stage, body.dailyCapacity, body.batchCapacity);
    const updated = await getWorkshopCapacityStatus();
    res.json(updated);
  } catch (err) {
    next(err);
  }
});
