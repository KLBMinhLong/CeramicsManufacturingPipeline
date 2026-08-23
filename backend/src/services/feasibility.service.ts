import { type FeasibilityStatus, type Stage } from "@prisma/client";
import { prisma } from "../db/prisma.js";

export interface StageCapacity {
  dailyCapacity: number; // số lượng sản phẩm tối đa / ngày
  unit: string;
}

export const WORKSHOP_CAPACITY: Record<Stage, StageCapacity> = {
  forming: { dailyCapacity: 100, unit: "cái/ngày" },
  drying_trimming: { dailyCapacity: 150, unit: "cái/ngày" },
  decorating: { dailyCapacity: 120, unit: "cái/ngày" },
  glazing: { dailyCapacity: 150, unit: "cái/ngày" },
  firing: { dailyCapacity: 200, unit: "cái/mẻ lò" },
  qc_packaging: { dailyCapacity: 200, unit: "cái/ngày" },
};

export const STAGE_NAMES_VI: Record<Stage, string> = {
  forming: "Tạo hình mộc",
  drying_trimming: "Phơi sấy & Sửa mộc",
  decorating: "Vẽ họa tiết",
  glazing: "Tráng men",
  firing: "Nung lò",
  qc_packaging: "QC & Đóng gói",
};

export interface FeasibilityResult {
  status: FeasibilityStatus;
  totalDaysRequired: number;
  bottleneckStage: {
    stage: Stage;
    label: string;
    days: number;
  };
  stageBreakdown: Record<string, { daysRequired: number; committedQuantity: number; capacityPerDay: number }>;
  note: string;
}

/**
 * Seed initial CapacityConfig in DB if not present
 */
export async function ensureCapacityConfigSeeded(): Promise<void> {
  const count = await prisma.capacityConfig.count();
  if (count === 0) {
    const stages: Stage[] = [
      "forming",
      "drying_trimming",
      "decorating",
      "glazing",
      "firing",
      "qc_packaging",
    ];

    for (const stage of stages) {
      await prisma.capacityConfig.upsert({
        where: { stepType: stage },
        update: {},
        create: {
          stepType: stage,
          dailyCapacity: WORKSHOP_CAPACITY[stage].dailyCapacity,
          batchCapacity: stage === "firing" ? 200 : null,
          active: true,
        },
      });
    }
  }
}

/**
 * Get current committed quantities per stage from active in-production batches
 */
export async function getCommittedCapacity(): Promise<Record<Stage, number>> {
  const result: Record<Stage, number> = {
    forming: 0,
    drying_trimming: 0,
    decorating: 0,
    glazing: 0,
    firing: 0,
    qc_packaging: 0,
  };

  const activeOrders = await prisma.order.findMany({
    where: {
      deletedAt: null,
      status: {
        in: ["in_production", "approved", "active"],
      },
    },
    select: {
      currentStage: true,
      quantity: true,
    },
  });

  for (const o of activeOrders) {
    if (result[o.currentStage] !== undefined) {
      result[o.currentStage] += o.quantity;
    }
  }

  return result;
}

/**
 * Tính toán khả năng đáp ứng & tiến độ sản xuất thực tế tại xưởng Gốm Thủ Đức
 */
export function calculateFeasibility(
  quantity: number,
  deadlineDays: number | null,
  committed: Partial<Record<Stage, number>> = {}
): FeasibilityResult {
  if (quantity <= 0) {
    return {
      status: "feasible",
      totalDaysRequired: 1,
      bottleneckStage: { stage: "forming", label: "Tạo hình mộc", days: 0 },
      stageBreakdown: {},
      note: "Số lượng chưa xác định.",
    };
  }

  // 1. Tính thời gian cần cho từng công đoạn (cộng thêm tải của các mẻ đang chiếm dụng)
  const formingCap = WORKSHOP_CAPACITY.forming.dailyCapacity;
  const formingDays = (quantity + (committed.forming || 0) * 0.3) / formingCap;

  const dryingCap = WORKSHOP_CAPACITY.drying_trimming.dailyCapacity;
  const dryingDays = Math.max(1, (quantity + (committed.drying_trimming || 0) * 0.2) / dryingCap);

  const decoratingCap = WORKSHOP_CAPACITY.decorating.dailyCapacity;
  const decoratingDays = (quantity + (committed.decorating || 0) * 0.3) / decoratingCap;

  const glazingCap = WORKSHOP_CAPACITY.glazing.dailyCapacity;
  const glazingDays = (quantity + (committed.glazing || 0) * 0.3) / glazingCap;

  const firingCap = WORKSHOP_CAPACITY.firing.dailyCapacity;
  const firingDays = Math.max(1, Math.ceil((quantity + (committed.firing || 0) * 0.5) / firingCap));

  const qcCap = WORKSHOP_CAPACITY.qc_packaging.dailyCapacity;
  const qcDays = (quantity + (committed.qc_packaging || 0) * 0.2) / qcCap;

  const stageBreakdown: Record<string, { daysRequired: number; committedQuantity: number; capacityPerDay: number }> = {
    forming: {
      daysRequired: Number(formingDays.toFixed(1)),
      committedQuantity: committed.forming || 0,
      capacityPerDay: formingCap,
    },
    drying_trimming: {
      daysRequired: Number(dryingDays.toFixed(1)),
      committedQuantity: committed.drying_trimming || 0,
      capacityPerDay: dryingCap,
    },
    decorating: {
      daysRequired: Number(decoratingDays.toFixed(1)),
      committedQuantity: committed.decorating || 0,
      capacityPerDay: decoratingCap,
    },
    glazing: {
      daysRequired: Number(glazingDays.toFixed(1)),
      committedQuantity: committed.glazing || 0,
      capacityPerDay: glazingCap,
    },
    firing: {
      daysRequired: Number(firingDays.toFixed(1)),
      committedQuantity: committed.firing || 0,
      capacityPerDay: firingCap,
    },
    qc_packaging: {
      daysRequired: Number(qcDays.toFixed(1)),
      committedQuantity: committed.qc_packaging || 0,
      capacityPerDay: qcCap,
    },
  };

  // 2. Tìm điểm nghẽn lớn nhất
  let maxStage: Stage = "forming";
  let maxDays = formingDays;

  const entries: [Stage, number][] = [
    ["forming", formingDays],
    ["drying_trimming", dryingDays],
    ["decorating", decoratingDays],
    ["glazing", glazingDays],
    ["firing", firingDays],
    ["qc_packaging", qcDays],
  ];

  for (const [stg, days] of entries) {
    if (days > maxDays) {
      maxDays = days;
      maxStage = stg;
    }
  }

  // 3. Tính lead time thực tế liên hoàn
  const estimatedLeadTimeDays = Math.max(
    3,
    Math.ceil(formingDays * 0.7 + dryingDays + decoratingDays * 0.7 + glazingDays * 0.7 + firingDays + qcDays * 0.5)
  );

  // 4. So sánh với hạn yêu cầu (deadlineDays)
  if (deadlineDays === null || deadlineDays === undefined) {
    return {
      status: "feasible",
      totalDaysRequired: estimatedLeadTimeDays,
      bottleneckStage: {
        stage: maxStage,
        label: STAGE_NAMES_VI[maxStage] || maxStage,
        days: Number(maxDays.toFixed(1)),
      },
      stageBreakdown,
      note: `Không có hạn giao gấp. Dự kiến sản xuất hoàn thành trong ~${estimatedLeadTimeDays} ngày. Điểm nghẽn: ${STAGE_NAMES_VI[maxStage]} (~${maxDays.toFixed(1)} ngày).`,
    };
  }

  if (estimatedLeadTimeDays <= deadlineDays * 0.7) {
    return {
      status: "feasible",
      totalDaysRequired: estimatedLeadTimeDays,
      bottleneckStage: {
        stage: maxStage,
        label: STAGE_NAMES_VI[maxStage] || maxStage,
        days: Number(maxDays.toFixed(1)),
      },
      stageBreakdown,
      note: `Khả thi cao: Cần ~${estimatedLeadTimeDays} ngày (Hạn giao: ${deadlineDays} ngày, có đệm thời gian an toàn ${deadlineDays - estimatedLeadTimeDays} ngày).`,
    };
  }

  if (estimatedLeadTimeDays <= deadlineDays) {
    return {
      status: "at_risk",
      totalDaysRequired: estimatedLeadTimeDays,
      bottleneckStage: {
        stage: maxStage,
        label: STAGE_NAMES_VI[maxStage] || maxStage,
        days: Number(maxDays.toFixed(1)),
      },
      stageBreakdown,
      note: `Rủi ro tiến độ: Cần tối thiểu ${estimatedLeadTimeDays} ngày / Hạn giao ${deadlineDays} ngày (Tiến độ rất sát, điểm nghẽn tại ${STAGE_NAMES_VI[maxStage]}).`,
    };
  }

  return {
    status: "not_feasible",
    totalDaysRequired: estimatedLeadTimeDays,
    bottleneckStage: {
      stage: maxStage,
      label: STAGE_NAMES_VI[maxStage] || maxStage,
      days: Number(maxDays.toFixed(1)),
    },
    stageBreakdown,
    note: `Vượt quá công suất xưởng: Cần tối thiểu ${estimatedLeadTimeDays} ngày để hoàn thành ${quantity} sản phẩm nhưng khách yêu cầu ${deadlineDays} ngày. Cần Quản lý xưởng xem xét và phê duyệt vượt hạn mức.`,
  };
}

/**
 * Detailed Feasibility Analysis for a specific Order ID
 */
export async function getOrderFeasibilityAnalysis(orderId: string): Promise<FeasibilityResult & { orderId: string; orderCode: string }> {
  const order = await prisma.order.findUnique({
    where: { id: orderId, deletedAt: null },
  });

  if (!order) {
    throw new Error("Không tìm thấy đơn hàng");
  }

  const committed = await getCommittedCapacity();
  const result = calculateFeasibility(order.quantity, order.deadlineDays, committed);

  return {
    orderId: order.id,
    orderCode: `GOM-${order.orderSeq}`,
    ...result,
  };
}

export interface CapacityConfigItem {
  id: string;
  stepType: Stage;
  label: string;
  dailyCapacity: number;
  batchCapacity: number | null;
  committedQuantity: number;
  utilizationPercent: number;
  active: boolean;
  updatedAt: Date;
}

/**
 * Get all capacity configs with current factory load
 */
export async function getWorkshopCapacityStatus(): Promise<CapacityConfigItem[]> {
  await ensureCapacityConfigSeeded();
  const configs = await prisma.capacityConfig.findMany({
    orderBy: { stepType: "asc" },
  });
  const committed = await getCommittedCapacity();

  const stageOrder: Stage[] = [
    "forming",
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
    "qc_packaging",
  ];

  // Map to structured output
  return stageOrder.map((stg) => {
    const cfg = configs.find((c) => c.stepType === stg) || {
      id: stg,
      stepType: stg,
      dailyCapacity: WORKSHOP_CAPACITY[stg].dailyCapacity,
      batchCapacity: stg === "firing" ? 200 : null,
      active: true,
      updatedAt: new Date(),
    };

    const commQty = committed[stg] || 0;
    const util = cfg.dailyCapacity > 0 ? Math.min(100, Math.round((commQty / (cfg.dailyCapacity * 3)) * 100)) : 0;

    return {
      id: cfg.id,
      stepType: stg,
      label: STAGE_NAMES_VI[stg] || stg,
      dailyCapacity: cfg.dailyCapacity,
      batchCapacity: cfg.batchCapacity,
      committedQuantity: commQty,
      utilizationPercent: util,
      active: cfg.active,
      updatedAt: cfg.updatedAt,
    };
  });
}

/**
 * Update capacity configuration for a stage
 */
export async function updateCapacityConfig(
  stepType: Stage,
  dailyCapacity: number,
  batchCapacity?: number | null
): Promise<void> {
  await prisma.capacityConfig.upsert({
    where: { stepType },
    update: {
      dailyCapacity,
      batchCapacity: batchCapacity !== undefined ? batchCapacity : null,
      active: true,
    },
    create: {
      stepType,
      dailyCapacity,
      batchCapacity: batchCapacity !== undefined ? batchCapacity : null,
      active: true,
    },
  });

  // Also update in-memory fallback
  if (WORKSHOP_CAPACITY[stepType]) {
    WORKSHOP_CAPACITY[stepType].dailyCapacity = dailyCapacity;
  }
}
