import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { prisma } from "../db/prisma.js";
import { extractOrderInfo } from "../services/ai.service.js";
import {
  InvalidStageTransitionError,
  OrderNotFoundError,
  advanceStage,
  getOrderById,
  listAlerts,
  listOrders,
  recordQcResult,
  softDeleteOrder,
} from "../services/orders.service.js";
import {
  CreateOrderBodySchema,
  QcResultBodySchema,
  UpdateStageBodySchema,
} from "../schemas/order.schema.js";
import { serializeOrder, serializeOrderDetail } from "../utils/serialize-order.js";
import type { Stage } from "@prisma/client";

export async function createOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const { rawDescription } = CreateOrderBodySchema.parse(req.body);
    const extraction = await extractOrderInfo(rawDescription);

    if (extraction.status === "needs_review") {
      const order = await prisma.order.create({
        data: {
          rawDescription,
          aiRawResponse: extraction.aiRawResponse as object,
          productType: "pending",
          quantity: 0,
          glazeType: "pending",
          firingTempCelsius: 0,
          clayEstimateKg: 0,
          status: "needs_review",
        },
      });
      return res.status(201).json(serializeOrder(order));
    }

    const { fields, aiRawResponse } = extraction;
    const order = await prisma.order.create({
      data: {
        rawDescription,
        aiRawResponse: aiRawResponse as object,
        productType: fields.productType,
        quantity: fields.quantity,
        pattern: fields.pattern,
        glazeType: fields.glazeType,
        heightCm: fields.heightCm,
        firingTempCelsius: fields.firingTempCelsius,
        clayEstimateKg: fields.clayEstimateKg,
        deadlineDays: fields.deadlineDays,
        priority: fields.priority,
        status: "active",
      },
    });
    return res.status(201).json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function getOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const stage = req.query.stage as Stage | undefined;
    const orders = await listOrders(stage);
    res.json(orders.map(serializeOrder));
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const order = await getOrderById(req.params.id!);
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json(serializeOrderDetail(order));
  } catch (err) {
    next(err);
  }
}

export async function patchOrderStage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = UpdateStageBodySchema.parse(req.body);
    const order = await advanceStage(req.params.id!, body.toStage, body.note);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postQcResult(req: Request, res: Response, next: NextFunction) {
  try {
    const { defectCount } = QcResultBodySchema.parse(req.body);
    const alert = await recordQcResult(req.params.id!, defectCount);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

export async function deleteOrder(req: Request, res: Response, next: NextFunction) {
  try {
    await softDeleteOrder(req.params.id!);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function getAlerts(_req: Request, res: Response, next: NextFunction) {
  try {
    const alerts = await listAlerts();
    res.json(alerts);
  } catch (err) {
    next(err);
  }
}

export function ordersErrorHandler(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues[0]?.message ?? "Validation error" });
  }
  if (err instanceof OrderNotFoundError) {
    return res.status(404).json({ error: err.message });
  }
  if (err instanceof InvalidStageTransitionError) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
}
