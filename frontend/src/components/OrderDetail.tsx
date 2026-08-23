import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  ClipboardCheck,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Flame,
  Scale,
  Clock,
  Palette,
  Ruler,
  Bell,
  Check,
  FileEdit,
  RotateCcw,
  UserCheck,
  X,
  Layers,
  Box,
} from "lucide-react";
import { STAGES, api, type OrderDetail, type StageCode } from "../lib/api";
import {
  FEASIBILITY_CONFIG,
  getProductTypeVi,
  getGlazeTypeVi,
  ORDER_STATUS_CONFIG,
  STAGE_NAMES_VI,
} from "../lib/constants";
import ReviewAndEditModal from "./ReviewAndEditModal";
import StageConfirmModal from "./StageConfirmModal";
import QcDecisionModal from "./QcDecisionModal";
import ProductionLogTimeline from "./ProductionLogTimeline";
import FeasibilityDetailModal from "./FeasibilityDetailModal";

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
}

function getStageIndex(code: StageCode): number {
  return STAGES.findIndex((s) => s.code === code);
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export default function OrderDetailView({ id: propId }: { id?: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isQcModalOpen, setIsQcModalOpen] = useState(false);
  const [isFeasibilityModalOpen, setIsFeasibilityModalOpen] = useState(false);
  const [qcFeedback, setQcFeedback] = useState<{ text: string; critical: boolean } | null>(null);

  const id = propId || (typeof window !== "undefined" ? window.location.pathname.split("/").filter(Boolean).pop() || "" : "");

  const fetchDetail = async () => {
    try {
      setLoading(true);
      const data = await api.getOrder(id);
      setOrder(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được thông tin đơn");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const handleDelete = async () => {
    if (!confirm("Bạn có chắc chắn muốn xóa đơn hàng này? (Xóa mềm và lưu vết)")) return;
    try {
      await api.deleteOrder(id);
      window.location.href = "/";
    } catch (err) {
      alert(err instanceof Error ? err.message : "Không thể xóa đơn hàng");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded-xl bg-clay-200" />
        <div className="h-40 rounded-2xl bg-clay-100" />
        <div className="grid grid-cols-2 gap-6">
          <div className="h-56 rounded-2xl bg-clay-100" />
          <div className="h-56 rounded-2xl bg-clay-100" />
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 shadow-sm">
        <p className="font-medium">Lỗi: {error ?? "Không tìm thấy đơn hàng"}</p>
        <a href="/" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-terracotta-500 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại bảng điều phối</span>
        </a>
      </div>
    );
  }

  const nextStage = getNextStage(order.currentStage);
  const currentStageIdx = getStageIndex(order.currentStage);
  const statusConfig = ORDER_STATUS_CONFIG[order.status] || ORDER_STATUS_CONFIG.in_production;
  const feasibility = order.feasibilityStatus ? FEASIBILITY_CONFIG[order.feasibilityStatus] : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <a href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-terracotta-600 hover:text-terracotta-700 transition">
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại bảng điều phối</span>
        </a>

        <div className="flex items-center gap-2">
          {/* Review / Edit Button */}
          <button
            type="button"
            onClick={() => setIsReviewModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clay-300 bg-white px-3.5 py-2 text-xs font-bold text-clay-700 hover:bg-clay-50 transition shadow-xs"
          >
            <FileEdit className="h-3.5 w-3.5 text-clay-500" />
            <span>Sửa / Kiểm duyệt</span>
          </button>

          {/* Advance stage button */}
          {nextStage && (order.status === "in_production" || order.status === "approved" || order.status === "active") && (
            <button
              type="button"
              onClick={() => setIsConfirmModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-terracotta-600 transition"
            >
              <span>Chuyển sang: {STAGE_NAMES_VI[nextStage]}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {/* QC Button (if at qc_packaging stage) */}
          {order.currentStage === "qc_packaging" && (
            <button
              type="button"
              onClick={() => setIsQcModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition shadow-xs"
            >
              <ClipboardCheck className="h-4 w-4 text-amber-700" />
              <span>Ghi nhận QC</span>
            </button>
          )}

          {/* Soft Delete */}
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition"
          >
            <Trash2 className="h-4 w-4" />
            <span>Xóa</span>
          </button>
        </div>
      </div>

      {/* QC feedback alert */}
      {qcFeedback && (
        <div
          className={`flex items-center justify-between rounded-2xl p-4 text-sm animate-fade-in ${
            qcFeedback.critical
              ? "border border-red-300 bg-red-50 text-red-900 shadow-sm"
              : "border border-emerald-300 bg-emerald-50 text-emerald-900 shadow-sm"
          }`}
        >
          <div className="flex items-center gap-2">
            {qcFeedback.critical ? (
              <AlertOctagon className="h-5 w-5 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            )}
            <span className="font-semibold">{qcFeedback.text}</span>
          </div>
          <button type="button" onClick={() => setQcFeedback(null)} className="text-clay-400 hover:text-clay-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Details Card */}
      <div className="overflow-hidden rounded-2xl border border-clay-200 bg-white shadow-card">
        <div className="border-b border-clay-200 bg-clay-50/70 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-clay-900">#{order.orderCode}</h1>
              {order.priority === "urgent" && (
                <span className="rounded bg-terracotta-500 px-2.5 py-0.5 text-xs font-bold uppercase text-white animate-pulse">
                  Ưu tiên GẤP
                </span>
              )}
              <span className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold border ${statusConfig.bg} ${statusConfig.border} ${statusConfig.text}`}>
                {statusConfig.label}
              </span>
            </div>
            <div className="text-right text-xs text-clay-500">
              Tạo lúc: {new Date(order.createdAt).toLocaleString("vi-VN")}
            </div>
          </div>

          <p className="mt-2 text-xs italic text-clay-600 bg-white/80 p-3 rounded-xl border border-clay-200/60">
            &ldquo;{order.rawDescription}&rdquo;
          </p>

          {/* Feasibility pill */}
          {feasibility && (
            <div className={`mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl p-3 text-xs border ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}>
              <div className="flex items-start gap-2.5">
                {order.feasibilityStatus === "feasible" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : order.feasibilityStatus === "at_risk" ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertOctagon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-bold">Đánh giá khả năng đáp ứng: {feasibility.label}</span>
                  <p className="mt-0.5 opacity-90">{order.feasibilityNote || feasibility.desc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFeasibilityModalOpen(true)}
                className="shrink-0 rounded-lg bg-white/80 hover:bg-white px-3 py-1.5 font-bold shadow-xs border border-clay-300/60 transition text-clay-800"
              >
                Xem phân tích công suất &rarr;
              </button>
            </div>
          )}
        </div>

        {/* ─── 6-Stage Visual Progress Bar (Pixel-Perfect Alignment) ─── */}
        <div className="border-b border-clay-200 bg-white px-6 py-6 overflow-x-auto">
          <div className="min-w-[620px]">
            <div className="relative">
              {/* Background Connecting Line (Centered at Y=16px from node 1 to node 6) */}
              <div className="absolute left-[8.33%] right-[8.33%] top-4 -translate-y-1/2 h-0.5 bg-clay-200 z-0" />

              {/* Completed Dynamic Progress Line */}
              <div
                className="absolute left-[8.33%] top-4 -translate-y-1/2 h-0.5 bg-emerald-500 z-0 transition-all duration-500"
                style={{
                  width: `${(Math.min(currentStageIdx, STAGES.length - 1) / (STAGES.length - 1)) * 83.34}%`,
                }}
              />

              {/* 6 Step Nodes */}
              <div className="relative z-10 grid grid-cols-6 text-center">
                {STAGES.map((stage, idx) => {
                  const isDone = idx < currentStageIdx;
                  const isCurrent = idx === currentStageIdx;

                  return (
                    <div key={stage.code} className="flex flex-col items-center">
                      {/* Circle Indicator */}
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 shadow-xs ${
                          isDone
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : isCurrent
                              ? "border-terracotta-500 bg-terracotta-500 text-white ring-4 ring-terracotta-500/20 scale-110"
                              : "border-clay-300 bg-white text-clay-400"
                        }`}
                      >
                        {isDone ? <Check className="h-4 w-4" /> : idx + 1}
                      </div>

                      {/* Step Label */}
                      <span
                        className={`mt-2.5 max-w-[95px] text-center text-xs leading-tight transition-colors ${
                          isDone
                            ? "font-bold text-emerald-800"
                            : isCurrent
                              ? "font-bold text-terracotta-700"
                              : "font-medium text-clay-500"
                        }`}
                      >
                        {stage.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Specifications Grid in Vietnamese */}
        <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-3 lg:grid-cols-4">
          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Box className="h-3.5 w-3.5" />
              Loại sản phẩm
            </span>
            <p className="mt-1 font-bold text-clay-800">{getProductTypeVi(order.productType)}</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3.5 w-3.5" />
              Số lượng
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.quantity} sản phẩm</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Palette className="h-3.5 w-3.5" />
              Loại men
            </span>
            <p className="mt-1 font-bold text-clay-800">{getGlazeTypeVi(order.glazeType)}</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Flame className="h-3.5 w-3.5" />
              Nhiệt độ nung
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.firingTempCelsius}°C</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Palette className="h-3.5 w-3.5" />
              Họa tiết
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.pattern || "Không có"}</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Ruler className="h-3.5 w-3.5" />
              Chiều cao
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.heightCm ? `${order.heightCm} cm` : "—"}</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3.5 w-3.5" />
              Ước tính đất sét
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.clayEstimateKg} kg</p>
          </div>

          <div className="rounded-xl bg-clay-50 p-3.5 border border-clay-100">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Clock className="h-3.5 w-3.5" />
              Hạn hoàn thành
            </span>
            <p className="mt-1 font-bold text-clay-800">{order.deadlineDays ? `${order.deadlineDays} ngày` : (order.priority === "urgent" ? "Gấp (chưa rõ hạn)" : "Chưa xác định")}</p>
          </div>
        </div>
      </div>

      {/* Reworks History (if any) */}
      {order.reworks && order.reworks.length > 0 && (
        <div className="rounded-2xl border border-terracotta-200 bg-terracotta-50/40 p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-terracotta-600" />
            <h2 className="text-base font-bold text-clay-800">Lịch sử điều phối Làm lại (Rework Records)</h2>
          </div>
          <div className="mt-4 space-y-3">
            {order.reworks.map((rw) => (
              <div key={rw.id} className="rounded-xl border border-terracotta-200 bg-white p-4 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-clay-800">
                  <span>
                    Làm lại {rw.quantity} sản phẩm về công đoạn &ldquo;{STAGE_NAMES_VI[rw.targetStage]}&rdquo;
                  </span>
                  <span className="text-clay-400 font-normal">{timeAgo(rw.createdAt)}</span>
                </div>
                <p className="text-clay-600">Lý do: {rw.reason}</p>
                <p className="text-[11px] text-clay-400">Điều phối bởi: {rw.createdBy}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Trail: Production Logs & Stage Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Production Logs with Filterable Timeline */}
        <div className="rounded-2xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <UserCheck className="h-5 w-5 text-clay-600" />
            <h2 className="text-base font-bold text-clay-800">Nhật ký kiểm toán sản xuất (Audit Trail)</h2>
          </div>
          <ProductionLogTimeline logs={order.productionLogs || []} />
        </div>

        {/* Alerts & QC Notes */}
        <div className="rounded-2xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-clay-600" />
            <h2 className="text-base font-bold text-clay-800">Cảnh báo và ghi nhận QC</h2>
          </div>
          <div className="mt-4 space-y-3">
            {order.alerts && order.alerts.length > 0 ? (
              order.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    al.severity === "critical"
                      ? "border-red-200 bg-red-50 text-red-900"
                      : "border-clay-200 bg-clay-50 text-clay-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold">
                      {al.severity === "critical" ? (
                        <>
                          <AlertOctagon className="h-4 w-4 text-red-600" />
                          <span>Cảnh báo nghiêm trọng</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span>Thông tin QC</span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] opacity-75">{timeAgo(al.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed">{al.message}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-clay-400 py-6 text-center">Chưa có cảnh báo nào cho mẻ này.</p>
            )}
          </div>
        </div>
      </div>

      {/* ─── MODALS ─── */}
      {isReviewModalOpen && (
        <ReviewAndEditModal
          order={order}
          onClose={() => setIsReviewModalOpen(false)}
          onSuccess={() => fetchDetail()}
        />
      )}

      {isConfirmModalOpen && nextStage && (
        <StageConfirmModal
          order={order}
          nextStage={nextStage}
          onClose={() => setIsConfirmModalOpen(false)}
          onSuccess={() => fetchDetail()}
        />
      )}

      {isQcModalOpen && (
        <QcDecisionModal
          order={order}
          onClose={() => setIsQcModalOpen(false)}
          onSuccess={(fb) => {
            setQcFeedback(fb);
            fetchDetail();
          }}
        />
      )}

      {/* Feasibility Analysis Modal */}
      {isFeasibilityModalOpen && (
        <FeasibilityDetailModal
          order={order}
          onClose={() => setIsFeasibilityModalOpen(false)}
          onSuccess={() => fetchDetail()}
        />
      )}
    </div>
  );
}
