import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Search,
  RefreshCw,
  TrendingUp,
  CheckCircle,
  AlertOctagon,
  Calendar,
  Filter,
  X,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { api, type Order } from "../lib/api";
import { getProductTypeVi, getGlazeTypeVi } from "../lib/constants";

const POLL_MS = 6000;

type ArchiveDatePreset = "all" | "today" | "7days" | "30days" | "custom";
type ArchiveStatusFilter = "all" | "completed" | "rejected" | "cancelled";

export default function ArchivePortal() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Filters
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<ArchiveStatusFilter>("all");
  const [archiveDatePreset, setArchiveDatePreset] = useState<ArchiveDatePreset>("all");
  const [archiveFromDate, setArchiveFromDate] = useState("");
  const [archiveToDate, setArchiveToDate] = useState("");

  const fetchOrders = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setIsRefreshing(true);
      const data = await api.listOrders();
      setOrders(data);
    } catch {
      // Handle silently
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

  const rawArchiveOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === "completed" || o.status === "rejected" || o.status === "cancelled")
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

  const archiveOrders = useMemo(() => {
    return rawArchiveOrders.filter((o) => {
      // 1. Status Filter
      if (archiveStatusFilter !== "all" && o.status !== archiveStatusFilter) {
        return false;
      }

      // 2. Date Filter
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

  const kpis = useMemo(() => {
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

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-clay-100 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-clay-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ─── Header Banner ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-clay-300 bg-gradient-to-r from-clay-50 to-clay-100/60 p-5 shadow-subtle">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-clay-800 text-white shadow-md">
            <Archive className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-clay-900">
                Kho Lưu Trữ & Thống Kê Sản Lượng
              </h1>
              <span className="rounded-full bg-clay-200 text-clay-800 font-extrabold px-2.5 py-0.5 text-xs">
                {archiveOrders.length} mẻ gốm
              </span>
            </div>
            <p className="mt-1 text-xs text-clay-600 leading-relaxed max-w-3xl">
              Nơi tra cứu toàn diện các mẻ gốm đã hoàn thành xuất xưởng, phế phẩm hủy sau nung lò, và các đơn từ chối kèm nhật ký kiểm toán sản xuất đầy đủ.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <button
          type="button"
          onClick={() => fetchOrders(true)}
          className="inline-flex items-center justify-center rounded-xl border border-clay-300 bg-white p-2 text-clay-700 hover:bg-clay-50 transition shadow-xs self-end sm:self-center"
          title="Làm mới kho lưu trữ"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-clay-800" : ""}`} />
        </button>
      </div>

      {/* ─── 4 Summary KPIs ─── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-clay-200 bg-white p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Tổng mẻ trong kỳ</span>
            <Archive className="h-4 w-4 text-clay-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-clay-900">
            {kpis.totalOrders} <span className="text-xs font-normal text-clay-500">mẻ</span>
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-emerald-800">
            <span>Xuất xưởng đạt chuẩn</span>
            <CheckCircle className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800">
            {kpis.totalPassed} <span className="text-xs font-normal text-emerald-600">sản phẩm</span>
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-rose-800">
            <span>Phế phẩm đã hủy</span>
            <AlertOctagon className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-rose-800">
            {kpis.totalScrap} <span className="text-xs font-normal text-rose-600">cái</span>
          </p>
        </div>

        <div className="rounded-xl border border-clay-200 bg-white p-4 shadow-subtle">
          <div className="flex items-center justify-between text-xs text-clay-500">
            <span>Tỷ lệ đạt chuẩn trung bình</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-clay-900">
            {kpis.passRate}%
          </p>
        </div>
      </div>

      {/* ─── Search & Filter Toolbar ─── */}
      <div className="rounded-2xl border border-clay-200 bg-white p-4 shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs font-medium flex-wrap">
            <span className="text-clay-500 font-bold mr-1 flex items-center gap-1">
              <Filter className="h-3.5 w-3.5" />
              Trạng thái:
            </span>
            <button
              type="button"
              onClick={() => setArchiveStatusFilter("all")}
              className={`rounded-lg px-2.5 py-1 transition ${
                archiveStatusFilter === "all"
                  ? "bg-clay-800 text-white font-bold shadow-xs"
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
                  ? "bg-emerald-600 text-white font-bold shadow-xs"
                  : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              Đã xuất xưởng
            </button>
            <button
              type="button"
              onClick={() => setArchiveStatusFilter("rejected")}
              className={`rounded-lg px-2.5 py-1 transition ${
                archiveStatusFilter === "rejected"
                  ? "bg-red-600 text-white font-bold shadow-xs"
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
                  ? "bg-gray-700 text-white font-bold shadow-xs"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Đã xóa / Hủy
            </button>
          </div>

          {/* Date Presets */}
          <div className="flex items-center gap-1 text-xs flex-wrap">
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

        {/* Custom Date Inputs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-clay-100 pt-3">
          {archiveDatePreset === "custom" ? (
            <div className="flex items-center gap-3 text-xs animate-fade-in">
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
          ) : (
            <span className="text-xs text-clay-400">Đang hiển thị {archiveOrders.length} kết quả</span>
          )}

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-clay-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã mẻ, loại men, sản phẩm..."
              className="w-56 sm:w-72 rounded-xl border border-clay-300 bg-clay-50/60 py-1.5 pl-9 pr-3 text-xs text-clay-800 focus:border-clay-600 focus:bg-white focus:outline-none"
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
        </div>
      </div>

      {/* ─── Archive Cards Grid ─── */}
      {archiveOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-clay-300 bg-white py-20 text-center shadow-subtle">
          <Archive className="h-12 w-12 text-clay-300 mb-2" />
          <h3 className="text-base font-bold text-clay-800">Không tìm thấy mẻ gốm nào phù hợp bộ lọc</h3>
          <p className="text-xs text-clay-400 mt-1 max-w-sm">
            Hãy thử đổi trạng thái hoặc mở rộng khoảng thời gian lọc.
          </p>
          <a
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-clay-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-clay-900 transition"
          >
            <span>Về Chuyền sản xuất</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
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
                      <p>Phế phẩm hủy: <strong className="text-rose-700">{order.scrapQuantity} cái</strong></p>
                    ) : null}
                    {order.rejectionReason && (
                      <p className="text-xs text-red-700 italic bg-red-50 p-2 rounded-lg border border-red-100">
                        Lý do từ chối: {order.rejectionReason}
                      </p>
                    )}
                    <p className="text-[11px] text-clay-400 pt-1">
                      Lưu trữ: {new Date(order.updatedAt || order.createdAt).toLocaleString("vi-VN")}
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
  );
}
