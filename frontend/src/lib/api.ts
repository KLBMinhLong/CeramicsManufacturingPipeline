export const STAGES = [
  { code: "forming", label: "Tạo hình mộc" },
  { code: "drying_trimming", label: "Phơi sấy & Sửa mộc" },
  { code: "decorating", label: "Vẽ họa tiết" },
  { code: "glazing", label: "Tráng men" },
  { code: "firing", label: "Nung lò" },
  { code: "qc_packaging", label: "QC & Đóng gói" },
] as const;

export type StageCode = (typeof STAGES)[number]["code"];

export type OrderStatus =
  | "needs_input"
  | "ready_for_review"
  | "approved"
  | "rejected"
  | "in_production"
  | "completed"
  | "cancelled"
  | "active"
  | "needs_review";

export type FeasibilityStatus = "feasible" | "at_risk" | "not_feasible" | "overridden";

export interface StageLog {
  id: string;
  orderId: string;
  fromStage: StageCode | null;
  toStage: StageCode;
  note: string | null;
  createdAt: string;
}

export interface AlertItem {
  id: string;
  orderId: string;
  severity: "info" | "critical";
  message: string;
  defectCount: number | null;
  defectRate: number | null;
  resolved: boolean;
  createdAt: string;
}

export interface ReworkItem {
  id: string;
  orderId: string;
  quantity: number;
  targetStage: StageCode;
  reason: string;
  createdBy: string;
  status: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export type ActionType =
  | "ORDER_CREATED_READY_FOR_REVIEW"
  | "ORDER_CREATED_NEEDS_INPUT"
  | "ORDER_EDITED"
  | "MANAGER_APPROVED"
  | "MANAGER_REJECTED"
  | "FEASIBILITY_OVERRIDDEN"
  | "STAGE_TRANSITION"
  | "QC_PASSED"
  | "QC_FAILED_CRITICAL"
  | "REWORK_INITIATED"
  | "SCRAP_RECORDED"
  | "ORDER_DELETED";

export type ActorType = "USER" | "SYSTEM";

export interface ProductionLogItem {
  id: string;
  orderId: string;
  actor: string;
  actorType?: ActorType;
  action: ActionType | string;
  note: string | null;
  createdAt: string;
}

export interface FeasibilityAnalysis {
  orderId: string;
  orderCode: string;
  status: FeasibilityStatus;
  totalDaysRequired: number;
  bottleneckStage: {
    stage: StageCode;
    label: string;
    days: number;
  };
  stageBreakdown: Record<string, { daysRequired: number; committedQuantity: number; capacityPerDay: number }>;
  note: string;
}

export interface CapacityConfigItem {
  id: string;
  stepType: StageCode;
  label: string;
  dailyCapacity: number;
  batchCapacity: number | null;
  committedQuantity: number;
  utilizationPercent: number;
  active: boolean;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderCode: string;
  orderSeq: number;
  rawDescription: string;
  aiRawResponse: unknown;
  productType: string;
  productTypeLabelVi?: string;
  quantity: number;
  pattern: string | null;
  glazeType: string;
  heightCm: number | null;
  firingTempCelsius: number;
  clayEstimateKg: number;
  deadlineDays: number | null;
  priority: "normal" | "urgent";
  currentStage: StageCode;
  status: OrderStatus;
  missingFields?: string[] | null;
  warnings?: string[] | null;
  feasibilityStatus?: FeasibilityStatus | null;
  feasibilityNote?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  overriddenBy?: string | null;
  overrideReason?: string | null;
  scrapQuantity?: number;
  passedQuantity?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetail extends Order {
  stageLogs: StageLog[];
  alerts: AlertItem[];
  reworks: ReworkItem[];
  productionLogs: ProductionLogItem[];
}

const baseUrl = import.meta.env.PUBLIC_API_BASE_URL ?? "http://localhost:4000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  listOrders: (params?: { stage?: string; status?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.stage) query.set("stage", params.stage);
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return request<Order[]>(`/api/orders${qs ? `?${qs}` : ""}`);
  },
  getOrder: (id: string) => request<OrderDetail>(`/api/orders/${id}`),
  getFeasibility: (id: string) => request<FeasibilityAnalysis>(`/api/orders/${id}/feasibility`),
  getCapacityStatus: () => request<CapacityConfigItem[]>("/api/capacity"),
  updateCapacityConfig: (stepType: StageCode, dailyCapacity: number, batchCapacity?: number | null) =>
    request<CapacityConfigItem[]>("/api/capacity", {
      method: "PATCH",
      body: JSON.stringify({ stepType, dailyCapacity, batchCapacity }),
    }),
  createOrder: (rawDescription: string) =>
    request<Order>("/api/orders", {
      method: "POST",
      body: JSON.stringify({ rawDescription }),
    }),
  approveOrder: (id: string, note?: string, approvedBy?: string) =>
    request<Order>(`/api/orders/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ note, approvedBy }),
    }),
  rejectOrder: (id: string, reason: string, rejectedBy?: string) =>
    request<Order>(`/api/orders/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason, rejectedBy }),
    }),
  editOrder: (id: string, data: Partial<Order> & { note?: string }) =>
    request<Order>(`/api/orders/${id}/edit`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  updateOrder: (id: string, data: Partial<Order> & { note?: string }) =>
    request<Order>(`/api/orders/${id}/edit`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  fillMissing: (id: string, data: Partial<Order> & { note?: string }) =>
    request<Order>(`/api/orders/${id}/fill-missing`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  overrideFeasibility: (id: string, reason: string, overriddenBy?: string) =>
    request<Order>(`/api/orders/${id}/override-feasibility`, {
      method: "POST",
      body: JSON.stringify({ reason, overriddenBy }),
    }),
  advanceStage: (id: string, toStage: StageCode, note?: string, actor?: string) =>
    request<Order>(`/api/orders/${id}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ toStage, note, actor }),
    }),
  submitQc: (id: string, defectCount: number) =>
    request<AlertItem | null>(`/api/orders/${id}/qc-result`, {
      method: "POST",
      body: JSON.stringify({ defectCount }),
    }),
  recordQcResult: (id: string, defectCount: number) =>
    request<AlertItem | null>(`/api/orders/${id}/qc-result`, {
      method: "POST",
      body: JSON.stringify({ defectCount }),
    }),
  reworkOrder: (
    id: string,
    paramsOrQuantity: number | { quantity: number; targetStage: StageCode; reason: string },
    targetStage?: StageCode,
    reason?: string
  ) => {
    let q: number;
    let t: StageCode;
    let r: string;
    if (typeof paramsOrQuantity === "object") {
      q = paramsOrQuantity.quantity;
      t = paramsOrQuantity.targetStage;
      r = paramsOrQuantity.reason;
    } else {
      q = paramsOrQuantity;
      t = targetStage!;
      r = reason!;
    }
    return request<Order>(`/api/orders/${id}/rework`, {
      method: "POST",
      body: JSON.stringify({ quantity: q, targetStage: t, reason: r }),
    });
  },
  scrapOrder: (
    id: string,
    paramsOrScrapQuantity: number | { scrapQuantity: number; reason: string },
    reason?: string
  ) => {
    let sq: number;
    let r: string;
    if (typeof paramsOrScrapQuantity === "object") {
      sq = paramsOrScrapQuantity.scrapQuantity;
      r = paramsOrScrapQuantity.reason;
    } else {
      sq = paramsOrScrapQuantity;
      r = reason!;
    }
    return request<Order>(`/api/orders/${id}/scrap`, {
      method: "POST",
      body: JSON.stringify({ scrapQuantity: sq, reason: r }),
    });
  },
  deleteOrder: (id: string) =>
    request<void>(`/api/orders/${id}`, {
      method: "DELETE",
    }),
  listAlerts: () => request<AlertItem[]>("/api/alerts"),
};
