import type { Stage } from "@prisma/client";

export const STAGE_ORDER: Stage[] = [
  "forming",
  "drying_trimming",
  "decorating",
  "glazing",
  "firing",
  "qc_packaging",
];

export const STAGE_LABELS: Record<Stage, string> = {
  forming: "hoàn thành tạo hình mộc",
  drying_trimming: "hoàn thành phơi sấy & sửa mộc",
  decorating: "hoàn thành vẽ họa tiết",
  glazing: "hoàn thành tráng men",
  firing: "vào lò nung",
  qc_packaging: "hoàn thành QC & đóng gói",
};

export const STAGE_LABELS_VI: Record<Stage, string> = {
  forming: "Tạo hình mộc",
  drying_trimming: "Phơi sấy & Sửa mộc",
  decorating: "Vẽ họa tiết",
  glazing: "Tráng men",
  firing: "Nung lò",
  qc_packaging: "QC & Đóng gói",
};

export function canTransition(current: Stage, target: Stage): boolean {
  const currentIdx = STAGE_ORDER.indexOf(current);
  const targetIdx = STAGE_ORDER.indexOf(target);
  return targetIdx === currentIdx + 1;
}

export function getNextStage(current: Stage): Stage | null {
  const idx = STAGE_ORDER.indexOf(current);
  if (idx === -1 || idx >= STAGE_ORDER.length - 1) return null;
  return STAGE_ORDER[idx + 1]!;
}

export function formatOrderCode(orderSeq: number): string {
  return `GOM-${orderSeq}`;
}

/** QC defect rate above this triggers a critical alert (business-spec.md §5). */
export const QC_CRITICAL_DEFECT_RATE = 0.1;
