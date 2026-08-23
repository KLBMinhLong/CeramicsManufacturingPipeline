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
  Search,
  RefreshCw,
  TrendingUp,
  FileCheck,
  Archive,
  Sliders,
  Grid,
  Columns,
} from "lucide-react";
import { STAGES, api, type Order, type StageCode } from "../lib/api";
import {
  getProductTypeVi,
  getGlazeTypeVi,
} from "../lib/constants";
import StageConfirmModal from "./StageConfirmModal";
import QcDecisionModal from "./QcDecisionModal";
import CapacityConfigModal from "./CapacityConfigModal";
import FeasibilityDetailModal from "./FeasibilityDetailModal";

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

type KanbanLayoutMode = "grid" | "scroll";

export default function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Search & Kanban Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStageFilter, setSelectedStageFilter] = useState<StageCode | "all">("all");
  const [kanbanLayoutMode, setKanbanLayoutMode] = useState<KanbanLayoutMode>("grid");

  // Modals state
  const [confirmStageOrder, setConfirmStageOrder] = useState<Order | null>(null);
  const [confirmNextStage, setConfirmNextStage] = useState<StageCode | null>(null);
  const [qcModalOrder, setQcModalOrder] = useState<Order | null>(null);
  const [qcFeedback, setQcFeedback] = useState<{ message: string; critical: boolean } | null>(null);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  const [feasibilityModalOrder, setFeasibilityModalOrder] = useState<Order | null>(null);

  const fetchOrders = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setIsRefreshing(true);
      const data = await api.listOrders();
      setOrders(data);
    } catch {
      // Polling errors handled silently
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

  // Production Metrics
  const metrics = useMemo(() => {
    const reviewCount = orders.filter(
      (o) => o.status === "ready_for_review" || o.status === "needs_input" || o.status === "needs_review"
    ).length;
    const productionOrders = orders.filter(
      (o) => o.status === "in_production" || o.status === "approved" || o.status === "active"
    );
    const completedCount = orders.filter((o) => o.status === "completed").length;
    const urgentCount = orders.filter((o) => o.priority === "urgent" && o.status === "in_production").length;
    const totalPieces = productionOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);

    return {
      reviewCount,
      productionCount: productionOrders.length,
      completedCount,
      urgentCount,
      totalPieces,
    };
  }, [orders]);

  // Production Orders Filtered
  const productionOrders = useMemo(() => {
    return orders
      .filter(
        (o) => o.status === "in_production" || o.status === "approved" || o.status === "active"
      )
      .filter((o) => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return true;
        return (
          o.orderCode.toLowerCase().includes(q) ||
          o.productType.toLowerCase().includes(q) ||
          getProductTypeVi(o.productType).toLowerCase().includes(q) ||
          o.glazeType.toLowerCase().includes(q) ||
          getGlazeTypeVi(o.glazeType).toLowerCase().includes(q) ||
          o.rawDescription.toLowerCase().includes(q)
        );
      });
  }, [orders, searchQuery]);

  // Group by 6 Stages
  const byStage = useMemo(() => {
    return STAGES.map((stage) => ({
      ...stage,
      orders: productionOrders.filter((o) => o.currentStage === stage.code),
    })).filter((col) => selectedStageFilter === "all" || col.code === selectedStageFilter);
  }, [productionOrders, selectedStageFilter]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-clay-100 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-96 rounded-2xl bg-clay-100/70 p-3 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ─── Top Stats Bar with Navigation Quick Links ─── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Đang trong chuyền</span>
            <TrendingUp className="h-3.5 w-3.5 text-terracotta-500" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900">
            {metrics.productionCount} <span className="text-xs font-normal text-clay-500">mẻ</span>
          </p>
        </div>

        <a
          href="/review"
          className="group rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 shadow-subtle hover:bg-blue-50 hover:border-blue-300 transition"
        >
          <div className="flex items-center justify-between text-xs text-blue-700">
            <span className="group-hover:underline">Chờ Quản lý duyệt</span>
            <FileCheck className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-blue-800 flex items-center justify-between">
            <span>
              {metrics.reviewCount} <span className="text-xs font-normal text-blue-600">đơn</span>
            </span>
            <span className="text-xs text-blue-600 font-semibold group-hover:translate-x-0.5 transition">
              Xem &rarr;
            </span>
          </p>
        </a>

        <div className="rounded-xl border border-terracotta-200 bg-terracotta-50/50 p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-terracotta-700">
            <span>Đơn hàng GẤP</span>
            <Flame className="h-3.5 w-3.5 text-terracotta-500" />
          </div>
          <p className="mt-1 text-2xl font-bold text-terracotta-700">
            {metrics.urgentCount} <span className="text-xs font-normal text-terracotta-600">mẻ</span>
          </p>
        </div>

        <a
          href="/archive"
          className="group rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle hover:bg-clay-50 hover:border-clay-300 transition"
        >
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span className="group-hover:underline">Kho Lưu trữ</span>
            <Archive className="h-3.5 w-3.5 text-clay-400" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900 flex items-center justify-between">
            <span>
              {metrics.completedCount} <span className="text-xs font-normal text-clay-500">mẻ</span>
            </span>
            <span className="text-xs text-clay-500 font-semibold group-hover:translate-x-0.5 transition">
              Tra cứu &rarr;
            </span>
          </p>
        </a>
      </div>

      {/* ─── Alerts & Feedback Banner ─── */}
      {qcFeedback && (
        <div
          className={`flex items-start justify-between rounded-2xl p-4 text-sm animate-fade-in ${
            qcFeedback.critical
              ? "border border-red-300 bg-red-50 text-red-900 shadow-sm"
              : "border border-emerald-300 bg-emerald-50 text-emerald-900 shadow-sm"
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
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ─── Stage Filter Navigation & Search Toolbar ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clay-200 bg-white p-3.5 shadow-subtle">
        {/* Stage Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs max-w-full">
          <button
            type="button"
            onClick={() => setSelectedStageFilter("all")}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold transition shadow-xs shrink-0 ${
              selectedStageFilter === "all"
                ? "bg-terracotta-600 text-white"
                : "bg-clay-100 text-clay-700 hover:bg-clay-200"
            }`}
          >
            <span>Tất cả 6 bước</span>
            <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px]">
              {productionOrders.length}
            </span>
          </button>

          {STAGES.map((s, sIdx) => {
            const count = productionOrders.filter((o) => o.currentStage === s.code).length;
            const isSelected = selectedStageFilter === s.code;

            return (
              <button
                key={s.code}
                type="button"
                onClick={() => setSelectedStageFilter(s.code)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium transition shrink-0 ${
                  isSelected
                    ? "bg-terracotta-600 text-white font-bold shadow-xs"
                    : "bg-clay-50 border border-clay-200 text-clay-700 hover:bg-clay-100"
                }`}
              >
                <span>{sIdx + 1}. {s.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    isSelected ? "bg-white/30 text-white" : count > 0 ? "bg-terracotta-100 text-terracotta-800" : "bg-clay-100 text-clay-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Layout Toggle & Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-clay-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã mẻ, loại men..."
              className="w-40 sm:w-56 rounded-xl border border-clay-300 bg-clay-50/60 py-1.5 pl-9 pr-3 text-xs text-clay-800 focus:border-terracotta-500 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-clay-400 hover:text-clay-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Layout Toggle */}
          <div className="hidden xl:flex items-center gap-1 bg-clay-100 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setKanbanLayoutMode("grid")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition ${
                kanbanLayoutMode === "grid"
                  ? "bg-white text-clay-900 font-bold shadow-xs"
                  : "text-clay-600 hover:text-clay-900"
              }`}
              title="Hiển thị 6 cột vừa vặn toàn màn hình (Không cần cuộn)"
            >
              <Grid className="h-3.5 w-3.5" />
              <span>Toàn cảnh</span>
            </button>
            <button
              type="button"
              onClick={() => setKanbanLayoutMode("scroll")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition ${
                kanbanLayoutMode === "scroll"
                  ? "bg-white text-clay-900 font-bold shadow-xs"
                  : "text-clay-600 hover:text-clay-900"
              }`}
              title="Hiển thị dạng cuộn ngang"
            >
              <Columns className="h-3.5 w-3.5" />
              <span>Cuộn ngang</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCapacityModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clay-300 bg-white px-3 py-1.5 text-xs font-bold text-clay-700 hover:bg-clay-50 transition shadow-xs"
            title="Cấu hình định mức công suất hàng ngày cho 6 công đoạn xưởng"
          >
            <Sliders className="h-3.5 w-3.5 text-terracotta-600" />
            <span className="hidden sm:inline">Định mức</span>
          </button>

          <button
            type="button"
            onClick={() => fetchOrders(true)}
            className="inline-flex items-center justify-center rounded-xl border border-clay-200 p-1.5 text-clay-600 hover:bg-clay-100 transition"
            title="Làm mới chuyền sản xuất"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-terracotta-500" : ""}`} />
          </button>
        </div>
      </div>

      {/* ─── 6 Stage Columns Container ─── */}
      <div
        className={
          kanbanLayoutMode === "grid" && selectedStageFilter === "all"
            ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 xl:gap-3 items-start"
            : "flex gap-3 overflow-x-auto pb-4 pt-1"
        }
      >
        {byStage.map((col) => {
          const colIdx = STAGES.findIndex((s) => s.code === col.code);

          return (
            <div
              key={col.code}
              className={`flex flex-col rounded-2xl bg-clay-100/90 p-2.5 sm:p-3 shadow-inner border border-clay-200/80 transition-all ${
                kanbanLayoutMode === "scroll" || selectedStageFilter !== "all"
                  ? "w-[280px] min-w-[280px]"
                  : "w-full"
              }`}
            >
              {/* Column Header */}
              <div className="mb-2.5 flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-white shadow-xs">
                    {getStageIcon(col.code)}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-clay-800 leading-tight">
                      {col.label}
                    </h3>
                    <span className="text-[9px] font-medium text-clay-500">Bước {colIdx + 1}/6</span>
                  </div>
                </div>

                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-clay-200 text-xs font-bold text-clay-700">
                  {col.orders.length}
                </span>
              </div>

              {/* Column Cards */}
              <div className="flex flex-1 flex-col gap-2.5">
                {col.orders.length === 0 && (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-clay-300 py-8 text-center bg-white/40">
                    <span className="text-xs font-medium text-clay-400">Không có mẻ gốm</span>
                    <span className="text-[10px] text-clay-400">ở công đoạn này</span>
                  </div>
                )}

                {col.orders.map((order) => {
                  const stageIdx = getStageIndex(order.currentStage);
                  const next = getNextStage(order.currentStage);

                  return (
                    <article
                      key={order.id}
                      className={`group relative flex flex-col rounded-xl border bg-white p-3 shadow-subtle transition-all duration-200 hover:-translate-y-0.5 hover:shadow-cardHover ${
                        order.priority === "urgent"
                          ? "border-terracotta-400 ring-2 ring-terracotta-500/80"
                          : "border-clay-200"
                      }`}
                    >
                      {/* Top: Code & Urgent */}
                      <div className="flex items-start justify-between gap-1.5">
                        <a
                          href={`/orders/${order.id}`}
                          className="font-bold text-xs text-clay-900 transition hover:text-terracotta-600"
                          title="Xem chi tiết & lịch sử mẻ gốm"
                        >
                          #{order.orderCode}
                        </a>
                        {order.priority === "urgent" && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-gradient-to-r from-terracotta-500 to-terracotta-600 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-white shadow-xs">
                            <Flame className="h-2.5 w-2.5" />
                            GẤP
                          </span>
                        )}
                      </div>

                      {/* Product Type & Quantity in Vietnamese */}
                      <div className="mt-1 flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-clay-800 truncate pr-1">
                          {getProductTypeVi(order.productType)}
                        </span>
                        <span className="font-bold text-terracotta-700 shrink-0">
                          {order.quantity} <span className="text-[10px] font-normal text-clay-500">cái</span>
                        </span>
                      </div>

                      {/* Mini Stage Progress Dots */}
                      <div className="mt-2 flex items-center gap-0.5 border-t border-clay-100 pt-1.5">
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

                      {/* Details */}
                      <div className="mt-1.5 space-y-0.5 text-[10px] text-clay-600">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1 text-clay-400">
                            <Palette className="h-2.5 w-2.5" />
                            Men:
                          </span>
                          <span className="font-medium text-clay-700 truncate max-w-[120px] text-right">
                            {getGlazeTypeVi(order.glazeType)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1 text-clay-400">
                            <Flame className="h-2.5 w-2.5" />
                            Nung:
                          </span>
                          <span className="font-medium text-clay-700">{order.firingTempCelsius}°C</span>
                        </div>
                        {order.deadlineDays && (
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1 text-clay-400">
                              <Clock className="h-2.5 w-2.5" />
                              Hạn:
                            </span>
                            <span className="font-medium text-clay-700">{order.deadlineDays} ngày</span>
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="mt-2.5 flex gap-1 pt-1">
                        {col.code === "qc_packaging" && (
                          <button
                            type="button"
                            onClick={() => setQcModalOrder(order)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1 text-[11px] font-bold text-amber-800 shadow-xs transition hover:bg-amber-100"
                          >
                            <ClipboardCheck className="h-3 w-3 text-amber-700" />
                            <span>Ghi nhận QC</span>
                          </button>
                        )}

                        {next && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmStageOrder(order);
                              setConfirmNextStage(next);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-clay-200 bg-clay-50 py-1 text-[11px] font-semibold text-clay-700 transition hover:border-terracotta-400 hover:bg-terracotta-50 hover:text-terracotta-700"
                          >
                            <span>Chuyển</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}

                        <a
                          href={`/orders/${order.id}`}
                          className="inline-flex items-center justify-center rounded-lg border border-clay-200 bg-white px-2 py-1 text-[11px] font-medium text-clay-600 transition hover:bg-clay-50 hover:text-clay-800"
                          title="Xem chi tiết & nhật ký sản xuất"
                        >
                          Xem
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── MODALS ─── */}
      {confirmStageOrder && confirmNextStage && (
        <StageConfirmModal
          order={confirmStageOrder}
          nextStage={confirmNextStage}
          onClose={() => {
            setConfirmStageOrder(null);
            setConfirmNextStage(null);
          }}
          onSuccess={() => fetchOrders()}
        />
      )}

      {qcModalOrder && (
        <QcDecisionModal
          order={qcModalOrder}
          onClose={() => setQcModalOrder(null)}
          onSuccess={(fb) => {
            setQcFeedback(fb);
            fetchOrders();
          }}
        />
      )}

      {isCapacityModalOpen && (
        <CapacityConfigModal
          onClose={() => setIsCapacityModalOpen(false)}
          onSuccess={() => fetchOrders()}
        />
      )}

      {feasibilityModalOrder && (
        <FeasibilityDetailModal
          order={feasibilityModalOrder}
          onClose={() => setFeasibilityModalOrder(null)}
          onSuccess={() => fetchOrders()}
        />
      )}
    </div>
  );
}
