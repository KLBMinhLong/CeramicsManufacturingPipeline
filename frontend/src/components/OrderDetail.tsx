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
  Box,
  Clock,
  Palette,
  Ruler,
  History,
  Bell,
  Sparkles,
  Check,
} from "lucide-react";
import { STAGES, api, type OrderDetail, type StageCode } from "../lib/api";

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
}

function getStageIndex(code: StageCode): number {
  return STAGES.findIndex((s) => s.code === code);
}

/** Relative time label in Vietnamese */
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
  const [actionLoading, setActionLoading] = useState(false);
  const [qcCount, setQcCount] = useState<number>(0);
  const [qcMessage, setQcMessage] = useState<{ text: string; critical: boolean } | null>(null);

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

  const handleAdvance = async () => {
    if (!order) return;
    const next = getNextStage(order.currentStage);
    if (!next) return;
    try {
      setActionLoading(true);
      await api.advanceStage(order.id, next);
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Không thể chuyển công đoạn");
    } finally {
      setActionLoading(false);
    }
  };

  const handleQcSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    try {
      setActionLoading(true);
      setQcMessage(null);
      const alertRes = await api.submitQc(order.id, Number(qcCount));
      if (alertRes && alertRes.severity === "critical") {
        setQcMessage({
          text: `Đã ghi nhận ${alertRes.defectCount} sản phẩm lỗi (${((alertRes.defectRate ?? 0) * 100).toFixed(0)}%) — Đã phát cảnh báo khẩn cấp Telegram!`,
          critical: true,
        });
      } else {
        setQcMessage({
          text: `Đã ghi nhận ${qcCount} sản phẩm lỗi (dưới ngưỡng 10%). Đã thông báo Telegram.`,
          critical: false,
        });
      }
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Lỗi ghi nhận QC");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Bạn có chắc chắn muốn xóa đơn hàng này? (Xóa mềm)")) return;
    try {
      setActionLoading(true);
      await api.deleteOrder(id);
      window.location.href = "/";
    } catch (err) {
      alert(err instanceof Error ? err.message : "Không thể xóa đơn hàng");
      setActionLoading(false);
    }
  };

  // ---------------------
  // Loading / Error states
  // ---------------------
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded bg-clay-200" />
        <div className="h-32 rounded-xl bg-clay-100" />
        <div className="h-16 rounded-xl bg-clay-100" />
        <div className="grid grid-cols-2 gap-6">
          <div className="h-48 rounded-xl bg-clay-100" />
          <div className="h-48 rounded-xl bg-clay-100" />
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700 shadow-sm">
        <p className="font-medium">Lỗi: {error ?? "Không tìm thấy đơn hàng"}</p>
        <a href="/" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-terracotta-500 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại bảng Kanban</span>
        </a>
      </div>
    );
  }

  const nextStage = getNextStage(order.currentStage);
  const currentStageIdx = getStageIndex(order.currentStage);

  return (
    <div className="space-y-6">
      {/* Top navigation & action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <a href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta-500 transition hover:text-terracotta-600">
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại bảng Kanban</span>
        </a>
        <div className="flex items-center gap-2">
          {nextStage && order.status === "active" && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleAdvance}
              className="inline-flex items-center gap-1.5 rounded-lg bg-terracotta-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-terracotta-600 disabled:opacity-50"
            >
              <span>Chuyển sang: {STAGES.find((s) => s.code === nextStage)?.label}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            disabled={actionLoading}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            <span>Xóa đơn</span>
          </button>
        </div>
      </div>

      {/* Main Details Card */}
      <div className="overflow-hidden rounded-xl border border-clay-200 bg-white shadow-sm">
        <div className="border-b border-clay-200 bg-clay-50/70 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-clay-800">#{order.orderCode}</h1>
              {order.priority === "urgent" && (
                <span className="rounded-full bg-terracotta-500 px-2.5 py-0.5 text-xs font-semibold text-white animate-pulse">
                  Ưu tiên GẤP
                </span>
              )}
              {order.status === "needs_review" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Cần kiểm tra lại (AI)
                </span>
              ) : order.status === "completed" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Đã hoàn thành
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Hoạt động
                </span>
              )}
            </div>
            <div className="text-right text-xs text-clay-500">
              Tạo lúc: {new Date(order.createdAt).toLocaleString("vi-VN")}
            </div>
          </div>
          <p className="mt-2 text-xs italic text-clay-600">
            &ldquo;{order.rawDescription}&rdquo;
          </p>
        </div>

        {/* ─── Stage Progress Bar ─── */}
        <div className="border-b border-clay-200 px-6 py-5">
          <div className="flex items-center gap-1">
            {STAGES.map((stage, idx) => {
              const isDone = idx < currentStageIdx;
              const isCurrent = idx === currentStageIdx;
              const isFuture = idx > currentStageIdx;

              return (
                <div key={stage.code} className="flex flex-1 items-center">
                  {/* Step circle + label */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 ${
                        isDone
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : isCurrent
                            ? "border-terracotta-500 bg-terracotta-500 text-white ring-4 ring-terracotta-500/20"
                            : "border-clay-300 bg-white text-clay-400"
                      }`}
                    >
                      {isDone ? <Check className="h-4 w-4" /> : idx + 1}
                    </div>
                    <span
                      className={`max-w-[80px] text-center text-[10px] leading-tight ${
                        isDone
                          ? "font-medium text-emerald-700"
                          : isCurrent
                            ? "font-semibold text-terracotta-600"
                            : "text-clay-400"
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>

                  {/* Connector line between steps */}
                  {idx < STAGES.length - 1 && (
                    <div
                      className={`mx-1 h-0.5 flex-1 rounded transition-all duration-300 ${
                        isDone ? "bg-emerald-500" : "bg-clay-200"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Specifications Grid */}
        <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-3 lg:grid-cols-4">
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Box className="h-3 w-3" />
              Loại sản phẩm
            </span>
            <p className="mt-1 font-semibold capitalize text-clay-800">{order.productType}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3 w-3" />
              Số lượng
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.quantity} sản phẩm</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Palette className="h-3 w-3" />
              Loại men
            </span>
            <p className="mt-1 font-semibold capitalize text-clay-800">{order.glazeType}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Flame className="h-3 w-3" />
              Nhiệt độ nung
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.firingTempCelsius}°C</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Sparkles className="h-3 w-3" />
              Họa tiết
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.pattern || "Không có"}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Ruler className="h-3 w-3" />
              Chiều cao
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.heightCm ? `${order.heightCm} cm` : "—"}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3 w-3" />
              Ước tính đất sét
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.clayEstimateKg} kg</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3 transition hover:shadow-sm">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Clock className="h-3 w-3" />
              Hạn hoàn thành
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.deadlineDays ? `${order.deadlineDays} ngày` : "—"}</p>
          </div>
        </div>
      </div>

      {/* QC Defect Logging (if in qc_packaging stage) */}
      {order.currentStage === "qc_packaging" && order.status === "active" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-semibold text-clay-800">Kiểm định chất lượng và đóng gói (QC)</h2>
          </div>
          <p className="mt-1 text-xs text-clay-600">
            Ghi nhận số sản phẩm hỏng hoặc lỗi sau khi nung. Nếu tỷ lệ lỗi vượt quá 10% ({Math.ceil(order.quantity * 0.1)} cái), hệ thống sẽ gửi cảnh báo khẩn cấp đến Telegram xưởng.
          </p>
          <form onSubmit={handleQcSubmit} className="mt-4 flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-medium text-clay-700">Số lượng sản phẩm lỗi</label>
              <input
                type="number"
                min="0"
                max={order.quantity}
                value={qcCount}
                onChange={(e) => setQcCount(Math.max(0, parseInt(e.target.value) || 0))}
                className="mt-1 w-36 rounded-md border border-clay-300 px-3 py-1.5 text-sm focus:border-terracotta-500 focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
                disabled={actionLoading}
              />
              {qcCount > 0 && (
                <span className="mt-1 block text-xs text-clay-500">
                  Tỷ lệ lỗi: {((qcCount / order.quantity) * 100).toFixed(1)}%
                  {qcCount / order.quantity > 0.1 && (
                    <strong className="ml-1 text-red-600">(Vượt ngưỡng 10%!)</strong>
                  )}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-md bg-terracotta-500 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-terracotta-600 disabled:opacity-50 transition"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{actionLoading ? "Đang lưu…" : "Ghi nhận kết quả QC"}</span>
            </button>
          </form>
          {qcMessage && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-lg p-3 text-sm font-medium ${
                qcMessage.critical
                  ? "border border-red-300 bg-red-50 text-red-700"
                  : "border border-emerald-300 bg-emerald-50 text-emerald-700"
              }`}
            >
              {qcMessage.critical ? (
                <AlertOctagon className="h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{qcMessage.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Production Stage History & Alerts — side by side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Timeline */}
        <div className="rounded-xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-clay-600" />
            <h2 className="text-base font-semibold text-clay-800">Lịch sử quy trình sản xuất</h2>
          </div>
          <div className="mt-4">
            {order.stageLogs && order.stageLogs.length > 0 ? (
              <div className="relative border-l-2 border-clay-200 pl-5 space-y-5">
                {order.stageLogs.map((log, idx) => {
                  const isLatest = idx === order.stageLogs.length - 1;
                  return (
                    <div key={log.id} className="relative">
                      <div
                        className={`absolute -left-[23px] top-0.5 h-3.5 w-3.5 rounded-full border-2 transition-all ${
                          isLatest
                            ? "border-terracotta-500 bg-terracotta-500 ring-4 ring-terracotta-500/20"
                            : "border-emerald-500 bg-emerald-500"
                        }`}
                      />
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-clay-800">
                          {log.fromStage
                            ? `${STAGES.find((s) => s.code === log.fromStage)?.label ?? log.fromStage} → `
                            : "Bắt đầu: "}
                          <span className={isLatest ? "text-terracotta-600" : "text-emerald-700"}>
                            {STAGES.find((s) => s.code === log.toStage)?.label ?? log.toStage}
                          </span>
                        </p>
                        <span className="shrink-0 text-[11px] text-clay-400" title={new Date(log.createdAt).toLocaleString("vi-VN")}>
                          {timeAgo(log.createdAt)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="mt-0.5 text-xs text-clay-600 italic">{log.note}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <History className="mb-2 h-8 w-8 text-clay-300" />
                <p className="text-sm text-clay-400">Chưa có lịch sử chuyển công đoạn.</p>
                <p className="text-xs text-clay-400">Đơn hàng đang ở công đoạn đầu tiên.</p>
              </div>
            )}
          </div>
        </div>

        {/* Alerts feed */}
        <div className="rounded-xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-clay-600" />
            <h2 className="text-base font-semibold text-clay-800">Cảnh báo và ghi nhận QC</h2>
            {order.alerts && order.alerts.filter((a) => a.severity === "critical").length > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                {order.alerts.filter((a) => a.severity === "critical").length} nghiêm trọng
              </span>
            )}
          </div>
          <div className="mt-4 space-y-3">
            {order.alerts && order.alerts.length > 0 ? (
              order.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-lg border p-3 text-sm transition hover:shadow-sm ${
                    al.severity === "critical"
                      ? "border-red-200 bg-red-50 text-red-900"
                      : "border-clay-200 bg-clay-50 text-clay-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {al.severity === "critical" ? (
                        <>
                          <AlertOctagon className="h-4 w-4 text-red-600" />
                          <span>Cảnh báo nghiêm trọng</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-clay-600" />
                          <span>Thông tin QC</span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] opacity-75" title={new Date(al.createdAt).toLocaleString("vi-VN")}>
                      {timeAgo(al.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-clay-700">{al.message}</p>
                  {al.defectCount != null && al.defectRate != null && (
                    <div className="mt-2 flex items-center gap-3 text-xs">
                      <span className="rounded bg-clay-100 px-1.5 py-0.5 font-medium text-clay-700">
                        {al.defectCount}/{order.quantity} lỗi
                      </span>
                      <span className={`rounded px-1.5 py-0.5 font-bold ${
                        al.defectRate > 0.1
                          ? "bg-red-100 text-red-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}>
                        {(al.defectRate * 100).toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Bell className="mb-2 h-8 w-8 text-clay-300" />
                <p className="text-sm text-clay-400">Chưa có cảnh báo nào cho mẻ này.</p>
                <p className="text-xs text-clay-400">Cảnh báo sẽ xuất hiện khi ghi nhận QC.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
