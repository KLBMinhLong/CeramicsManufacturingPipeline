import { type Alert, type Order, type Stage, type OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import {
  QC_CRITICAL_DEFECT_RATE,
  STAGE_LABELS_VI,
  canTransition,
  formatOrderCode,
} from "../constants/stages.js";
import { notifyCriticalDefect, notifyOrderApproved, notifyStageCompleted, sendTelegramAlert } from "./telegram.service.js";
import { calculateFeasibility } from "./feasibility.service.js";
import { estimateClayKg, resolveFiringTemp, resolvePriority } from "./order-defaults.js";
import { type EditOrderBody, PRODUCT_TYPE_MAP } from "../schemas/order.schema.js";

export class OrderNotFoundError extends Error {
  constructor() {
    super("Không tìm thấy đơn hàng");
    this.name = "OrderNotFoundError";
  }
}

export class InvalidStageTransitionError extends Error {
  constructor(message = "Chuyển công đoạn không hợp lệ") {
    super(message);
    this.name = "InvalidStageTransitionError";
  }
}

export class OrderActionForbiddenError extends Error {
  constructor(message = "Thao tác không được phép trên trạng thái hiện tại của đơn hàng") {
    super(message);
    this.name = "OrderActionForbiddenError";
  }
}

const activeOrderFilter = { deletedAt: null };

export async function listOrders(options?: {
  stage?: Stage;
  status?: OrderStatus;
  search?: string;
}): Promise<Order[]> {
  return prisma.order.findMany({
    where: {
      ...activeOrderFilter,
      ...(options?.stage ? { currentStage: options.stage } : {}),
      ...(options?.status ? { status: options.status } : {}),
      ...(options?.search
        ? {
            OR: [
              { rawDescription: { contains: options.search, mode: "insensitive" } },
              { productType: { contains: options.search, mode: "insensitive" } },
              { glazeType: { contains: options.search, mode: "insensitive" } },
            ],
          }
        : {}),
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
      reworks: { orderBy: { createdAt: "desc" } },
      productionLogs: { orderBy: { createdAt: "asc" } },
    },
  });
}

export async function softDeleteOrder(id: string): Promise<void> {
  const result = await prisma.order.updateMany({
    where: { id, ...activeOrderFilter },
    data: { deletedAt: new Date(), status: "cancelled" },
  });
  if (result.count === 0) throw new OrderNotFoundError();

  await prisma.productionLog.create({
    data: {
      orderId: id,
      actor: "Quản lý xưởng",
      actorType: "USER",
      action: "ORDER_DELETED",
      note: "Đơn hàng đã được xóa mềm (soft-delete)",
    },
  });
}

/**
 * Phê duyệt đơn hàng -> chuyển sang in_production để bắt đầu công đoạn Forming
 */
export async function approveOrder(
  orderId: string,
  note?: string,
  approvedBy = "Quản lý xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  if (order.status === "completed") {
    throw new OrderActionForbiddenError(
      "Đơn hàng này đã hoàn tất xuất xưởng và đã chuyển vào Kho lưu trữ, không thể duyệt lại!"
    );
  }

  if (order.status === "approved" || order.status === "in_production") {
    throw new OrderActionForbiddenError(
      "Đơn hàng này đã được phê duyệt và hiện đang trong chuyền sản xuất!"
    );
  }

  if (order.status === "cancelled" || order.status === "rejected") {
    throw new OrderActionForbiddenError(
      `Đơn hàng đang ở trạng thái "${order.status}", không thể duyệt vào sản xuất!`
    );
  }

  if (order.status !== "ready_for_review" && order.status !== "needs_input" && order.status !== "needs_review") {
    throw new OrderActionForbiddenError(`Không thể duyệt đơn ở trạng thái: ${order.status}`);
  }

  if (order.feasibilityStatus === "not_feasible") {
    throw new OrderActionForbiddenError(
      "Đơn hàng vượt quá công suất xưởng (not_feasible). Cần thực hiện phê duyệt vượt hạn mức kèm lý do trước khi đưa vào sản xuất."
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.order.update({
      where: { id: orderId },
      data: {
        status: "in_production",
        currentStage: "forming",
        approvedBy,
        approvedAt: new Date(),
      },
    });

    await tx.productionLog.create({
      data: {
        orderId,
        actor: approvedBy,
        actorType: "USER",
        action: "MANAGER_APPROVED",
        note: note ? `Đã duyệt đơn: ${note}` : "Quản lý xưởng đã phê duyệt đơn vào sản xuất",
      },
    });

    await tx.stageLog.create({
      data: {
        orderId,
        fromStage: null,
        toStage: "forming",
        note: "Bắt đầu quy trình sản xuất sau khi quản lý duyệt",
      },
    });

    return next;
  });

  const orderCode = formatOrderCode(updated.orderSeq);
  try {
    await notifyOrderApproved(orderCode, updated.id, approvedBy);
  } catch {
    // telegram optional
  }

  return updated;
}

/**
 * Từ chối đơn hàng
 */
export async function rejectOrder(
  orderId: string,
  reason: string,
  rejectedBy = "Quản lý xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  if (order.status === "completed") {
    throw new OrderActionForbiddenError("Đơn hàng này đã hoàn tất xuất xưởng, không thể từ chối!");
  }
  if (order.status === "in_production" || order.status === "approved") {
    throw new OrderActionForbiddenError("Đơn hàng đang trong chuyền sản xuất, không thể từ chối!");
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      status: "rejected",
      rejectedBy,
      rejectedAt: new Date(),
      rejectionReason: reason,
    },
  });

  await prisma.productionLog.create({
    data: {
      orderId,
      actor: rejectedBy,
      actorType: "USER",
      action: "MANAGER_REJECTED",
      note: `Từ chối đơn hàng: ${reason}`,
    },
  });

  return updated;
}

/**
 * Chỉnh sửa & cập nhật thông số đơn hàng (Human-in-the-loop)
 */
export async function editOrder(
  orderId: string,
  data: EditOrderBody,
  actor = "Nhân viên xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  if (order.status === "completed") {
    throw new OrderActionForbiddenError("Đơn hàng này đã hoàn tất xuất xưởng, không thể chỉnh sửa!");
  }

  const productType = data.productType ?? order.productType;
  const quantity = data.quantity ?? order.quantity;
  const glazeType = data.glazeType ?? order.glazeType;
  const heightCm = data.heightCm !== undefined ? data.heightCm : order.heightCm;
  const pattern = data.pattern !== undefined ? data.pattern : order.pattern;
  const deadlineDays = data.deadlineDays !== undefined ? data.deadlineDays : order.deadlineDays;

  // Tính toán lại các thông số tất định
  const firingTempCelsius = data.firingTempCelsius ?? resolveFiringTemp(null, glazeType);
  const clayEstimateKg = estimateClayKg(
    (productType as any) || "vase",
    quantity,
    heightCm
  );
  const priority = data.priority ?? resolvePriority(deadlineDays, false);

  // Tính lại tính khả thi
  const feasibility = calculateFeasibility(quantity, deadlineDays);

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      productType,
      quantity,
      glazeType,
      heightCm,
      pattern,
      deadlineDays,
      firingTempCelsius,
      clayEstimateKg,
      priority,
      feasibilityStatus: feasibility.status,
      feasibilityNote: feasibility.note,
      missingFields: Prisma.DbNull,
      status: order.status === "needs_input" || order.status === "needs_review" ? "ready_for_review" : order.status,
    },
  });

  await prisma.productionLog.create({
    data: {
      orderId,
      actor,
      actorType: "USER",
      action: "ORDER_EDITED",
      note: data.note || `Đã chỉnh sửa thông số: ${quantity} ${productType}, men ${glazeType}, nung ${firingTempCelsius}°C`,
    },
  });

  return updated;
}

/**
 * Phê duyệt vượt hạn mức (Override Feasibility)
 */
export async function overrideFeasibility(
  orderId: string,
  reason: string,
  overriddenBy = "Quản lý xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  if (order.status !== "ready_for_review" && order.status !== "needs_input" && order.status !== "needs_review") {
    throw new OrderActionForbiddenError("Chỉ có thể phê duyệt vượt hạn mức khi đơn còn ở Cổng kiểm duyệt!");
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      feasibilityStatus: "overridden",
      overriddenBy,
      overrideReason: reason,
      status: "ready_for_review",
    },
  });

  await prisma.productionLog.create({
    data: {
      orderId,
      actor: overriddenBy,
      actorType: "USER",
      action: "FEASIBILITY_OVERRIDDEN",
      note: `Xác nhận vượt hạn mức: ${reason}`,
    },
  });

  return updated;
}

/**
 * Chuyển công đoạn sản xuất kế tiếp
 */
export async function advanceStage(
  orderId: string,
  toStage: Stage,
  note?: string,
  actor = "Thợ gốm"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  if (order.status === "completed") {
    throw new InvalidStageTransitionError(
      "Mẻ gốm này đã hoàn tất xuất xưởng và chuyển vào Kho lưu trữ, không thể chuyển tiếp công đoạn."
    );
  }
  if (order.status === "needs_input" || order.status === "ready_for_review" || order.status === "rejected") {
    throw new InvalidStageTransitionError("Đơn hàng cần được Quản lý duyệt trước khi chuyển công đoạn.");
  }
  if (!canTransition(order.currentStage, toStage)) {
    throw new InvalidStageTransitionError(
      `Không thể chuyển từ "${STAGE_LABELS_VI[order.currentStage]}" sang "${STAGE_LABELS_VI[toStage]}". Chỉ được tiến đúng 1 bước tiếp theo.`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.order.update({
      where: { id: orderId },
      data: {
        currentStage: toStage,
        status: toStage === "qc_packaging" ? "in_production" : order.status,
      },
    });
    await tx.stageLog.create({
      data: {
        orderId,
        fromStage: order.currentStage,
        toStage,
        note: note ?? null,
      },
    });
    await tx.productionLog.create({
      data: {
        orderId,
        actor,
        actorType: "USER",
        action: "STAGE_TRANSITION",
        note: note
          ? `${STAGE_LABELS_VI[order.currentStage]} → ${STAGE_LABELS_VI[toStage]} (${note})`
          : `Chuyển công đoạn: ${STAGE_LABELS_VI[order.currentStage]} → ${STAGE_LABELS_VI[toStage]}`,
      },
    });
    return next;
  });

  const orderCode = formatOrderCode(updated.orderSeq);
  const detail =
    toStage === "firing" ? `nhiệt độ nung ${updated.firingTempCelsius}°C` : undefined;

  try {
    await notifyStageCompleted(orderCode, toStage, detail, orderId);
  } catch {
    // telegram optional
  }

  return updated;
}

/**
 * Ghi nhận kết quả QC
 */
export async function recordQcResult(
  orderId: string,
  defectCount: number,
  actor = "KCS / Kiểm định viên"
): Promise<Alert | null> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();
  if (order.status === "completed") {
    throw new InvalidStageTransitionError("Mẻ gốm này đã hoàn tất kiểm định QC và chuyển vào Kho lưu trữ trước đó.");
  }
  if (order.currentStage !== "qc_packaging") {
    throw new InvalidStageTransitionError("Kết quả QC chỉ có thể ghi nhận tại công đoạn QC & Đóng gói");
  }
  if (defectCount > order.quantity) {
    throw new InvalidStageTransitionError("Số lượng lỗi không thể lớn hơn tổng số lượng mẻ gốm");
  }

  const defectRate = order.quantity > 0 ? defectCount / order.quantity : 0;
  const orderCode = formatOrderCode(order.orderSeq);
  const isCritical = defectRate > QC_CRITICAL_DEFECT_RATE;
  const passedQuantity = Math.max(0, order.quantity - defectCount);

  const message = isCritical
    ? `Công đoạn QC phát hiện ${defectCount}/${order.quantity} sản phẩm lỗi (${(defectRate * 100).toFixed(0)}%) ở mẻ #${orderCode} → Cần quản lý xưởng xử lý`
    : `Mẻ gốm #${orderCode} — QC đạt tiêu chuẩn: ${passedQuantity}/${order.quantity} sản phẩm đạt chuẩn (${defectCount} lỗi). Hoàn tất xuất xưởng!`;

  const alert = await prisma.alert.create({
    data: {
      orderId,
      severity: isCritical ? "critical" : "info",
      message,
      defectCount,
      defectRate,
    },
  });

  // Nếu QC đạt chuẩn (lỗi <= 10%), hoàn tất mẻ gốm và chuyển vào lưu trữ
  if (!isCritical) {
    await prisma.order.update({
      where: { id: orderId },
      data: {
        passedQuantity,
        scrapQuantity: defectCount,
        status: "completed",
      },
    });
  }

  await prisma.productionLog.create({
    data: {
      orderId,
      actor,
      actorType: "USER",
      action: isCritical ? "QC_FAILED_CRITICAL" : "QC_PASSED",
      note: isCritical
        ? `Ghi nhận QC: ${defectCount}/${order.quantity} lỗi (${(defectRate * 100).toFixed(1)}%) [VƯỢT NGƯỠNG 10%]`
        : `Kiểm định QC đạt chuẩn: ${passedQuantity}/${order.quantity} sản phẩm đạt chuẩn (${defectCount} lỗi). Hoàn tất mẻ gốm và chuyển vào lưu trữ.`,
    },
  });

  try {
    if (isCritical) {
      await notifyCriticalDefect(orderCode, defectCount, order.quantity, defectRate, orderId);
    } else {
      await notifyStageCompleted(orderCode, "qc_packaging", message);
    }
  } catch {
    // telegram optional
  }

  return isCritical ? alert : null;
}

/**
 * Điều phối Làm lại (Rework) về công đoạn phù hợp
 */
export async function initiateRework(
  orderId: string,
  quantity: number,
  targetStage: Stage,
  reason: string,
  actor = "Quản lý xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  const updated = await prisma.$transaction(async (tx) => {
    await tx.rework.create({
      data: {
        orderId,
        quantity,
        targetStage,
        reason,
        createdBy: actor,
      },
    });

    const next = await tx.order.update({
      where: { id: orderId },
      data: {
        currentStage: targetStage,
        status: "in_production",
      },
    });

    await tx.productionLog.create({
      data: {
        orderId,
        actor,
        actorType: "USER",
        action: "REWORK_INITIATED",
        note: `Điều phối làm lại ${quantity} sản phẩm về công đoạn ${STAGE_LABELS_VI[targetStage]}. Lý do: ${reason}`,
      },
    });

    await tx.stageLog.create({
      data: {
        orderId,
        fromStage: order.currentStage,
        toStage: targetStage,
        note: `Làm lại ${quantity} sản phẩm (${reason})`,
      },
    });

    return next;
  });

  const orderCode = formatOrderCode(updated.orderSeq);
  try {
    await sendTelegramAlert(
      `Mẻ gốm #${orderCode} đã được Quản lý điều phối LÀM LẠI ${quantity} sản phẩm về công đoạn ${STAGE_LABELS_VI[targetStage]} do: ${reason}`
    );
  } catch {
    // telegram optional
  }

  return updated;
}

/**
 * Hủy phế phẩm (Scrap) và hoàn thành mẻ gốm
 */
export async function recordScrap(
  orderId: string,
  scrapQuantity: number,
  reason: string,
  actor = "Quản lý xưởng"
): Promise<Order> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ...activeOrderFilter },
  });
  if (!order) throw new OrderNotFoundError();

  const passedQuantity = Math.max(0, order.quantity - scrapQuantity);

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      scrapQuantity,
      passedQuantity,
      status: "completed",
    },
  });

  await prisma.productionLog.create({
    data: {
      orderId,
      actor,
      actorType: "USER",
      action: "SCRAP_RECORDED",
      note: `Hủy ${scrapQuantity} phế phẩm (${reason}). Hoàn thành mẻ gốm với ${passedQuantity} sản phẩm đạt chuẩn.`,
    },
  });

  const orderCode = formatOrderCode(updated.orderSeq);
  try {
    await sendTelegramAlert(
      `Mẻ gốm #${orderCode} đã hoàn tất kiểm định: Đã hủy ${scrapQuantity} phế phẩm (${reason}), xuất xưởng ${passedQuantity}/${order.quantity} sản phẩm đạt tiêu chuẩn.`
    );
  } catch {
    // telegram optional
  }

  return updated;
}

export async function listAlerts(limit = 50): Promise<Alert[]> {
  return prisma.alert.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
