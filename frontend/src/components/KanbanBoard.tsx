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
  FileCheck,
  FileEdit,
  ShieldCheck,
  Archive,
  Ban,
  Check,
  RotateCcw,
  Sliders,
  Calendar,
  Filter,
  Grid,
  Columns,
  LayoutGrid,
  CheckCircle,
} from "lucide-react";
import { STAGES, api, type Order, type StageCode } from "../lib/api";
import {
  FEASIBILITY_CONFIG,
  getProductTypeVi,
  getGlazeTypeVi,
  ORDER_STATUS_CONFIG,
  STAGE_NAMES_VI,
  MISSING_FIELD_LABELS_VI,
} from "../lib/constants";
import ReviewAndEditModal from "./ReviewAndEditModal";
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

type MainTab = "production" | "review" | "archive";
type ArchiveDatePreset = "all" | "today" | "7days" | "30days" | "custom";
type ArchiveStatusFilter = "all" | "completed" | "rejected" | "cancelled";
type KanbanLayoutMode = "grid" | "scroll";

export default function KanbanBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tabs & Search
  const [activeTab, setActiveTab] = useState<MainTab>("production");
  const [searchQuery, setSearchQuery] = useState("");

  // Kanban Stage Filter & Layout
  const [selectedStageFilter, setSelectedStageFilter] = useState<StageCode | "all">("all");
  const [kanbanLayoutMode, setKanbanLayoutMode] = useState<KanbanLayoutMode>("grid");

  // Archive Filter State
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<ArchiveStatusFilter>("all");
  const [archiveDatePreset, setArchiveDatePreset] = useState<ArchiveDatePreset>("all");
  const [archiveFromDate, setArchiveFromDate] = useState("");
  const [archiveToDate, setArchiveToDate] = useState("");

  // Modals state
  const [reviewModalOrder, setReviewModalOrder] = useState<Order | null>(null);
  const [confirmStageOrder, setConfirmStageOrder] = useState<Order | null>(null);
  const [confirmNextStage, setConfirmNextStage] = useState<StageCode | null>(null);
  const [qcModalOrder, setQcModalOrder] = useState<Order | null>(null);
  const [qcFeedback, setQcFeedback] = useState<{ message: string; critical: boolean } | null>(null);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  const [feasibilityModalOrder, setFeasibilityModalOrder] = useState<Order | null>(null);

  // Fetch orders from backend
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

  // Direct quick approve from review list
  const handleQuickApprove = async (order: Order) => {
    try {
      await api.approveOrder(order.id, "Duyệt nhanh từ danh sách");
      await fetchOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi khi duyệt đơn");
    }
  };

  // Metrics computation
  const metrics = useMemo(() => {
    const reviewCount = orders.filter(
      (o) => o.status === "ready_for_review" || o.status === "needs_input" || o.status === "needs_review"
    ).length;
    const productionOrders = orders.filter(
      (o) => o.status === "in_production" || o.status === "approved" || o.status === "active"
    );
    const completedCount = orders.filter((o) => o.status === "completed").length;
    const urgentCount = orders.filter((o) => o.priority === "urgent").length;
    const totalPieces = orders.reduce((sum, o) => sum + (o.quantity || 0), 0);

    return {
      reviewCount,
      productionCount: productionOrders.length,
      completedCount,
      urgentCount,
      totalPieces,
    };
  }, [orders]);

  // Filtered orders by Search query
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      const matchSearch =
        o.orderCode.toLowerCase().includes(q) ||
        o.productType.toLowerCase().includes(q) ||
        getProductTypeVi(o.productType).toLowerCase().includes(q) ||
        o.glazeType.toLowerCase().includes(q) ||
        getGlazeTypeVi(o.glazeType).toLowerCase().includes(q) ||
        o.rawDescription.toLowerCase().includes(q);

      return matchSearch;
    });
  }, [orders, searchQuery]);

  // Separate orders by Tab
  const reviewOrders = useMemo(
    () =>
      filteredOrders.filter(
        (o) => o.status === "ready_for_review" || o.status === "needs_input" || o.status === "needs_review"
      ),
    [filteredOrders]
  );

  const productionOrders = useMemo(
    () =>
      filteredOrders.filter(
        (o) => o.status === "in_production" || o.status === "approved" || o.status === "active"
      ),
    [filteredOrders]
  );

  const rawArchiveOrders = useMemo(
    () =>
      filteredOrders.filter(
        (o) => o.status === "completed" || o.status === "rejected" || o.status === "cancelled"
      ),
    [filteredOrders]
  );

  // Filtered Archive with Date Range & Status Filters
  const archiveOrders = useMemo(() => {
    return rawArchiveOrders.filter((o) => {
      // 1. Status Filter
      if (archiveStatusFilter !== "all" && o.status !== archiveStatusFilter) {
        return false;
      }

      // 2. Date Range Filter
      const orderDate = new Date(o.updatedAt || o.createdAt);
      const now = new Date();

      if (archiveDatePreset === "today") {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (orderDate < startOfToday) return false;
      } else if (archiveDatePreset === "7days") {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (orderDate < sevenDaysAgo) return false;
      } else if (archiveDatePreset === "30days") {
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        if (orderDate < thirtyDaysAgo) return false;
      } else if (archiveDatePreset === "custom") {
        if (archiveFromDate) {
          const from = new Date(archiveFromDate);
          if (orderDate < from) return false;
        }
        if (archiveToDate) {
          const to = new Date(archiveToDate);
          to.setHours(23, 59, 59, 999);
          if (orderDate > to) return false;
        }
      }

      return true;
    });
  }, [rawArchiveOrders, archiveStatusFilter, archiveDatePreset, archiveFromDate, archiveToDate]);

  // Archive Summary KPIs
  const archiveKpis = useMemo(() => {
    const totalOrders = archiveOrders.length;
    const completedOrders = archiveOrders.filter((o) => o.status === "completed");
    const totalPassed = completedOrders.reduce((sum, o) => sum + (o.passedQuantity ?? o.quantity ?? 0), 0);
    const totalScrap = completedOrders.reduce((sum, o) => sum + (o.scrapQuantity ?? 0), 0);
    const totalInitial = completedOrders.reduce((sum, o) => sum + (o.quantity ?? 0), 0);
    const passRate = totalInitial > 0 ? ((totalPassed / totalInitial) * 100).toFixed(1) : "100";

    return {
      totalOrders,
      totalPassed,
      totalScrap,
      passRate,
    };
  }, [archiveOrders]);

  // Group production orders by 6 stages (or filter to 1 stage)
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
    <div className="space-y-5">
      {/* ─── Top Stats Bar ─── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Đang trong chuyền</span>
            <TrendingUp className="h-3.5 w-3.5 text-clay-400" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900">
            {metrics.productionCount} <span className="text-xs font-normal text-clay-500">mẻ</span>
          </p>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-blue-700">
            <span>Chờ Quản lý duyệt</span>
            <FileCheck className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-blue-800">
            {metrics.reviewCount} <span className="text-xs font-normal text-blue-600">đơn</span>
          </p>
        </div>

        <div className="rounded-xl border border-terracotta-200 bg-terracotta-50/50 p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-terracotta-700">
            <span>Đơn hàng GẤP</span>
            <Flame className="h-3.5 w-3.5 text-terracotta-500" />
          </div>
          <p className="mt-1 text-2xl font-bold text-terracotta-700">
            {metrics.urgentCount} <span className="text-xs font-normal text-terracotta-600">mẻ</span>
          </p>
        </div>

        <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Tổng sản lượng chuyền</span>
            <Scale className="h-3.5 w-3.5 text-clay-400" />
          </div>
          <p className="mt-1 text-2xl font-bold text-clay-900">
            {metrics.totalPieces} <span className="text-xs font-normal text-clay-500">sản phẩm</span>
          </p>
        </div>
      </div>

      {/* ─── Navigation Tabs & Search ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clay-200 bg-white p-3 shadow-subtle">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 text-xs font-bold flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab("production")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
              activeTab === "production"
                ? "bg-terracotta-500 text-white shadow-sm"
                : "bg-clay-50 text-clay-700 hover:bg-clay-100"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Chuyền sản xuất ({metrics.productionCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("review")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
              activeTab === "review"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-blue-50/70 text-blue-800 hover:bg-blue-100"
            }`}
          >
            <FileCheck className="h-4 w-4" />
            <span>Chờ Quản lý duyệt ({metrics.reviewCount})</span>
            {metrics.reviewCount > 0 && (
              <span className="rounded-full bg-blue-100 text-blue-900 px-1.5 py-0.2 text-[10px] font-extrabold">
                Mới
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("archive")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
              activeTab === "archive"
                ? "bg-clay-800 text-white shadow-sm"
                : "bg-clay-50 text-clay-700 hover:bg-clay-100"
            }`}
          >
            <Archive className="h-4 w-4" />
            <span>Kho Lưu trữ & Báo cáo ({metrics.completedCount})</span>
          </button>
        </div>

        {/* Search & Action Buttons */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-clay-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã mẻ, loại men, sản phẩm..."
              className="w-48 sm:w-60 rounded-xl border border-clay-300 bg-clay-50/60 py-2 pl-9 pr-3 text-xs text-clay-800 placeholder-clay-400 focus:border-terracotta-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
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

          <button
            type="button"
            onClick={() => setIsCapacityModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-bold text-clay-700 hover:bg-clay-50 hover:text-clay-900 transition shadow-xs"
            title="Cấu hình định mức công suất hàng ngày cho 6 công đoạn xưởng"
          >
            <Sliders className="h-3.5 w-3.5 text-terracotta-600" />
            <span className="hidden sm:inline">Định mức xưởng</span>
          </button>

          <button
            type="button"
            onClick={() => fetchOrders(true)}
            className="inline-flex items-center justify-center rounded-xl border border-clay-200 p-2 text-clay-600 hover:bg-clay-100 hover:text-clay-800 transition"
            title="Làm mới dữ liệu (Tự động polling mỗi 6s)"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-terracotta-500" : ""}`} />
          </button>
        </div>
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

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 1: PENDING REVIEW SCREEN                               */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {activeTab === "review" && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 text-xs text-blue-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-blue-700 shrink-0" />
              <span>
                <strong>Cổng kiểm duyệt của Quản lý xưởng:</strong> Đơn hàng mới tiếp nhận từ khách qua AI được đánh giá công suất tự động trước khi chính thức đưa vào sản xuất.
              </span>
            </div>
          </div>

          {reviewOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-clay-300 bg-white py-16 text-center">
              <FileCheck className="h-10 w-10 text-clay-300 mb-2" />
              <p className="text-sm font-bold text-clay-700">Hiện không có đơn hàng nào chờ duyệt</p>
              <p className="text-xs text-clay-400 mt-1">Các đơn hàng mới tiếp nhận từ khách sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {reviewOrders.map((order) => {
                const feasibility = order.feasibilityStatus ? FEASIBILITY_CONFIG[order.feasibilityStatus] : null;

                return (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between rounded-2xl border border-clay-200 bg-white p-5 shadow-subtle hover:shadow-cardHover transition"
                  >
                    <div>
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-clay-900">#{order.orderCode}</span>
                          {order.priority === "urgent" && (
                            <span className="rounded bg-terracotta-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                              GẤP
                            </span>
                          )}
                        </div>

                        {/* Status Badge */}
                        {order.status === "needs_input" ? (
                          <span className="rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold animate-pulse">
                            Cần bổ sung thông số
                          </span>
                        ) : (
                          <span className="rounded-full bg-blue-100 text-blue-800 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold">
                            Chờ duyệt
                          </span>
                        )}
                      </div>

                      {/* Prompt */}
                      <p className="mt-2 text-xs italic text-clay-600 bg-clay-50 p-2.5 rounded-lg border border-clay-100">
                        &ldquo;{order.rawDescription}&rdquo;
                      </p>

                      {/* Missing Fields Warning Banner */}
                      {(order.status === "needs_input" || (order.missingFields && order.missingFields.length > 0)) && (
                        <div className="mt-2.5 rounded-lg bg-amber-50 p-2 border border-amber-200 text-[11px] text-amber-900">
                          <span className="font-bold block">⚠️ Cần bổ sung các trường:</span>
                          <span className="mt-0.5 block text-amber-800 font-medium">
                            {(order.missingFields && order.missingFields.length > 0 ? order.missingFields : ["quantity", "product_type"])
                              .map((f) => MISSING_FIELD_LABELS_VI[f] || f)
                              .join(", ")}
                          </span>
                        </div>
                      )}

                      {/* Specifications */}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-clay-700">
                        <div>
                          <span className="text-clay-400">Sản phẩm:</span>{" "}
                          <strong>{getProductTypeVi(order.productType)}</strong>
                        </div>
                        <div>
                          <span className="text-clay-400">Số lượng:</span>{" "}
                          <strong className={order.quantity <= 0 ? "text-amber-600 font-bold" : ""}>
                            {order.quantity > 0 ? `${order.quantity} cái` : "Chưa có"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-clay-400">Men gốm:</span>{" "}
                          <strong>{getGlazeTypeVi(order.glazeType)}</strong>
                        </div>
                        <div>
                          <span className="text-clay-400">Nung lò:</span>{" "}
                          <strong>{order.firingTempCelsius}°C</strong>
                        </div>
                        <div>
                          <span className="text-clay-400">Đất sét:</span>{" "}
                          <strong>~{order.clayEstimateKg} kg</strong>
                        </div>
                        <div>
                          <span className="text-clay-400">Hạn giao:</span>{" "}
                          <strong>{order.deadlineDays ? `${order.deadlineDays} ngày` : "Không gấp"}</strong>
                        </div>
                      </div>

                      {/* Feasibility Indicator */}
                      {feasibility && order.status !== "needs_input" && (
                        <div
                          onClick={() => setFeasibilityModalOrder(order)}
                          className={`mt-3 rounded-xl p-2.5 text-xs border cursor-pointer transition hover:opacity-90 ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}
                          title="Bấm để xem phân tích chi tiết công suất 6 công đoạn"
                        >
                          <div className="flex items-center justify-between font-bold">
                            <div className="flex items-center gap-1.5">
                              {order.feasibilityStatus === "feasible" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              ) : order.feasibilityStatus === "at_risk" ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                              ) : (
                                <AlertOctagon className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              )}
                              <span>Khả năng đáp ứng: {feasibility.label}</span>
                            </div>
                            <span className="text-[10px] underline font-semibold opacity-75 hover:opacity-100">Chi tiết &rarr;</span>
                          </div>
                          {order.feasibilityNote && (
                            <p className="mt-1 text-[11px] leading-tight opacity-90">{order.feasibilityNote}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="mt-4 flex items-center gap-2 border-t border-clay-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setReviewModalOrder(order)}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                          order.status === "needs_input"
                            ? "border-amber-400 bg-amber-50 text-amber-900 font-bold hover:bg-amber-100"
                            : "border-clay-300 bg-white text-clay-700 hover:bg-clay-50"
                        }`}
                      >
                        <FileEdit className="h-3.5 w-3.5 text-amber-700" />
                        <span>{order.status === "needs_input" ? "Bổ sung thông số" : "Sửa / Kiểm tra"}</span>
                      </button>

                      {order.status !== "needs_input" && (
                        <button
                          type="button"
                          onClick={() => handleQuickApprove(order)}
                          disabled={order.feasibilityStatus === "not_feasible"}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-terracotta-500 to-terracotta-600 py-2 text-xs font-bold text-white shadow-sm hover:from-terracotta-600 hover:to-terracotta-700 transition disabled:opacity-50"
                          title={order.feasibilityStatus === "not_feasible" ? "Cần duyệt vượt hạn mức trước" : "Duyệt nhanh vào sản xuất"}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Duyệt đơn</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 2: IN PRODUCTION (6-STAGE KANBAN PIPELINE)             */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {activeTab === "production" && (
        <div className="space-y-3 animate-fade-in">
          {/* Stage Filter Navigation & View Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clay-200/80 pb-2">
            {/* Stage Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs">
              <button
                type="button"
                onClick={() => setSelectedStageFilter("all")}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold transition shadow-xs ${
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
                        : "bg-white border border-clay-200 text-clay-700 hover:bg-clay-50"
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

            {/* Layout Toggle */}
            <div className="hidden lg:flex items-center gap-1 bg-clay-100 p-1 rounded-xl text-xs">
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
                title="Hiển thị dạng cuộn ngang rộng rãi"
              >
                <Columns className="h-3.5 w-3.5" />
                <span>Cuộn ngang</span>
              </button>
            </div>
          </div>

          {/* 6 Stage Columns Container */}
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
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 3: ARCHIVE & COMPLETED (LỌC NGÀY & TRẠNG THÁI)         */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {activeTab === "archive" && (
        <div className="space-y-4 animate-fade-in">
          {/* Archive Summary KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
              <div className="flex items-center justify-between text-xs text-clay-500">
                <span>Tổng mẻ lưu trữ</span>
                <Archive className="h-3.5 w-3.5 text-clay-400" />
              </div>
              <p className="mt-1 text-xl font-bold text-clay-900">
                {archiveKpis.totalOrders} <span className="text-xs font-normal text-clay-500">mẻ</span>
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-subtle">
              <div className="flex items-center justify-between text-xs text-emerald-800">
                <span>Xuất xưởng đạt chuẩn</span>
                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <p className="mt-1 text-xl font-bold text-emerald-800">
                {archiveKpis.totalPassed} <span className="text-xs font-normal text-emerald-600">sản phẩm</span>
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 shadow-subtle">
              <div className="flex items-center justify-between text-xs text-rose-800">
                <span>Phế phẩm đã hủy</span>
                <AlertOctagon className="h-3.5 w-3.5 text-rose-600" />
              </div>
              <p className="mt-1 text-xl font-bold text-rose-800">
                {archiveKpis.totalScrap} <span className="text-xs font-normal text-rose-600">cái</span>
              </p>
            </div>

            <div className="rounded-xl border border-clay-200 bg-white p-3.5 shadow-subtle">
              <div className="flex items-center justify-between text-xs text-clay-500">
                <span>Tỷ lệ đạt chuẩn</span>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <p className="mt-1 text-xl font-bold text-clay-900">
                {archiveKpis.passRate}%
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="rounded-2xl border border-clay-200 bg-white p-4 shadow-subtle space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Status Filter */}
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <span className="text-clay-500 font-bold mr-1 flex items-center gap-1">
                  <Filter className="h-3.5 w-3.5" />
                  Trạng thái:
                </span>
                <button
                  type="button"
                  onClick={() => setArchiveStatusFilter("all")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    archiveStatusFilter === "all"
                      ? "bg-clay-800 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveStatusFilter("completed")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    archiveStatusFilter === "completed"
                      ? "bg-emerald-600 text-white font-bold"
                      : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                >
                  Đã hoàn thành xuất xưởng
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveStatusFilter("rejected")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    archiveStatusFilter === "rejected"
                      ? "bg-red-600 text-white font-bold"
                      : "bg-red-50 text-red-800 hover:bg-red-100"
                  }`}
                >
                  Đã từ chối
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveStatusFilter("cancelled")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    archiveStatusFilter === "cancelled"
                      ? "bg-gray-700 text-white font-bold"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Đã xóa / Hủy
                </button>
              </div>

              {/* Date Presets */}
              <div className="flex items-center gap-1 text-xs">
                <span className="text-clay-500 font-bold mr-1 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Thời gian:
                </span>
                <button
                  type="button"
                  onClick={() => setArchiveDatePreset("all")}
                  className={`rounded-lg px-2 py-1 transition ${
                    archiveDatePreset === "all"
                      ? "bg-terracotta-600 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveDatePreset("today")}
                  className={`rounded-lg px-2 py-1 transition ${
                    archiveDatePreset === "today"
                      ? "bg-terracotta-600 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveDatePreset("7days")}
                  className={`rounded-lg px-2 py-1 transition ${
                    archiveDatePreset === "7days"
                      ? "bg-terracotta-600 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  7 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveDatePreset("30days")}
                  className={`rounded-lg px-2 py-1 transition ${
                    archiveDatePreset === "30days"
                      ? "bg-terracotta-600 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  30 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveDatePreset("custom")}
                  className={`rounded-lg px-2 py-1 transition ${
                    archiveDatePreset === "custom"
                      ? "bg-terracotta-600 text-white font-bold"
                      : "bg-clay-100 text-clay-700 hover:bg-clay-200"
                  }`}
                >
                  Tùy chọn
                </button>
              </div>
            </div>

            {/* Custom Date Range Inputs */}
            {archiveDatePreset === "custom" && (
              <div className="flex items-center gap-3 border-t border-clay-100 pt-3 text-xs animate-fade-in">
                <div className="flex items-center gap-1.5">
                  <span className="text-clay-500">Từ ngày:</span>
                  <input
                    type="date"
                    value={archiveFromDate}
                    onChange={(e) => setArchiveFromDate(e.target.value)}
                    className="rounded-lg border border-clay-300 bg-clay-50 px-2 py-1 text-xs text-clay-800 focus:border-terracotta-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-clay-500">Đến ngày:</span>
                  <input
                    type="date"
                    value={archiveToDate}
                    onChange={(e) => setArchiveToDate(e.target.value)}
                    className="rounded-lg border border-clay-300 bg-clay-50 px-2 py-1 text-xs text-clay-800 focus:border-terracotta-500 focus:outline-none"
                  />
                </div>
                {(archiveFromDate || archiveToDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveFromDate("");
                      setArchiveToDate("");
                    }}
                    className="text-terracotta-600 underline text-[11px] font-medium"
                  >
                    Xóa ngày
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Archive Cards Grid */}
          {archiveOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-clay-300 bg-white py-16 text-center">
              <Archive className="h-10 w-10 text-clay-300 mb-2" />
              <p className="text-sm font-bold text-clay-700">Không tìm thấy mẻ gốm nào phù hợp bộ lọc</p>
              <p className="text-xs text-clay-400 mt-1">Hãy thử thay đổi điều kiện lọc trạng thái hoặc khoảng ngày.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {archiveOrders.map((order) => {
                const isCompleted = order.status === "completed";
                const isRejected = order.status === "rejected";

                return (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between rounded-2xl border border-clay-200 bg-white p-5 shadow-subtle hover:shadow-cardHover transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-base font-bold text-clay-900">#{order.orderCode}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isCompleted
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : isRejected
                                ? "bg-red-100 text-red-800 border border-red-200"
                                : "bg-gray-100 text-gray-700 border border-gray-200"
                          }`}
                        >
                          {isCompleted ? "Đã hoàn thành" : isRejected ? "Đã từ chối" : "Đã hủy"}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-clay-700">
                        <p>Sản phẩm: <strong>{getProductTypeVi(order.productType)}</strong></p>
                        <p>Loại men: <strong>{getGlazeTypeVi(order.glazeType)}</strong></p>
                        <p>Số lượng ban đầu: <strong>{order.quantity} cái</strong></p>
                        {order.passedQuantity != null && (
                          <p>Số lượng xuất xưởng: <strong className="text-emerald-700">{order.passedQuantity} cái</strong></p>
                        )}
                        {order.scrapQuantity ? (
                          <p>Phế phẩm hủy: <strong className="text-red-700">{order.scrapQuantity} cái</strong></p>
                        ) : null}
                        {order.rejectionReason && (
                          <p className="text-xs text-red-700 italic bg-red-50 p-2 rounded-lg border border-red-100">
                            Lý do từ chối: {order.rejectionReason}
                          </p>
                        )}
                        <p className="text-[11px] text-clay-400 pt-1">
                          Lưu trữ lúc: {new Date(order.updatedAt || order.createdAt).toLocaleString("vi-VN")}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-clay-100 pt-3">
                      <a
                        href={`/orders/${order.id}`}
                        className="inline-flex w-full items-center justify-center rounded-xl border border-clay-200 bg-clay-50 py-2 text-xs font-semibold text-clay-700 hover:bg-clay-100 transition"
                      >
                        Xem chi tiết & Nhật ký kiểm toán
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── MODALS ─── */}
      {/* 1. Review & Edit Modal */}
      {reviewModalOrder && (
        <ReviewAndEditModal
          order={reviewModalOrder}
          onClose={() => setReviewModalOrder(null)}
          onSuccess={() => fetchOrders()}
        />
      )}

      {/* 2. Stage Confirmation Modal */}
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

      {/* 3. QC Decision Modal (with Rework/Scrap) */}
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

      {/* 4. Workshop Capacity Configuration Modal */}
      {isCapacityModalOpen && (
        <CapacityConfigModal
          onClose={() => setIsCapacityModalOpen(false)}
          onSuccess={() => fetchOrders()}
        />
      )}

      {/* 5. Order Feasibility Analytics Modal */}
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
