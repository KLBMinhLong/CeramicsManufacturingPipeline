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
} from "lucide-react";
import { STAGES, api, type OrderDetail, type StageCode } from "../lib/api";

function getNextStage(current: StageCode): StageCode | null {
  const idx = STAGES.findIndex((s) => s.code === current);
  if (idx < 0 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1]!.code;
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

  if (loading) {
    return (
      <div className="rounded-xl border border-clay-200 bg-white p-8 text-center text-clay-500 shadow-sm">
        <p className="animate-pulse">Đang tải thông tin chi tiết mẻ gốm…</p>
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
  const currentStageObj = STAGES.find((s) => s.code === order.currentStage);

  return (
    <div className="space-y-6">
      {/* Top navigation & action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <a href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta-500 hover:text-terracotta-600">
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
                <span className="rounded-full bg-terracotta-500 px-2.5 py-0.5 text-xs font-semibold text-white">
                  Ưu tiên GẤP
                </span>
              )}
              {order.status === "needs_review" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Cần kiểm tra lại (AI)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Hoạt động
                </span>
              )}
            </div>
            <div className="text-right">
              <span className="text-xs text-clay-500">Công đoạn hiện tại:</span>
              <p className="font-semibold text-terracotta-600">{currentStageObj?.label ?? order.currentStage}</p>
            </div>
          </div>
          <p className="mt-2 text-xs italic text-clay-600">
            &ldquo;{order.rawDescription}&rdquo;
          </p>
        </div>

        {/* Specifications Grid */}
        <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-3 lg:grid-cols-4">
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Box className="h-3 w-3" />
              Loại sản phẩm
            </span>
            <p className="mt-1 font-semibold capitalize text-clay-800">{order.productType}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3 w-3" />
              Số lượng
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.quantity} sản phẩm</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Palette className="h-3 w-3" />
              Loại men
            </span>
            <p className="mt-1 font-semibold capitalize text-clay-800">{order.glazeType}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Flame className="h-3 w-3" />
              Nhiệt độ nung
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.firingTempCelsius}°C</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Sparkles className="h-3 w-3" />
              Họa tiết
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.pattern || "Không có"}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Ruler className="h-3 w-3" />
              Chiều cao
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.heightCm ? `${order.heightCm} cm` : "—"}</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Scale className="h-3 w-3" />
              Ước tính đất sét
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.clayEstimateKg} kg</p>
          </div>
          <div className="rounded-lg bg-clay-50 p-3">
            <span className="flex items-center gap-1 text-xs text-clay-500">
              <Clock className="h-3 w-3" />
              Hạn hoàn thành
            </span>
            <p className="mt-1 font-semibold text-clay-800">{order.deadlineDays ? `${order.deadlineDays} ngày` : "—"}</p>
          </div>
        </div>
      </div>

      {/* QC Defect Logging (if in qc_packaging stage) */}
      {order.currentStage === "qc_packaging" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-semibold text-clay-800">Kiểm định chất lượng và đóng gói (QC)</h2>
          </div>
          <p className="mt-1 text-xs text-clay-600">
            Ghi nhận số sản phẩm hỏng hoặc lỗi sau khi nung. Nếu tỷ lệ lỗi vượt quá 10% ({Math.ceil(order.quantity * 0.1)} cái), hệ thống sẽ gửi thông báo cảnh báo khẩn cấp đến Telegram xưởng.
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
                className="mt-1 w-36 rounded-md border border-clay-300 px-3 py-1.5 text-sm focus:border-terracotta-500 focus:outline-none"
                disabled={actionLoading}
              />
            </div>
            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-md bg-terracotta-500 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-terracotta-600 disabled:opacity-50"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{actionLoading ? "Đang lưu…" : "Ghi nhận kết quả QC"}</span>
            </button>
          </form>
          {qcMessage && (
            <div
              className={`mt-3 flex items-center gap-2 text-sm font-medium ${
                qcMessage.critical ? "text-red-700" : "text-emerald-700"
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

      {/* Production Stage Progress Timeline & Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-clay-600" />
            <h2 className="text-base font-semibold text-clay-800">Lịch sử quy trình 6 công đoạn</h2>
          </div>
          <div className="mt-4 space-y-4">
            {order.stageLogs && order.stageLogs.length > 0 ? (
              <div className="relative border-l-2 border-clay-200 pl-4 space-y-4">
                {order.stageLogs.map((log) => (
                  <div key={log.id} className="relative">
                    <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-terracotta-500" />
                    <p className="text-sm font-medium text-clay-800">
                      {STAGES.find((s) => s.code === log.toStage)?.label ?? log.toStage}
                    </p>
                    {log.note && <p className="text-xs text-clay-600">{log.note}</p>}
                    <span className="text-[11px] text-clay-400">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-clay-400">Chưa có lịch sử chuyển công đoạn.</p>
            )}
          </div>
        </div>

        {/* Alerts feed for this batch */}
        <div className="rounded-xl border border-clay-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-clay-600" />
            <h2 className="text-base font-semibold text-clay-800">Cảnh báo và ghi nhận QC</h2>
          </div>
          <div className="mt-4 space-y-3">
            {order.alerts && order.alerts.length > 0 ? (
              order.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-lg border p-3 text-sm ${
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
                    <span className="text-[11px] opacity-75">
                      {new Date(al.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-clay-700">{al.message}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-clay-400">Chưa có cảnh báo nào cho mẻ này.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
