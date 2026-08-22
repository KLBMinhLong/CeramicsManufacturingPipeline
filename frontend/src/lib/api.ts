export const STAGES = [
  { code: "forming", label: "Tạo hình mộc" },
  { code: "drying_trimming", label: "Phơi sấy & Sửa mộc" },
  { code: "decorating", label: "Vẽ họa tiết" },
  { code: "glazing", label: "Tráng men" },
  { code: "firing", label: "Nung lò" },
  { code: "qc_packaging", label: "QC & Đóng gói" },
] as const;

export type StageCode = (typeof STAGES)[number]["code"];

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

export interface Order {
  id: string;
  orderCode: string;
  orderSeq: number;
  rawDescription: string;
  aiRawResponse: unknown;
  productType: string;
  quantity: number;
  pattern: string | null;
  glazeType: string;
  heightCm: number | null;
  firingTempCelsius: number;
  clayEstimateKg: number;
  deadlineDays: number | null;
  priority: "normal" | "urgent";
  currentStage: StageCode;
  status: "active" | "needs_review" | "completed";
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetail extends Order {
  stageLogs: StageLog[];
  alerts: AlertItem[];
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
  listOrders: () => request<Order[]>("/api/orders"),
  getOrder: (id: string) => request<OrderDetail>(`/api/orders/${id}`),
  createOrder: (rawDescription: string) =>
    request<Order>("/api/orders", {
      method: "POST",
      body: JSON.stringify({ rawDescription }),
    }),
  advanceStage: (id: string, toStage: StageCode, note?: string) =>
    request<Order>(`/api/orders/${id}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ toStage, note }),
    }),
  submitQc: (id: string, defectCount: number) =>
    request<AlertItem | null>(`/api/orders/${id}/qc-result`, {
      method: "POST",
      body: JSON.stringify({ defectCount }),
    }),
  deleteOrder: (id: string) =>
    request<void>(`/api/orders/${id}`, {
      method: "DELETE",
    }),
  listAlerts: () => request<AlertItem[]>("/api/alerts"),
};
