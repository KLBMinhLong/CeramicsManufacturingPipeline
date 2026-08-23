import type { FeasibilityStatus } from "@prisma/client";

export interface StageCapacity {
  dailyCapacity: number; // số lượng sản phẩm tối đa / ngày
  unit: string;
}

export const WORKSHOP_CAPACITY: Record<string, StageCapacity> = {
  forming: { dailyCapacity: 100, unit: "cái/ngày" },
  drying_trimming: { dailyCapacity: 150, unit: "cái/ngày" },
  decorating: { dailyCapacity: 120, unit: "cái/ngày" },
  glazing: { dailyCapacity: 150, unit: "cái/ngày" },
  firing: { dailyCapacity: 200, unit: "cái/mẻ lò" },
  qc_packaging: { dailyCapacity: 200, unit: "cái/ngày" },
};

export interface FeasibilityResult {
  status: FeasibilityStatus;
  totalDaysRequired: number;
  bottleneckStage: {
    stage: string;
    label: string;
    days: number;
  };
  stageBreakdown: Record<string, number>;
  note: string;
}

const STAGE_NAMES_VI: Record<string, string> = {
  forming: "Tạo hình mộc",
  drying_trimming: "Phơi sấy & Sửa mộc",
  decorating: "Vẽ họa tiết",
  glazing: "Tráng men",
  firing: "Nung lò",
  qc_packaging: "QC & Đóng gói",
};

/**
 * Tính toán khả năng đáp ứng & tiến độ sản xuất thực tế tại xưởng Gốm Thủ Đức
 */
export function calculateFeasibility(quantity: number, deadlineDays: number | null): FeasibilityResult {
  if (quantity <= 0) {
    return {
      status: "feasible",
      totalDaysRequired: 1,
      bottleneckStage: { stage: "forming", label: "Tạo hình mộc", days: 0 },
      stageBreakdown: {},
      note: "Số lượng chưa xác định.",
    };
  }

  // 1. Tính thời gian cần cho từng công đoạn
  const formingDays = quantity / WORKSHOP_CAPACITY.forming.dailyCapacity;
  const dryingDays = Math.max(1, quantity / WORKSHOP_CAPACITY.drying_trimming.dailyCapacity); // Sấy tối thiểu 1 ngày
  const decoratingDays = quantity / WORKSHOP_CAPACITY.decorating.dailyCapacity;
  const glazingDays = quantity / WORKSHOP_CAPACITY.glazing.dailyCapacity;
  const firingDays = Math.max(1, Math.ceil(quantity / WORKSHOP_CAPACITY.firing.dailyCapacity)); // Nung lò ít nhất 1 chu kỳ lò
  const qcDays = quantity / WORKSHOP_CAPACITY.qc_packaging.dailyCapacity;

  const stageBreakdown: Record<string, number> = {
    forming: Number(formingDays.toFixed(1)),
    drying_trimming: Number(dryingDays.toFixed(1)),
    decorating: Number(decoratingDays.toFixed(1)),
    glazing: Number(glazingDays.toFixed(1)),
    firing: Number(firingDays.toFixed(1)),
    qc_packaging: Number(qcDays.toFixed(1)),
  };

  // 2. Tìm điểm nghẽn lớn nhất
  let maxStage = "forming";
  let maxDays = formingDays;
  for (const [stg, days] of Object.entries(stageBreakdown)) {
    if (days > maxDays) {
      maxDays = days;
      maxStage = stg;
    }
  }

  // 3. Tổng thời gian sản xuất liên hoàn (sequential pipeline)
  // Trong thực tế, các công đoạn nối tiếp nhau và có độ gối đầu 30-50% giữa các mẻ
  const totalSequentialDays = formingDays + dryingDays + decoratingDays + glazingDays + firingDays + qcDays;
  // Tính độ gối đầu thực tế (lead time)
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
