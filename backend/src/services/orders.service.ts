import type { Alert, Order, Stage } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import {
  QC_CRITICAL_DEFECT_RATE,
  canTransition,
  formatOrderCode,
} from "../constants/stages.js";
import { notifyCriticalDefect, notifyStageCompleted } from "./telegram.service.js";

export class OrderNotFoundError extends Error {
  constructor() {
    super("Order not found");
    this.name = "OrderNotFoundError";
  }
}

export class InvalidStageTransitionError extends Error {
  constructor(message = "Invalid stage transition") {
    super(message);
    this.name = "InvalidStageTransitionError";
  }
}

const activeOrderFilter = { deletedAt: null };

export async function listOrders(stage?: Stage): Promise<Order[]> {
  return prisma.order.findMany({
    where: {
      ...activeOrderFilter,
      ...(stage ? { currentStage: stage } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getOrderById(id: string) {
  return prisma.order.findFirst({
    where: { id, ...activeOrderFilter },
    include: {
      stageLogs: { orderBy: { createdAt: "asc" } },
      alerts: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function softDeleteOrder(id: string): Promise<void> {
  const result = await prisma.order.updateMany({
    where: { id, ...activeOrderFilter },
    data: { deletedAt: new Date() },
  });
  if (result.count === 0) throw new OrderNotFoundError();
}

export async function advanceStage(
  orderId: string,
  toStage: Stage,
  note?: string
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();
  if (order.status === "needs_review") {
    throw new InvalidStageTransitionError("Order needs manual review before stage changes");
  }
  if (!canTransition(order.currentStage, toStage)) {
    throw new InvalidStageTransitionError();
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.order.update({
      where: { id: orderId },
      data: { currentStage: toStage },
    });
    await tx.stageLog.create({
      data: {
        orderId,
        fromStage: order.currentStage,
        toStage,
        note: note ?? null,
      },
    });
    return next;
  });

  const orderCode = formatOrderCode(updated.orderSeq);
  const detail =
    toStage === "firing" ? `nhiệt độ ${updated.firingTempCelsius}°C` : undefined;

  try {
    await notifyStageCompleted(orderCode, toStage, detail);
  } catch {
    // Telegram failure should not roll back stage transition for MVP
  }

  return updated;
}

export async function recordQcResult(
  orderId: string,
  defectCount: number
): Promise<Alert | null> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();
  if (order.currentStage !== "qc_packaging") {
    throw new InvalidStageTransitionError("QC results can only be logged at qc_packaging stage");
  }
  if (defectCount > order.quantity) {
    throw new InvalidStageTransitionError("defectCount cannot exceed batch quantity");
  }

  const defectRate = order.quantity > 0 ? defectCount / order.quantity : 0;
  const orderCode = formatOrderCode(order.orderSeq);
  const isCritical = defectRate > QC_CRITICAL_DEFECT_RATE;

  const message = isCritical
    ? `🔴 Công đoạn QC phát hiện ${defectCount}/${order.quantity} sản phẩm lỗi (${(defectRate * 100).toFixed(0)}%) ở mẻ #${orderCode} → Cần quản lý xưởng xử lý`
    : `Mẻ gốm #${orderCode} — QC ghi nhận ${defectCount}/${order.quantity} sản phẩm lỗi (${(defectRate * 100).toFixed(0)}%)`;

  const alert = await prisma.alert.create({
    data: {
      orderId,
      severity: isCritical ? "critical" : "info",
      message,
      defectCount,
      defectRate,
    },
  });

  try {
    if (isCritical) {
      await notifyCriticalDefect(orderCode, defectCount, order.quantity, defectRate);
    } else {
      await notifyStageCompleted(orderCode, "qc_packaging", message);
    }
  } catch {
    // keep alert in DB even if Telegram fails
  }

  return isCritical ? alert : null;
}

export async function listAlerts(limit = 50): Promise<Alert[]> {
  return prisma.alert.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
