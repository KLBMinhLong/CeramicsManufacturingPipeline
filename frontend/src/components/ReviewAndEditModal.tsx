import { useEffect, useState } from "react";
import {
  X,
  FileEdit,
  ShieldCheck,
  Ban,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { api, type FeasibilityResult, type Order } from "../lib/api";
import {
  FEASIBILITY_CONFIG,
  PRODUCT_TYPES_VI,
  getProductTypeVi,
  getGlazeTypeVi,
  MISSING_FIELD_LABELS_VI,
} from "../lib/constants";

interface ReviewAndEditModalProps {
  order: Order;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ReviewAndEditModal({
  order,
  onClose,
  onSuccess,
}: ReviewAndEditModalProps) {
  // Form fields
  const [productType, setProductType] = useState(order.productType || "vase");
  const [quantity, setQuantity] = useState(order.quantity || 100);
  const [glazeType, setGlazeType] = useState(order.glazeType || "");
  const [firingTemp, setFiringTemp] = useState(order.firingTempCelsius || 1200);
  const [deadlineDays, setDeadlineDays] = useState<number | "">(order.deadlineDays ?? 20);
  const [heightCm, setHeightCm] = useState<number | "">(order.heightCm ?? "");
  const [pattern, setPattern] = useState(order.pattern || "");
  const [priority, setPriority] = useState(order.priority || "normal");
  const [managerNote, setManagerNote] = useState(order.managerNote || "");

  // Feasibility & Override state
  const [feasibilityData, setFeasibilityData] = useState<FeasibilityResult | null>(null);
  const [isOverriding, setIsOverriding] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  // Submitting states
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load feasibility
  useEffect(() => {
    async function loadFeasibility() {
      try {
        const data = await api.getFeasibility(order.id);
        setFeasibilityData(data);
      } catch {
        // Silent
      }
    }
    loadFeasibility();
  }, [order.id]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productType || quantity <= 0) {
      setError("Vui lòng điền loại sản phẩm và số lượng > 0");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.updateOrder(order.id, {
        productType,
        quantity: Number(quantity),
        glazeType: glazeType.trim() || undefined,
        firingTempCelsius: Number(firingTemp),
        deadlineDays: deadlineDays ? Number(deadlineDays) : undefined,
        heightCm: heightCm ? Number(heightCm) : undefined,
        pattern: pattern.trim() || undefined,
        priority: priority as "normal" | "urgent",
        managerNote: managerNote.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi lưu thông tin");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    try {
      setSubmitting(true);
      setError(null);
      await api.approveOrder(order.id, managerNote.trim() || "Quản lý đã duyệt");
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi duyệt đơn");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      setError("Vui lòng nhập lý do từ chối đơn hàng");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.rejectOrder(order.id, rejectionReason.trim());
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi từ chối đơn");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideReason.trim()) {
      setError("Vui lòng nhập lý do phê duyệt vượt hạn mức");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.overrideFeasibility(order.id, overrideReason.trim());
      onSuccess();
      setIsOverriding(false);
      const refreshed = await api.getFeasibility(order.id);
      setFeasibilityData(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi phê duyệt ngoại lệ");
    } finally {
      setSubmitting(false);
    }
  };

  const statusKey = feasibilityData?.status || order.feasibilityStatus || "feasible";
  const feasibility = FEASIBILITY_CONFIG[statusKey];
  const hasMissingFields = order.status === "needs_input" || (order.missingFields && order.missingFields.length > 0);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
      <div className="flex min-h-full items-center justify-center p-2 text-center sm:p-0">
        <div className="relative w-full max-w-3xl transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all border border-clay-200 my-8 flex flex-col max-h-[90vh]">
          {/* Pinned Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-clay-200 bg-white/95 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta-100 text-terracotta-600 shadow-xs">
                <FileEdit className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-clay-900">
                    {order.status === "needs_input" ? "Bổ sung thông số mẻ" : "Kiểm duyệt & Chỉnh sửa đơn"} #{order.orderCode}
                  </h3>
                  {order.priority === "urgent" && (
                    <span className="rounded bg-terracotta-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs">
                      Gấp
                    </span>
                  )}
                  {order.status === "needs_input" && (
                    <span className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white animate-pulse">
                      Thiếu thông tin
                    </span>
                  )}
                </div>
                <p className="text-xs text-clay-500">
                  Đối chiếu yêu cầu nguyên bản của khách hàng ⟷ Thông số bóc tách sản xuất
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-clay-400 hover:bg-clay-100 hover:text-clay-600 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Form and Pinned Footer */}
          <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
            {/* Scrollable Body */}
            <div className="overflow-y-auto px-6 py-4 flex-1 space-y-4">
              {/* Missing Fields Alert Banner */}
              {hasMissingFields && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs text-amber-900 animate-fade-in">
                  <div className="flex items-center gap-2 font-bold text-amber-950">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Đơn hàng thiếu một số thông số bắt buộc (Human-in-the-Loop):</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(order.missingFields && order.missingFields.length > 0 ? order.missingFields : ["quantity", "product_type"]).map((f) => (
                      <span key={f} className="rounded-md bg-white border border-amber-300 px-2.5 py-0.5 font-bold text-amber-800 shadow-2xs">
                        • {MISSING_FIELD_LABELS_VI[f] || f}
                      </span>
                    ))}
                  </div>
                  {order.warnings && order.warnings.length > 0 && (
                    <p className="mt-2 text-[11px] text-amber-700 italic border-t border-amber-200/60 pt-1.5">
                      Cảnh báo AI: {order.warnings.join(" | ")}
                    </p>
                  )}
                </div>
              )}

              {/* 1. Customer Raw Request Banner */}
              <div className="rounded-xl border border-clay-200 bg-clay-50/80 p-3.5 text-xs">
                <span className="font-bold text-clay-600 flex items-center gap-1.5">
                  ✨ Yêu cầu tự nhiên của khách hàng (AI Input Prompt):
                </span>
                <p className="mt-1.5 font-sans italic text-clay-800 text-xs sm:text-sm leading-relaxed bg-white p-3 rounded-xl border border-clay-200 shadow-xs">
                  &ldquo;{order.rawDescription}&rdquo;
                </p>
              </div>

              {/* 2. Feasibility Status Card */}
              <div className={`rounded-xl p-3.5 text-xs border ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    {statusKey === "feasible" || statusKey === "overridden" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : statusKey === "at_risk" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertOctagon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <span className="font-bold">Khả năng đáp ứng tiến độ xưởng: {feasibility.label}</span>
                      <p className="mt-0.5 leading-relaxed opacity-90">
                        {feasibilityData?.note || order.feasibilityNote || feasibility.desc}
                      </p>
                    </div>
                  </div>

                  {statusKey === "not_feasible" && !isOverriding && (
                    <button
                      type="button"
                      onClick={() => setIsOverriding(true)}
                      className="rounded-lg bg-red-700 text-white px-2.5 py-1 text-[11px] font-bold hover:bg-red-800 transition shrink-0"
                    >
                      <Lock className="h-3 w-3 inline mr-1" />
                      Duyệt vượt hạn mức
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Override Form when not_feasible */}
              {isOverriding && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs animate-fade-in space-y-2">
                  <label className="block font-bold text-red-950">
                    Lý do phê duyệt ngoại lệ (Vượt hạn mức lò/công suất xưởng):
                  </label>
                  <textarea
                    rows={2}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Ví dụ: Đã thỏa thuận tăng ca nung lò thêm vào ban đêm, cam kết phụ thu tiến độ..."
                    className="w-full rounded-lg border border-red-300 bg-white p-2 text-xs focus:border-red-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsOverriding(false)}
                      className="rounded-lg border border-red-300 px-3 py-1 text-xs text-red-800 hover:bg-red-100"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleOverride}
                      disabled={submitting}
                      className="rounded-lg bg-red-700 px-4 py-1 text-xs font-bold text-white hover:bg-red-800"
                    >
                      Xác nhận ngoại lệ
                    </button>
                  </div>
                </div>
              )}

              {/* 4. Edit Fields Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Product Type */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Loại sản phẩm</label>
                  <select
                    value={productType}
                    onChange={(e) => setProductType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  >
                    {Object.entries(PRODUCT_TYPES_VI).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label} ({val})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quantity */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Số lượng (sản phẩm)</label>
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                    required
                  />
                </div>

                {/* Glaze Type */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Loại men</label>
                  <input
                    type="text"
                    value={glazeType}
                    onChange={(e) => setGlazeType(e.target.value)}
                    placeholder="Ví dụ: men lam, men rạn, men ngọc..."
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  />
                </div>

                {/* Firing Temp */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Nhiệt độ nung (°C)</label>
                  <input
                    type="number"
                    min="800"
                    max="1400"
                    value={firingTemp}
                    onChange={(e) => setFiringTemp(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                    required
                  />
                </div>

                {/* Height Cm */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Chiều cao (cm - tùy chọn)</label>
                  <input
                    type="number"
                    min="0"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value ? Number(e.target.value) : "")}
                    placeholder="Ví dụ: 35"
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  />
                </div>

                {/* Deadline Days */}
                <div>
                  <label className="block text-xs font-bold text-clay-700">Hạn hoàn thành (ngày)</label>
                  <input
                    type="number"
                    min="1"
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(e.target.value ? Number(e.target.value) : "")}
                    placeholder="Ví dụ: 15"
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Pattern and Priority */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-clay-700">Họa tiết / Hoa văn trang trí</label>
                  <input
                    type="text"
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    placeholder="Ví dụ: hoa sen, rồng phượng, chữ Phúc Lộc Thọ..."
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-clay-700">Độ ưu tiên</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as "normal" | "urgent")}
                    className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  >
                    <option value="normal">Bình thường</option>
                    <option value="urgent">GẤP (Ưu tiên vào lò trước)</option>
                  </select>
                </div>
              </div>

              {/* Manager Note */}
              <div>
                <label className="block text-xs font-bold text-clay-700">Ghi chú của Quản lý / Điều phối:</label>
                <input
                  type="text"
                  value={managerNote}
                  onChange={(e) => setManagerNote(e.target.value)}
                  placeholder="Nhập ghi chú cho thợ xưởng trước khi bắt đầu..."
                  className="mt-1 w-full rounded-xl border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                />
              </div>

              {/* Rejecting Sub-form */}
              {isRejecting && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs animate-fade-in space-y-2">
                  <label className="block font-bold text-red-950">Lý do từ chối đơn hàng:</label>
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Ví dụ: Không đủ nguyên liệu đất sét đặc thù, nhiệt độ lò vượt giới hạn an toàn..."
                    className="w-full rounded-lg border border-red-300 bg-white p-2 text-xs focus:border-red-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsRejecting(false)}
                      className="rounded-lg border border-red-300 px-3 py-1.5 text-xs text-red-800 hover:bg-red-100"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      disabled={submitting}
                      className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                    >
                      Xác nhận từ chối đơn
                    </button>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {error && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                  {error}
                </div>
              )}
            </div>

            {/* Pinned Footer */}
            {!isRejecting && (
              <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-clay-200 bg-white/95 px-6 py-3.5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setIsRejecting(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 transition"
                >
                  <Ban className="h-4 w-4" />
                  <span>Từ chối đơn</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl border border-clay-300 px-4 py-2 text-xs font-semibold text-clay-700 hover:bg-clay-50 disabled:opacity-50 transition"
                  >
                    Lưu thay đổi
                  </button>

                  {(order.status === "ready_for_review" || order.status === "needs_input" || order.status === "needs_review") && (
                    <button
                      type="button"
                      disabled={submitting || statusKey === "not_feasible"}
                      onClick={handleApprove}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-terracotta-500 to-terracotta-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-terracotta-600 hover:to-terracotta-700 disabled:opacity-50 transition"
                      title={statusKey === "not_feasible" ? "Cần phê duyệt vượt hạn mức trước" : "Duyệt đơn và chuyển vào sản xuất"}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Duyệt vào sản xuất</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
