import { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Sparkles,
  Flame,
  Scale,
  Clock,
  Palette,
  Ruler,
  FileEdit,
  ShieldCheck,
  Ban,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { api, type Order, type FeasibilityAnalysis } from "../lib/api";
import {
  FEASIBILITY_CONFIG,
  getProductTypeVi,
  PRODUCT_TYPES_VI,
  STAGE_NAMES_VI,
  MISSING_FIELD_LABELS_VI,
} from "../lib/constants";

interface ReviewAndEditModalProps {
  order: Order | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ReviewAndEditModal({
  order,
  onClose,
  onSuccess,
}: ReviewAndEditModalProps) {
  if (!order) return null;

  const [productType, setProductType] = useState(order.productType || "vase");
  const [quantity, setQuantity] = useState(order.quantity || 100);
  const [glazeType, setGlazeType] = useState(order.glazeType || "men lam");
  const [firingTempCelsius, setFiringTempCelsius] = useState(order.firingTempCelsius || 1280);
  const [heightCm, setHeightCm] = useState<number | null>(order.heightCm || null);
  const [pattern, setPattern] = useState(order.pattern || "");
  const [deadlineDays, setDeadlineDays] = useState<number | null>(order.deadlineDays || null);
  const [priority, setPriority] = useState<"normal" | "urgent">(order.priority || "normal");
  const [editNote, setEditNote] = useState("");

  const [managerNote, setManagerNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  const [isRejecting, setIsRejecting] = useState(false);
  const [isOverriding, setIsOverriding] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [feasibilityData, setFeasibilityData] = useState<FeasibilityAnalysis | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch real-time feasibility analysis from backend
  useEffect(() => {
    if (order?.id) {
      api.getFeasibility(order.id)
        .then((data) => setFeasibilityData(data))
        .catch(() => {});
    }
  }, [order?.id]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);
      await api.fillMissing(order.id, {
        productType,
        quantity: Number(quantity),
        glazeType,
        firingTempCelsius: Number(firingTempCelsius),
        heightCm: heightCm ? Number(heightCm) : null,
        pattern: pattern.trim() || null,
        deadlineDays: deadlineDays ? Number(deadlineDays) : null,
        priority,
        note: editNote.trim() || (order.status === "needs_input" ? "Đã bổ sung các thông số còn thiếu" : "Đã chỉnh sửa thông số đơn hàng"),
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi lưu thông số");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    try {
      setSubmitting(true);
      setError(null);
      await api.approveOrder(order.id, managerNote.trim() || "Quản lý đồng ý sản xuất");
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi phê duyệt");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setError("Vui lòng nhập lý do từ chối đơn hàng");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.rejectOrder(order.id, rejectReason.trim());
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi từ chối");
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
      // Refresh feasibility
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-clay-200 bg-white p-6 shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-clay-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta-100 text-terracotta-600">
              <FileEdit className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-clay-900">
                  {order.status === "needs_input" ? "Bổ sung thông số mẻ" : "Kiểm duyệt & Chỉnh sửa đơn"} #{order.orderCode}
                </h3>
                {order.priority === "urgent" && (
                  <span className="rounded bg-terracotta-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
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
            className="rounded-full p-1 text-clay-400 hover:bg-clay-100 hover:text-clay-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Missing Fields Alert Banner (Human-in-the-loop) */}
        {hasMissingFields && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs text-amber-900 animate-fade-in">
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
        <div className="mt-4 rounded-xl border border-clay-200 bg-clay-50/80 p-3.5 text-xs">
          <span className="font-bold text-clay-600 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-terracotta-500" />
            Yêu cầu tự nhiên của khách hàng (AI Input Prompt):
          </span>
          <p className="mt-1 text-sm font-medium italic text-clay-800">
            &ldquo;{order.rawDescription}&rdquo;
          </p>
        </div>

        {/* 2. Feasibility Assessment Pill & Breakdown */}
        {feasibility && (
          <div
            className={`mt-4 rounded-xl p-3.5 border ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}
          >
            <div className="flex items-start gap-3">
              {statusKey === "feasible" || statusKey === "overridden" ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
              ) : statusKey === "at_risk" ? (
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              ) : (
                <AlertOctagon className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              )}
              <div className="flex-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">
                    Khả năng đáp ứng tiến độ xưởng: {feasibility.label}
                  </span>
                  <div className="flex items-center gap-2">
                    {statusKey === "not_feasible" && (
                      <button
                        type="button"
                        onClick={() => setIsOverriding(!isOverriding)}
                        className="rounded bg-red-700 text-white px-2.5 py-1 text-[10px] font-bold hover:bg-red-800 transition shadow-xs"
                      >
                        Duyệt vượt hạn mức
                      </button>
                    )}
                    {feasibilityData?.stageBreakdown && (
                      <button
                        type="button"
                        onClick={() => setShowBreakdown(!showBreakdown)}
                        className="inline-flex items-center gap-1 font-bold underline text-[11px] hover:opacity-80"
                      >
                        <span>Chi tiết công suất</span>
                        {showBreakdown ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1 leading-relaxed">{feasibilityData?.note || order.feasibilityNote || feasibility.desc}</p>
              </div>
            </div>

            {/* Stage Capacity Breakdown table (if expanded) */}
            {showBreakdown && feasibilityData?.stageBreakdown && (
              <div className="mt-3 border-t border-clay-200/60 pt-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  {Object.entries(feasibilityData.stageBreakdown).map(([stg, info]) => (
                    <div key={stg} className="rounded-lg bg-white/80 p-2 border border-clay-200/50">
                      <span className="font-bold text-clay-800">{STAGE_NAMES_VI[stg as any] || stg}</span>
                      <p className="text-clay-500 mt-0.5">Cần: <strong className="text-clay-800">{info.daysRequired} ngày</strong></p>
                      <p className="text-[10px] text-clay-400">Đang chạy: {info.committedQuantity} cái (Định mức: {info.capacityPerDay}/ngày)</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Override Form (if opened) */}
        {isOverriding && (
          <form onSubmit={handleOverride} className="mt-3 rounded-xl border border-purple-200 bg-purple-50 p-4 space-y-3 animate-fade-in">
            <span className="text-xs font-bold text-purple-900">
              Nhập lý do cho phép sản xuất dù đơn hàng báo quá tải (Override Reason):
            </span>
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Ví dụ: Khách VIP, xưởng tăng ca làm đêm hoặc thuê thêm thợ tạo hình..."
              className="w-full rounded-lg border border-purple-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-400"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsOverriding(false)}
                className="rounded-lg border border-purple-300 px-3 py-1.5 text-xs text-purple-800 hover:bg-purple-100"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-purple-800"
              >
                Xác nhận ngoại lệ
              </button>
            </div>
          </form>
        )}

        {/* 4. Main Edit Form */}
        <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Product Type */}
            <div>
              <label className="block text-xs font-bold text-clay-700">Loại sản phẩm</label>
              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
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
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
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
                placeholder="Ví dụ: men lam, men ngọc, da lươn..."
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                required
              />
            </div>

            {/* Firing Temp */}
            <div>
              <label className="block text-xs font-bold text-clay-700">Nhiệt độ nung (°C)</label>
              <input
                type="number"
                min="800"
                max="1400"
                value={firingTempCelsius}
                onChange={(e) => setFiringTempCelsius(parseInt(e.target.value) || 1200)}
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                required
              />
            </div>

            {/* Height (cm) */}
            <div>
              <label className="block text-xs font-bold text-clay-700">Chiều cao (cm - tùy chọn)</label>
              <input
                type="number"
                min="1"
                max="200"
                value={heightCm ?? ""}
                onChange={(e) => setHeightCm(e.target.value ? parseFloat(e.target.value) : null)}
                placeholder="Ví dụ: 35"
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
              />
            </div>

            {/* Deadline (days) */}
            <div>
              <label className="block text-xs font-bold text-clay-700">Hạn hoàn thành (ngày)</label>
              <input
                type="number"
                min="1"
                max="180"
                value={deadlineDays ?? ""}
                onChange={(e) => setDeadlineDays(e.target.value ? parseInt(e.target.value) : null)}
                placeholder="Ví dụ: 10"
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
              />
            </div>

            {/* Pattern */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-clay-700">Họa tiết / Hoa văn trang trí</label>
              <input
                type="text"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="Ví dụ: hoa sen men lam, chim hạc, vẽ hoa cúc..."
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
              />
            </div>

            {/* Priority */}
            <div>
              <label className="block text-xs font-bold text-clay-700">Độ ưu tiên</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
              >
                <option value="normal">Bình thường</option>
                <option value="urgent">GẤP (Ưu tiên sản xuất)</option>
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
              className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
            />
          </div>

          {/* Error banner */}
          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Reject Dialog Box */}
          {isRejecting ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
              <span className="text-xs font-bold text-red-900">
                Nhập lý do từ chối đơn hàng này:
              </span>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ví dụ: Xưởng không nhận men này, hoặc lịch lò đã kín 1 tháng tới..."
                className="w-full rounded-lg border border-red-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-red-400"
                required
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
          ) : (
            /* Action Buttons */
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-clay-200 pt-4">
              <button
                type="button"
                onClick={() => setIsRejecting(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <Ban className="h-4 w-4" />
                <span>Từ chối đơn</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg border border-clay-300 px-4 py-2 text-xs font-semibold text-clay-700 hover:bg-clay-50 disabled:opacity-50"
                >
                  Lưu thay đổi
                </button>

                {(order.status === "ready_for_review" || order.status === "needs_input" || order.status === "needs_review") && (
                  <button
                    type="button"
                    disabled={submitting || statusKey === "not_feasible"}
                    onClick={handleApprove}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-terracotta-500 to-terracotta-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-terracotta-600 hover:to-terracotta-700 disabled:opacity-50"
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
  );
}
