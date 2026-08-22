import { useCallback, useEffect, useState } from "react";
import { STAGES, api, type Order, type StageCode } from "../lib/api";

const POLL_MS = 8000;

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
}

export default function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      await api.advanceStage(order.id, next);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, currentStage: next } : o))
      );
    } catch {
      await fetchOrders();
    }
  }

  const byStage = STAGES.map((stage) => ({
    ...stage,
    orders: orders.filter((o) => o.currentStage === stage.code),
  }));

  if (loading) {
    return <p className="text-sm text-clay-500">Đang tải bảng Kanban…</p>;
  }

  return (
    <div>
      {error && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {byStage.map((col) => (
          <div
            key={col.code}
            className="min-w-[240px] flex-shrink-0 rounded-lg bg-clay-100 p-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-clay-700">{col.label}</h3>
              <span className="rounded-full bg-clay-200 px-2 py-0.5 text-xs text-clay-600">
                {col.orders.length}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {col.orders.length === 0 && (
                <p className="py-4 text-center text-xs text-clay-400">Chưa có mẻ</p>
              )}
              {col.orders.map((order) => (
                <article
                  key={order.id}
                  className={`rounded-lg border bg-white p-3 shadow-sm transition duration-150 hover:-translate-y-px hover:shadow-md ${
                    order.status === "needs_review"
                      ? "border-amber-300 bg-amber-50/50"
                      : "border-clay-200"
                  } ${order.priority === "urgent" ? "ring-1 ring-terracotta-500/40" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={`/orders/${order.id}`}
                      className="font-semibold text-clay-700 hover:text-terracotta-600"
                    >
                      {order.orderCode}
                    </a>
                    {order.priority === "urgent" && (
                      <span className="rounded bg-terracotta-500 px-1.5 py-0.5 text-xs font-medium text-white">
                        Gấp
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm capitalize text-clay-600">{order.productType}</p>
                  <p className="text-sm text-clay-500">{order.quantity} sp</p>
                  {order.status === "needs_review" && (
                    <p className="mt-1 text-xs text-amber-700">⚠ Cần kiểm tra AI</p>
                  )}
                  {getNextStage(order.currentStage) && order.status === "active" && (
                    <button
                      type="button"
                      onClick={() => handleAdvance(order)}
                      className="mt-2 w-full rounded-md border border-clay-200 bg-clay-50 py-1.5 text-xs font-medium text-clay-700 hover:bg-clay-100"
                    >
                      Chuyển tiếp →
                    </button>
                  )}
                </article>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
