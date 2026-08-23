import type { ActionType, FeasibilityStatus, OrderStatus, StageCode } from "./api";

export const PRODUCT_TYPES_VI: Record<string, string> = {
  vase: "Bình gốm",
  bowl: "Chén / Bát",
  jar: "Lọ / Hũ",
  figurine: "Tượng gốm",
  other: "Sản phẩm khác",
};

export const MISSING_FIELD_LABELS_VI: Record<string, string> = {
  quantity: "Số lượng sản phẩm",
  product_type: "Loại sản phẩm",
  glaze_type: "Dòng men gốm",
  deadline_days: "Hạn giao hàng (ngày)",
  firing_temp_celsius: "Nhiệt độ nung (°C)",
  height_cm: "Chiều cao (cm)",
};

export function getProductTypeVi(type: string): string {
  if (!type) return "Chưa xác định";
  return PRODUCT_TYPES_VI[type.toLowerCase()] || type;
}

export function getGlazeTypeVi(glaze?: string | null): string {
  if (!glaze) return "Chưa xác định";
  const lower = glaze.trim().toLowerCase();
  if (
    lower === "unspecified" ||
    lower === "unknown" ||
    lower === "none" ||
    lower === "không rõ" ||
    lower === "tùy ý" ||
    lower === "chưa rõ" ||
    lower === "men gì cũng được"
  ) {
    return "Chưa xác định";
  }
  return glaze;
}

export const ORDER_STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  needs_input: {
    label: "Cần bổ sung thông số",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-300",
  },
  ready_for_review: {
    label: "Chờ Quản lý duyệt",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-300",
  },
  approved: {
    label: "Đã phê duyệt",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
  },
  rejected: {
    label: "Đã từ chối",
    bg: "bg-red-50",
    text: "text-red-800",
    border: "border-red-300",
  },
  in_production: {
    label: "Đang sản xuất",
    bg: "bg-terracotta-50",
    text: "text-terracotta-700",
    border: "border-terracotta-300",
  },
  completed: {
    label: "Đã hoàn thành",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
  },
  cancelled: {
    label: "Đã hủy",
    bg: "bg-gray-50",
    text: "text-gray-700",
    border: "border-gray-300",
  },
  active: {
    label: "Đang sản xuất",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
  },
  needs_review: {
    label: "Cần kiểm tra lại",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-300",
  },
};

export const FEASIBILITY_CONFIG: Record<
  FeasibilityStatus,
  { label: string; bg: string; text: string; border: string; desc: string }
> = {
  feasible: {
    label: "Khả thi cao",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-300",
    desc: "Đảm bảo tiến độ & công suất xưởng",
  },
  at_risk: {
    label: "Rủi ro tiến độ",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-300",
    desc: "Tiến độ gấp, cần theo dõi sát",
  },
  not_feasible: {
    label: "Vượt công suất",
    bg: "bg-red-50",
    text: "text-red-800",
    border: "border-red-300",
    desc: "Cần quản lý duyệt vượt hạn mức",
  },
  overridden: {
    label: "Đã duyệt vượt hạn mức",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-300",
    desc: "Quản lý đã xác nhận ngoại lệ",
  },
};

export const STAGE_NAMES_VI: Record<StageCode, string> = {
  forming: "Tạo hình mộc",
  drying_trimming: "Phơi sấy & Sửa mộc",
  decorating: "Vẽ họa tiết",
  glazing: "Tráng men",
  firing: "Nung lò",
  qc_packaging: "QC & Đóng gói",
};

export const ACTION_TYPE_CONFIG: Record<
  ActionType,
  { label: string; bg: string; text: string; border: string; category: "creation" | "review" | "stage" | "qc" | "rework" }
> = {
  ORDER_CREATED_READY_FOR_REVIEW: {
    label: "Tạo đơn & Chờ duyệt",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-200",
    category: "creation",
  },
  ORDER_CREATED_NEEDS_INPUT: {
    label: "Tạo đơn (Thiếu thông số)",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    category: "creation",
  },
  ORDER_EDITED: {
    label: "Chỉnh sửa thông số",
    bg: "bg-indigo-50",
    text: "text-indigo-800",
    border: "border-indigo-200",
    category: "review",
  },
  MANAGER_APPROVED: {
    label: "Quản lý phê duyệt",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    category: "review",
  },
  MANAGER_REJECTED: {
    label: "Quản lý từ chối",
    bg: "bg-red-50",
    text: "text-red-800",
    border: "border-red-200",
    category: "review",
  },
  FEASIBILITY_OVERRIDDEN: {
    label: "Duyệt vượt hạn mức",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-200",
    category: "review",
  },
  STAGE_TRANSITION: {
    label: "Chuyển công đoạn",
    bg: "bg-terracotta-50",
    text: "text-terracotta-800",
    border: "border-terracotta-200",
    category: "stage",
  },
  QC_PASSED: {
    label: "QC Đạt chuẩn",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    category: "qc",
  },
  QC_FAILED_CRITICAL: {
    label: "QC Cảnh báo lỗi (>10%)",
    bg: "bg-red-50",
    text: "text-red-800",
    border: "border-red-200",
    category: "qc",
  },
  REWORK_INITIATED: {
    label: "Điều phối làm lại",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    category: "rework",
  },
  SCRAP_RECORDED: {
    label: "Ghi nhận hủy phế phẩm",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
    category: "rework",
  },
  ORDER_DELETED: {
    label: "Xóa đơn hàng",
    bg: "bg-gray-50",
    text: "text-gray-800",
    border: "border-gray-200",
    category: "review",
  },
};
