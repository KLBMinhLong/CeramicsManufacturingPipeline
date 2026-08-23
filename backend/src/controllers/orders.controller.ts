import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { prisma } from "../db/prisma.js";
import { extractOrderInfo } from "../services/ai.service.js";
import {
  InvalidStageTransitionError,
  OrderActionForbiddenError,
  OrderNotFoundError,
  advanceStage,
  approveOrder,
  editOrder,
  getOrderById,
  initiateRework,
  listAlerts,
  listOrders,
  overrideFeasibility,
  recordQcResult,
  recordScrap,
  rejectOrder,
  softDeleteOrder,
} from "../services/orders.service.js";
import {
  ApproveOrderBodySchema,
  CreateOrderBodySchema,
  EditOrderBodySchema,
  OverrideFeasibilityBodySchema,
  PRODUCT_TYPE_MAP,
  QcResultBodySchema,
  RejectOrderBodySchema,
  ReworkBodySchema,
  ScrapBodySchema,
  UpdateStageBodySchema,
} from "../schemas/order.schema.js";
import { serializeOrder, serializeOrderDetail } from "../utils/serialize-order.js";
import { calculateFeasibility } from "../services/feasibility.service.js";
import { type Stage, type OrderStatus, Prisma } from "@prisma/client";
import { formatOrderCode } from "../constants/stages.js";
import { notifyNewOrderCreatedWithButtons } from "../services/telegram.service.js";

export async function createOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const { rawDescription } = CreateOrderBodySchema.parse(req.body);
    const extraction = await extractOrderInfo(rawDescription);

    if (extraction.status === "needs_review") {
      const order = await prisma.order.create({
        data: {
          rawDescription,
          aiRawResponse: extraction.aiRawResponse as object,
          productType: "other",
          quantity: 0,
          glazeType: "unspecified",
          firingTempCelsius: 1200,
          clayEstimateKg: 0,
          status: "needs_input",
          missingFields: extraction.missingFields,
          warnings: extraction.warnings,
        },
      });

      await prisma.productionLog.create({
        data: {
          orderId: order.id,
          actor: "Hệ thống AI Gemini",
          actorType: "SYSTEM",
          action: "ORDER_CREATED_NEEDS_INPUT",
          note: `Đơn hàng cần bổ sung thông số: [${extraction.missingFields.join(", ")}]`,
        },
      });

      return res.status(201).json(serializeOrder(order));
    }

    const { fields, aiRawResponse } = extraction;
    const feasibility = calculateFeasibility(fields.quantity, fields.deadlineDays);

    const hasMissingCritical = !fields.quantity || fields.quantity <= 0;
    const orderStatus = hasMissingCritical ? "needs_input" : "ready_for_review";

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
        status: orderStatus,
        missingFields: fields.missingFields && fields.missingFields.length > 0 ? fields.missingFields : Prisma.DbNull,
        warnings: fields.warnings && fields.warnings.length > 0 ? fields.warnings : Prisma.DbNull,
        feasibilityStatus: feasibility.status,
        feasibilityNote: feasibility.note,
      },
    });

    const productLabel = PRODUCT_TYPE_MAP[fields.productType] || fields.productType;
    await prisma.productionLog.create({
      data: {
        orderId: order.id,
        actor: "Hệ thống AI Gemini",
        actorType: "SYSTEM",
        action: orderStatus === "needs_input" ? "ORDER_CREATED_NEEDS_INPUT" : "ORDER_CREATED_READY_FOR_REVIEW",
        note: `Bóc tách thành công: ${fields.quantity} ${productLabel}, men ${fields.glazeType}. Khả năng đáp ứng: ${feasibility.status}.${
          fields.missingFields && fields.missingFields.length > 0 ? ` (Thiếu: ${fields.missingFields.join(", ")})` : ""
        }`,
      },
    });

    // Notify Telegram with interactive buttons
    try {
      await notifyNewOrderCreatedWithButtons({
        orderId: order.id,
        orderCode: formatOrderCode(order.orderSeq),
        productTypeVi: productLabel,
        quantity: order.quantity,
        glazeTypeVi: order.glazeType,
        firingTemp: order.firingTempCelsius,
        deadlineDays: order.deadlineDays,
        feasibilityStatus: order.feasibilityStatus,
        missingFields: order.missingFields as string[] | null,
      });
    } catch {
      // telegram optional
    }

    return res.status(201).json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function patchFillMissing(req: Request, res: Response, next: NextFunction) {
  try {
    const id = req.params.id as string;
    const body = EditOrderBodySchema.parse(req.body);
    const order = await editOrder(id, {
      ...body,
      note: body.note || "Đã bổ sung đầy đủ các trường thông số còn thiếu",
    });
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function getOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const stage = req.query.stage as Stage | undefined;
    const status = req.query.status as OrderStatus | undefined;
    const search = req.query.search as string | undefined;

    const orders = await listOrders({ stage, status, search });
    res.json(orders.map(serializeOrder));
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const order = await getOrderById(req.params.id!);
    if (!order) return res.status(404).json({ error: "Không tìm thấy đơn hàng" });
    res.json(serializeOrderDetail(order));
  } catch (err) {
    next(err);
  }
}

export async function getOrderFeasibility(req: Request, res: Response, next: NextFunction) {
  try {
    const { getOrderFeasibilityAnalysis } = await import("../services/feasibility.service.js");
    const analysis = await getOrderFeasibilityAnalysis(req.params.id!);
    res.json(analysis);
  } catch (err) {
    next(err);
  }
}

export async function patchOrderStage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = UpdateStageBodySchema.parse(req.body);
    const order = await advanceStage(req.params.id!, body.toStage, body.note, body.actor);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postApproveOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const body = ApproveOrderBodySchema.parse(req.body);
    const order = await approveOrder(req.params.id!, body.note, body.approvedBy);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postRejectOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const body = RejectOrderBodySchema.parse(req.body);
    const order = await rejectOrder(req.params.id!, body.reason, body.rejectedBy);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function patchEditOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const body = EditOrderBodySchema.parse(req.body);
    const order = await editOrder(req.params.id!, body);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postOverrideFeasibility(req: Request, res: Response, next: NextFunction) {
  try {
    const body = OverrideFeasibilityBodySchema.parse(req.body);
    const order = await overrideFeasibility(req.params.id!, body.reason, body.overriddenBy);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postRework(req: Request, res: Response, next: NextFunction) {
  try {
    const body = ReworkBodySchema.parse(req.body);
    const order = await initiateRework(req.params.id!, body.quantity, body.targetStage, body.reason);
    res.json(serializeOrder(order));
  } catch (err) {
    next(err);
  }
}

export async function postScrap(req: Request, res: Response, next: NextFunction) {
  try {
    const body = ScrapBodySchema.parse(req.body);
    const order = await recordScrap(req.params.id!, body.scrapQuantity, body.reason);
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
    return res.status(400).json({ error: err.issues[0]?.message ?? "Lỗi xác thực dữ liệu" });
  }
  if (err instanceof OrderNotFoundError) {
    return res.status(404).json({ error: err.message });
  }
  if (err instanceof InvalidStageTransitionError || err instanceof OrderActionForbiddenError) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
}
