import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileCheck,
  FileEdit,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Search,
  RefreshCw,
  Sliders,
  X,
  Flame,
  ArrowRight,
} from "lucide-react";
import { api, type Order } from "../lib/api";
import {
  FEASIBILITY_CONFIG,
  getProductTypeVi,
  getGlazeTypeVi,
  MISSING_FIELD_LABELS_VI,
} from "../lib/constants";
import ReviewAndEditModal from "./ReviewAndEditModal";
import CapacityConfigModal from "./CapacityConfigModal";
import FeasibilityDetailModal from "./FeasibilityDetailModal";

const POLL_MS = 6000;

export default function ReviewPortal() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [reviewModalOrder, setReviewModalOrder] = useState<Order | null>(null);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  const [feasibilityModalOrder, setFeasibilityModalOrder] = useState<Order | null>(null);

  const fetchOrders = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setIsRefreshing(true);
      const data = await api.listOrders();
      setOrders(data);
    } catch {
      // Handle silently on polling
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

  const handleQuickApprove = async (order: Order) => {
    try {
      await api.approveOrder(order.id, "Duyệt nhanh từ Cổng Kiểm duyệt");
      await fetchOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi khi duyệt đơn");
    }
  };

  const reviewOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.status === "ready_for_review" ||
          o.status === "needs_input" ||
          o.status === "needs_review"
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

  const needsInputCount = useMemo(
    () => reviewOrders.filter((o) => o.status === "needs_input").length,
    [reviewOrders]
  );
  const readyCount = useMemo(
    () => reviewOrders.filter((o) => o.status === "ready_for_review").length,
    [reviewOrders]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-2xl bg-clay-100 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-clay-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ─── Header Banner ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/40 p-5 shadow-subtle">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
            <FileCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-blue-950">
                Cổng Kiểm Duyệt & Phê Duyệt Đơn Hàng
              </h1>
              <span className="rounded-full bg-blue-200 text-blue-900 font-extrabold px-2.5 py-0.5 text-xs">
                {reviewOrders.length} đơn chờ
              </span>
            </div>
            <p className="mt-1 text-xs text-blue-800 leading-relaxed max-w-3xl">
              Nơi Quản lý xưởng thẩm định các đơn hàng do AI tiếp nhận: đánh giá tính khả thi công suất 6 công đoạn, bổ sung thông số còn thiếu và phê duyệt đưa vào chuyền sản xuất.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => setIsCapacityModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50 transition shadow-xs"
          >
            <Sliders className="h-3.5 w-3.5 text-blue-600" />
            <span>Định mức xưởng</span>
          </button>
          <button
            type="button"
            onClick={() => fetchOrders(true)}
            className="inline-flex items-center justify-center rounded-xl border border-blue-200 bg-white p-2 text-blue-700 hover:bg-blue-50 transition shadow-xs"
            title="Làm mới danh sách đơn chờ duyệt"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* ─── Search & Status Subheader ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clay-200 bg-white p-3.5 shadow-subtle">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-lg bg-blue-100 text-blue-800 px-2.5 py-1">
            Sẵn sàng duyệt: {readyCount}
          </span>
          {needsInputCount > 0 && (
            <span className="rounded-lg bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 animate-pulse">
              Cần bổ sung thông số: {needsInputCount}
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-clay-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã đơn, loại sản phẩm, men..."
            className="w-56 sm:w-72 rounded-xl border border-clay-300 bg-clay-50/60 py-1.5 pl-9 pr-3 text-xs text-clay-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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

      {/* ─── Review Cards Grid ─── */}
      {reviewOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-clay-300 bg-white py-20 text-center shadow-subtle">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-3">
            <FileCheck className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-clay-800">Hiện không có đơn hàng nào chờ duyệt</h3>
          <p className="text-xs text-clay-400 mt-1 max-w-md">
            Tất cả các đơn tiếp nhận đã được duyệt vào chuyền sản xuất hoặc đang chờ khách gửi yêu cầu mới.
          </p>
          <a
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-terracotta-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-terracotta-700 transition"
          >
            <span>Về Chuyền sản xuất</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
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
                        <span className="inline-flex items-center gap-0.5 rounded bg-terracotta-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs">
                          <Flame className="h-2.5 w-2.5" />
                          GẤP
                        </span>
                      )}
                    </div>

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

                  {/* Raw Description */}
                  <p className="mt-2.5 text-xs italic text-clay-600 bg-clay-50 p-2.5 rounded-xl border border-clay-100">
                    &ldquo;{order.rawDescription}&rdquo;
                  </p>

                  {/* Missing Fields Warning Banner */}
                  {(order.status === "needs_input" || (order.missingFields && order.missingFields.length > 0)) && (
                    <div className="mt-2.5 rounded-xl bg-amber-50 p-2.5 border border-amber-200 text-[11px] text-amber-900">
                      <span className="font-bold block">⚠️ Cần bổ sung các trường:</span>
                      <span className="mt-0.5 block text-amber-800 font-medium">
                        {(order.missingFields && order.missingFields.length > 0 ? order.missingFields : ["quantity", "product_type"])
                          .map((f) => MISSING_FIELD_LABELS_VI[f] || f)
                          .join(", ")}
                      </span>
                    </div>
                  )}

                  {/* Specifications */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs text-clay-700">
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
                      <strong>{order.deadlineDays ? `${order.deadlineDays} ngày` : (order.priority === "urgent" ? "Gấp (chưa rõ hạn)" : "Chưa xác định")}</strong>
                    </div>
                  </div>

                  {/* Feasibility Indicator */}
                  {feasibility && order.status !== "needs_input" && (
                    <div
                      onClick={() => setFeasibilityModalOrder(order)}
                      className={`mt-3.5 rounded-xl p-3 text-xs border cursor-pointer transition hover:opacity-90 ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}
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

      {/* ─── MODALS ─── */}
      {reviewModalOrder && (
        <ReviewAndEditModal
          order={reviewModalOrder}
          onClose={() => setReviewModalOrder(null)}
          onSuccess={() => fetchOrders()}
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
