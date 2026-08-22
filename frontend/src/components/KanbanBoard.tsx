import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ClipboardCheck,
  Flame,
  Clock,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  X,
  Layers,
  Palette,
} from "lucide-react";
import { STAGES, api, type Order, type StageCode } from "../lib/api";

const POLL_MS = 6000;

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
}

export default function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qcModalOrder, setQcModalOrder] = useState<Order | null>(null);
  const [qcDefectCount, setQcDefectCount] = useState<number>(0);
  const [qcSubmitting, setQcSubmitting] = useState(false);
  const [qcFeedback, setQcFeedback] = useState<{ message: string; critical: boolean } | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const data = await api.listOrders();
      setOrders(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách đơn");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    const id = setInterval(fetchOrders, POLL_MS);
    return () => clearInterval(id);
  }, [fetchOrders]);

  async function handleAdvance(order: Order) {
    const next = getNextStage(order.currentStage);
    if (!next) return;
    try {
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, currentStage: next } : o))
      );
      await api.advanceStage(order.id, next);
    } catch {
      await fetchOrders();
    }
  }

  async function handleQcSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!qcModalOrder) return;
    try {
      setQcSubmitting(true);
      const res = await api.submitQc(qcModalOrder.id, qcDefectCount);
      const isCritical = res?.severity === "critical";
      setQcFeedback({
        message: isCritical
          ? `CẢNH BÁO KHẨN CẤP: Phát hiện ${qcDefectCount}/${qcModalOrder.quantity} sản phẩm lỗi (>${(0.1 * 100).toFixed(0)}%) — Đã gửi thông báo đến Telegram quản lý.`
          : `Đã ghi nhận ${qcDefectCount}/${qcModalOrder.quantity} sản phẩm lỗi đạt tiêu chuẩn. Đã gửi thông báo đến Telegram.`,
        critical: isCritical,
      });
      setQcModalOrder(null);
      setQcDefectCount(0);
      await fetchOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi khi ghi nhận QC");
    } finally {
      setQcSubmitting(false);
    }
  }

  const byStage = STAGES.map((stage) => ({
    ...stage,
    orders: orders.filter((o) => o.currentStage === stage.code),
  }));

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl bg-white p-8 text-clay-500 shadow-sm border border-clay-200">
        <p className="animate-pulse text-sm">Đang tải bảng điều phối Kanban…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {qcFeedback && (
        <div
          className={`flex items-center justify-between rounded-lg p-3.5 text-sm ${
            qcFeedback.critical
              ? "border border-red-300 bg-red-50 text-red-900"
              : "border border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {qcFeedback.critical ? (
              <AlertOctagon className="h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span className="font-medium">{qcFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setQcFeedback(null)}
            className="p-1 text-clay-500 hover:text-clay-700"
            title="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Kanban Columns */}
      <div className="flex gap-4 overflow-x-auto pb-4 pt-1">
        {byStage.map((col) => (
          <div
            key={col.code}
            className="flex w-[260px] min-w-[260px] flex-col rounded-xl bg-clay-100/90 p-3 shadow-inner"
          >
            {/* Column Header */}
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-clay-500" />
                <h3 className="text-sm font-bold text-clay-700">{col.label}</h3>
              </div>
              <span className="rounded-full bg-clay-200 px-2 py-0.5 text-xs font-medium text-clay-700">
                {col.orders.length}
              </span>
            </div>

            {/* Column Cards */}
            <div className="flex flex-1 flex-col gap-2.5">
              {col.orders.length === 0 && (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-clay-300 py-8 text-xs text-clay-400">
                  Chưa có mẻ gốm
                </div>
              )}
              {col.orders.map((order) => (
                <article
                  key={order.id}
                  className={`group relative rounded-xl border bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    order.status === "needs_review"
                      ? "border-amber-300 bg-amber-50/40 ring-1 ring-amber-300/60"
                      : "border-clay-200"
                  } ${order.priority === "urgent" ? "ring-2 ring-terracotta-500" : ""}`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-1.5">
                    <a
                      href={`/orders/${order.id}`}
                      className="font-bold text-clay-800 hover:text-terracotta-600"
                    >
                      #{order.orderCode}
                    </a>
                    {order.priority === "urgent" && (
                      <span className="rounded bg-terracotta-500 px-1.5 py-0.5 text-[11px] font-bold uppercase text-white shadow-xs">
                        GẤP
                      </span>
                    )}
                  </div>

                  {/* Product & Quantity */}
                  <div className="mt-1 flex items-baseline justify-between text-sm">
                    <span className="font-medium capitalize text-clay-700">{order.productType}</span>
                    <span className="font-semibold text-clay-800">{order.quantity} cái</span>
                  </div>

                  {/* Extracted Details */}
                  <div className="mt-2 space-y-1 border-t border-clay-100 pt-2 text-[11px] text-clay-600">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-clay-400">
                        <Palette className="h-3 w-3" />
                        Men:
                      </span>
                      <span className="font-medium capitalize">{order.glazeType}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-clay-400">
                        <Flame className="h-3 w-3" />
                        Nung lò:
                      </span>
                      <span className="font-medium">{order.firingTempCelsius}°C</span>
                    </div>
                    {order.deadlineDays && (
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 text-clay-400">
                          <Clock className="h-3 w-3" />
                          Hạn:
                        </span>
                        <span className="font-medium">{order.deadlineDays} ngày</span>
                      </div>
                    )}
                  </div>

                  {/* Needs review warning */}
                  {order.status === "needs_review" && (
                    <div className="mt-2 flex items-center gap-1.5 rounded bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>Cần kiểm tra lại dữ liệu AI</span>
                    </div>
                  )}

                  {/* Card Actions */}
                  <div className="mt-3 flex gap-1.5">
                    {col.code === "qc_packaging" && (
                      <button
                        type="button"
                        onClick={() => {
                          setQcModalOrder(order);
                          setQcDefectCount(0);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>Ghi nhận QC</span>
                      </button>
                    )}

                    {getNextStage(order.currentStage) && order.status === "active" && (
                      <button
                        type="button"
                        onClick={() => handleAdvance(order)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-clay-200 bg-clay-50 py-1.5 text-xs font-semibold text-clay-700 transition hover:border-terracotta-500 hover:bg-terracotta-50 hover:text-terracotta-600"
                      >
                        <span>Chuyển tiếp</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* QC Modal */}
      {qcModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-clay-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-terracotta-500" />
                <h3 className="text-lg font-bold text-clay-800">
                  Kiểm tra QC mẻ #{qcModalOrder.orderCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQcModalOrder(null)}
                className="text-clay-400 hover:text-clay-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-xs text-clay-500">
              Tổng số lượng: <strong>{qcModalOrder.quantity}</strong> cái · Ngưỡng cảnh báo đỏ: &gt;10% ({Math.ceil(qcModalOrder.quantity * 0.1)} cái)
            </p>

            <form onSubmit={handleQcSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-clay-700">
                  Số lượng sản phẩm phát hiện lỗi (nứt men, biến dạng...):
                </label>
                <input
                  type="number"
                  min="0"
                  max={qcModalOrder.quantity}
                  value={qcDefectCount}
                  onChange={(e) => setQcDefectCount(Math.max(0, parseInt(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-sm focus:border-terracotta-500 focus:outline-none"
                  autoFocus
                  required
                />
                <span className="mt-1 block text-xs text-clay-500">
                  Tỷ lệ lỗi: {qcModalOrder.quantity > 0 ? ((qcDefectCount / qcModalOrder.quantity) * 100).toFixed(1) : 0}%
                  {qcDefectCount / qcModalOrder.quantity > 0.1 && (
                    <strong className="ml-1 text-red-600">(Vượt ngưỡng 10% — Kích hoạt Cảnh báo khẩn cấp Telegram)</strong>
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQcModalOrder(null)}
                  className="rounded-lg border border-clay-300 px-4 py-2 text-xs font-medium text-clay-700 hover:bg-clay-50"
                  disabled={qcSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={qcSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-terracotta-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-terracotta-600 disabled:opacity-50"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>{qcSubmitting ? "Đang lưu…" : "Xác nhận và gửi"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
