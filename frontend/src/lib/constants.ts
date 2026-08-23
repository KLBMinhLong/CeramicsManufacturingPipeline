import type { FeasibilityStatus, OrderStatus, StageCode } from "./api";

export const PRODUCT_TYPES_VI: Record<string, string> = {
  vase: "Bình gốm",
  bowl: "Chén / Bát",
  jar: "Lọ / Hũ",
  figurine: "Tượng gốm",
  other: "Sản phẩm khác",
};

export function getProductTypeVi(type: string): string {
  if (!type) return "Chưa xác định";
  return PRODUCT_TYPES_VI[type.toLowerCase()] || type;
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
