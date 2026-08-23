import { useCallback, useEffect, useMemo, useState } from "react";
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
  SunMedium,
  Droplets,
  PackageCheck,
  Scale,
  Sparkles,
  Search,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { STAGES, api, type Order, type StageCode } from "../lib/api";

const POLL_MS = 6000;

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
}

function getStageIndex(code: StageCode): number {
  return STAGES.findIndex((s) => s.code === code);
}

function getStageIcon(code: StageCode) {
  switch (code) {
    case "forming":
      return <Layers className="h-4 w-4 text-amber-700" />;
    case "drying_trimming":
      return <SunMedium className="h-4 w-4 text-orange-600" />;
    case "decorating":
      return <Palette className="h-4 w-4 text-blue-600" />;
    case "glazing":
      return <Droplets className="h-4 w-4 text-teal-600" />;
    case "firing":
      return <Flame className="h-4 w-4 text-red-600" />;
    case "qc_packaging":
      return <PackageCheck className="h-4 w-4 text-emerald-700" />;
    default:
      return <Layers className="h-4 w-4 text-clay-600" />;
  }
}

type FilterMode = "all" | "urgent" | "needs_review";

export default function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // QC modal state
  const [qcModalOrder, setQcModalOrder] = useState<Order | null>(null);
  const [qcDefectCount, setQcDefectCount] = useState<number>(0);
  const [qcSubmitting, setQcSubmitting] = useState(false);
  const [qcFeedback, setQcFeedback] = useState<{ message: string; critical: boolean } | null>(null);

  // Fetch orders from API
  const fetchOrders = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setIsRefreshing(true);
      const data = await api.listOrders();
      setOrders(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách mẻ gốm");
    } finally {
      setLoading(false);
      if (showRefreshing) {
        setTimeout(() => setIsRefreshing(false), 400);
      }
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    const id = setInterval(() => fetchOrders(false), POLL_MS);
    return () => clearInterval(id);
  }, [fetchOrders]);

  // Stage advance handler
  async function handleAdvance(order: Order) {
    const next = getNextStage(order.currentStage);
    if (!next) return;
    try {
      // Optimistic UI update
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, currentStage: next } : o))
      );
      await api.advanceStage(order.id, next);
      await fetchOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi khi chuyển công đoạn");
      await fetchOrders();
    }
  }

  // QC submission handler
  async function handleQcSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!qcModalOrder) return;
    try {
      setQcSubmitting(true);
      const res = await api.submitQc(qcModalOrder.id, qcDefectCount);
      const isCritical = res?.severity === "critical";
      setQcFeedback({
        message: isCritical
          ? `🔴 CẢNH BÁO KHẨN CẤP QC: Đã phát hiện ${qcDefectCount}/${qcModalOrder.quantity} sản phẩm lỗi (${((res?.defectRate ?? 0) * 100).toFixed(0)}% > 10%) ở mẻ #${qcModalOrder.orderCode} — Đã phát cảnh báo đến nhóm Telegram quản lý xưởng!`
          : `✅ ĐÃ GHI NHẬN QC: Phát hiện ${qcDefectCount}/${qcModalOrder.quantity} lỗi (tỷ lệ an toàn ≤ 10%) ở mẻ #${qcModalOrder.orderCode}. Đã thông báo Telegram xưởng.`,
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

  // Metrics computation
  const metrics = useMemo(() => {
    const totalBatches = orders.length;
    const urgentCount = orders.filter((o) => o.priority === "urgent").length;
    const reviewCount = orders.filter((o) => o.status === "needs_review").length;
    const totalPieces = orders.reduce((sum, o) => sum + (o.quantity || 0), 0);
    return { totalBatches, urgentCount, reviewCount, totalPieces };
  }, [orders]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Search text match
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.productType.toLowerCase().includes(q) ||
        o.glazeType.toLowerCase().includes(q) ||
        o.rawDescription.toLowerCase().includes(q);

      if (!matchSearch) return false;

      if (filterMode === "urgent") return o.priority === "urgent";
      if (filterMode === "needs_review") return o.status === "needs_review";
      return true;
    });
  }, [orders, searchQuery, filterMode]);

  // Group by stage
  const byStage = useMemo(() => {
    return STAGES.map((stage) => ({
      ...stage,
      orders: filteredOrders.filter((o) => o.currentStage === stage.code),
    }));
  }, [filteredOrders]);

  if (loading) {
    return (
      <div className="space-y-4">
        {/* Loading skeleton */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-clay-100 animate-pulse" />
          ))}
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-96 w-[270px] min-w-[270px] rounded-2xl bg-clay-100/70 p-3 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ─── Top Stats & Filter Toolbar ─── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Đang sản xuất</span>
            <TrendingUp className="h-3.5 w-3.5 text-clay-400" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900">{metrics.totalBatches} <span className="text-xs font-normal text-clay-500">mẻ gốm</span></p>
        </div>

        <div className="rounded-xl border border-terracotta-200 bg-terracotta-50/50 p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-terracotta-700">
            <span>Ưu tiên GẤP</span>
            <Flame className="h-3.5 w-3.5 text-terracotta-500" />
          </div>
          <p className="mt-1 text-2xl font-bold text-terracotta-700">{metrics.urgentCount} <span className="text-xs font-normal text-terracotta-600">mẻ</span></p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-amber-800">
            <span>Cần kiểm tra AI</span>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-amber-800">{metrics.reviewCount} <span className="text-xs font-normal text-amber-700">mẻ</span></p>
        </div>

        <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Tổng sản lượng</span>
            <Scale className="h-3.5 w-3.5 text-clay-400" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900">{metrics.totalPieces} <span className="text-xs font-normal text-clay-500">sản phẩm</span></p>
        </div>
      </div>

      {/* ─── Filter & Search Bar ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-clay-200 bg-white p-3 shadow-subtle">
        {/* Filter buttons */}
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              filterMode === "all"
                ? "bg-clay-800 text-white shadow-xs"
                : "bg-clay-100 text-clay-700 hover:bg-clay-200"
            }`}
          >
            Tất cả ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("urgent")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              filterMode === "urgent"
                ? "bg-terracotta-500 text-white shadow-xs"
                : "bg-terracotta-50 text-terracotta-700 hover:bg-terracotta-100"
            }`}
          >
            Ưu tiên Gấp ({metrics.urgentCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("needs_review")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              filterMode === "needs_review"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            Cần kiểm tra ({metrics.reviewCount})
          </button>
        </div>

        {/* Search & Refresh */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-clay-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã mẻ, loại men..."
              className="w-44 sm:w-56 rounded-lg border border-clay-300 bg-clay-50/50 py-1.5 pl-8 pr-3 text-xs text-clay-800 placeholder-clay-400 focus:border-terracotta-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-clay-400 hover:text-clay-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => fetchOrders(true)}
            className="inline-flex items-center justify-center rounded-lg border border-clay-200 p-1.5 text-clay-600 hover:bg-clay-100 hover:text-clay-800 transition"
            title="Làm mới dữ liệu (Tự động cập nhật mỗi 6 giây)"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-terracotta-500" : ""}`} />
          </button>
        </div>
      </div>

      {/* ─── Feedback Banner ─── */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 animate-fade-in flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {qcFeedback && (
        <div
          className={`flex items-start justify-between rounded-xl p-4 text-sm animate-fade-in ${
            qcFeedback.critical
              ? "border border-red-300 bg-red-50 text-red-900"
              : "border border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {qcFeedback.critical ? (
              <AlertOctagon className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            )}
            <span className="font-medium leading-relaxed">{qcFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setQcFeedback(null)}
            className="p-1 text-clay-400 hover:text-clay-700"
            title="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ─── 6-Stage Kanban Columns ─── */}
      <div className="flex gap-4 overflow-x-auto pb-4 pt-1">
        {byStage.map((col, colIdx) => (
          <div
            key={col.code}
            className="flex w-[270px] min-w-[270px] flex-col rounded-2xl bg-clay-100/90 p-3 shadow-inner border border-clay-200/80"
          >
            {/* Column Header */}
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white shadow-xs">
                  {getStageIcon(col.code)}
                </div>
                <div>
                  <h3 className="text-xs font-bold text-clay-800 leading-tight">
                    {col.label}
                  </h3>
                  <span className="text-[10px] text-clay-500">Bước {colIdx + 1}/6</span>
                </div>
              </div>

              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-clay-200 text-xs font-bold text-clay-700">
                {col.orders.length}
              </span>
            </div>

            {/* Column Cards Container */}
            <div className="flex flex-1 flex-col gap-3">
              {col.orders.length === 0 && (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-clay-300 py-10 text-center">
                  <span className="text-xs font-medium text-clay-400">Không có mẻ gốm</span>
                  <span className="text-[10px] text-clay-400">ở công đoạn này</span>
                </div>
              )}

              {col.orders.map((order) => {
                const stageIdx = getStageIndex(order.currentStage);

                return (
                  <article
                    key={order.id}
                    className={`group relative flex flex-col rounded-xl border bg-white p-3.5 shadow-subtle transition-all duration-200 hover:-translate-y-1 hover:shadow-cardHover ${
                      order.status === "needs_review"
                        ? "border-amber-300 bg-amber-50/40 ring-1 ring-amber-300/80"
                        : "border-clay-200"
                    } ${
                      order.priority === "urgent"
                        ? "border-terracotta-400 ring-2 ring-terracotta-500/80"
                        : ""
                    }`}
                  >
                    {/* Card Top: Code & Priority Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`/orders/${order.id}`}
                        className="font-bold text-clay-900 transition hover:text-terracotta-600"
                        title="Xem chi tiết & lịch sử mẻ gốm"
                      >
                        #{order.orderCode}
                      </a>
                      {order.priority === "urgent" && (
                        <span className="inline-flex items-center gap-1 rounded bg-gradient-to-r from-terracotta-500 to-terracotta-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs animate-pulse">
                          <Flame className="h-3 w-3" />
                          GẤP
                        </span>
                      )}
                    </div>

                    {/* Product & Quantity */}
                    <div className="mt-1.5 flex items-baseline justify-between text-sm">
                      <span className="font-semibold capitalize text-clay-800">
                        {order.productType}
                      </span>
                      <span className="font-bold text-terracotta-700">
                        {order.quantity} <span className="text-xs font-normal text-clay-500">cái</span>
                      </span>
                    </div>

                    {/* Mini Stage Progress Dots */}
                    <div className="mt-2.5 flex items-center gap-1 border-t border-clay-100 pt-2">
                      {STAGES.map((s, idx) => (
                        <div
                          key={s.code}
                          className={`h-1 flex-1 rounded-full transition-all ${
                            idx <= stageIdx ? "bg-terracotta-500" : "bg-clay-200"
                          }`}
                          title={`Công đoạn: ${s.label}`}
                        />
                      ))}
                    </div>

                    {/* Extracted Specifications */}
                    <div className="mt-2 space-y-1 text-[11px] text-clay-600">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 text-clay-400">
                          <Palette className="h-3 w-3" />
                          Men:
                        </span>
                        <span className="font-medium capitalize text-clay-700">{order.glazeType}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 text-clay-400">
                          <Flame className="h-3 w-3" />
                          Nung lò:
                        </span>
                        <span className="font-medium text-clay-700">{order.firingTempCelsius}°C</span>
                      </div>
                      {order.deadlineDays && (
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1 text-clay-400">
                            <Clock className="h-3 w-3" />
                            Hạn giao:
                          </span>
                          <span className="font-medium text-clay-700">{order.deadlineDays} ngày</span>
                        </div>
                      )}
                    </div>

                    {/* Needs review warning */}
                    {order.status === "needs_review" && (
                      <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-100/80 px-2 py-1 text-[11px] font-medium text-amber-900">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>Cần kiểm tra dữ liệu AI</span>
                      </div>
                    )}

                    {/* Card Actions */}
                    <div className="mt-3 flex gap-1.5 pt-1">
                      {col.code === "qc_packaging" && (
                        <button
                          type="button"
                          onClick={() => {
                            setQcModalOrder(order);
                            setQcDefectCount(0);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 text-xs font-bold text-amber-800 shadow-xs transition hover:bg-amber-100"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 text-amber-700" />
                          <span>Ghi nhận QC</span>
                        </button>
                      )}

                      {getNextStage(order.currentStage) && order.status === "active" && (
                        <button
                          type="button"
                          onClick={() => handleAdvance(order)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-clay-200 bg-clay-50 py-1.5 text-xs font-semibold text-clay-700 transition hover:border-terracotta-400 hover:bg-terracotta-50 hover:text-terracotta-700"
                        >
                          <span>Chuyển tiếp</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <a
                        href={`/orders/${order.id}`}
                        className="inline-flex items-center justify-center rounded-lg border border-clay-200 bg-white px-2 py-1.5 text-xs font-medium text-clay-600 transition hover:bg-clay-50 hover:text-clay-800"
                        title="Chi tiết"
                      >
                        Chi tiết
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* ─── QC Inspection Modal ─── */}
      {qcModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-2xl border border-clay-200 bg-white p-6 shadow-modal">
            {/* Modal Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-clay-800">
                    Kiểm định QC mẻ #{qcModalOrder.orderCode}
                  </h3>
                  <p className="text-xs text-clay-500">
                    Công đoạn 6: Kiểm tra chất lượng & Đóng gói
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQcModalOrder(null)}
                className="rounded-full p-1 text-clay-400 hover:bg-clay-100 hover:text-clay-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Spec summary */}
            <div className="mt-4 rounded-xl bg-clay-50 p-3 text-xs text-clay-700 space-y-1">
              <div className="flex justify-between">
                <span>Tổng số lượng mẻ:</span>
                <strong className="text-clay-900">{qcModalOrder.quantity} sản phẩm</strong>
              </div>
              <div className="flex justify-between">
                <span>Ngưỡng cảnh báo đỏ (&gt;10%):</span>
                <strong className="text-red-700">&gt; {Math.ceil(qcModalOrder.quantity * 0.1)} cái lỗi</strong>
              </div>
            </div>

            <form onSubmit={handleQcSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-clay-700">
                  Số lượng sản phẩm phát hiện lỗi (nứt men, biến dạng...):
                </label>
                <input
                  type="number"
                  min="0"
                  max={qcModalOrder.quantity}
                  value={qcDefectCount}
                  onChange={(e) => setQcDefectCount(Math.max(0, parseInt(e.target.value) || 0))}
                  className="mt-1.5 w-full rounded-xl border border-clay-300 px-3.5 py-2.5 text-sm font-medium focus:border-terracotta-500 focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
                  autoFocus
                  required
                />

                {/* Real-time defect calculation */}
                <div className="mt-2 flex items-center justify-between rounded-lg bg-clay-100/70 px-3 py-2 text-xs">
                  <span className="text-clay-600">Tỷ lệ lỗi ước tính:</span>
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className={qcDefectCount / qcModalOrder.quantity > 0.1 ? "text-red-700" : "text-emerald-700"}>
                      {qcModalOrder.quantity > 0
                        ? ((qcDefectCount / qcModalOrder.quantity) * 100).toFixed(1)
                        : 0}
                      %
                    </span>
                    {qcDefectCount / qcModalOrder.quantity > 0.1 ? (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] text-red-700 font-bold">
                        VƯỢT NGƯỠNG (BÁO ĐỎ TELEGRAM)
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700 font-medium">
                        AN TOÀN
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setQcModalOrder(null)}
                  className="rounded-xl border border-clay-300 px-4 py-2.5 text-xs font-medium text-clay-700 hover:bg-clay-50"
                  disabled={qcSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={qcSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta-500 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-terracotta-600 disabled:opacity-50 transition"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>{qcSubmitting ? "Đang lưu và gửi thông báo…" : "Xác nhận & Ghi nhận QC"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
