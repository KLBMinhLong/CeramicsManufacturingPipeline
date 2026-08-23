import { useState } from "react";
import {
  X,
  ClipboardCheck,
  RotateCcw,
  Trash2,
  AlertOctagon,
  CheckCircle2,
  Layers,
} from "lucide-react";
import { api, type Order, type StageCode } from "../lib/api";
import { getProductTypeVi, STAGE_NAMES_VI } from "../lib/constants";

interface QcDecisionModalProps {
  order: Order | null;
  onClose: () => void;
  onSuccess: (feedbackMessage: { text: string; critical: boolean }) => void;
}

export default function QcDecisionModal({
  order,
  onClose,
  onSuccess,
}: QcDecisionModalProps) {
  if (!order) return null;

  const [defectCount, setDefectCount] = useState<number>(0);
  const [actionType, setActionType] = useState<"pass" | "rework" | "scrap">("pass");
  const [reworkStage, setReworkStage] = useState<StageCode>("glazing");
  const [actionReason, setActionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defectRate = order.quantity > 0 ? defectCount / order.quantity : 0;
  const isCritical = defectRate > 0.1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);

      // 1. Luôn ghi nhận kết quả QC vào hệ thống
      const alertRes = await api.submitQc(order.id, defectCount);

      // 2. Nếu có lỗi vượt ngưỡng và chọn Rework hoặc Scrap
      if (isCritical) {
        if (actionType === "rework") {
          await api.reworkOrder(
            order.id,
            defectCount,
            reworkStage,
            actionReason.trim() || `Lỗi QC ${defectCount} sản phẩm (${(defectRate * 100).toFixed(0)}%)`
          );
          onSuccess({
            text: `Đã kích hoạt LÀM LẠI ${defectCount} sản phẩm về công đoạn "${STAGE_NAMES_VI[reworkStage]}". Đã gửi thông báo Telegram.`,
            critical: true,
          });
          onClose();
          return;
        } else if (actionType === "scrap") {
          await api.scrapOrder(
            order.id,
            defectCount,
            actionReason.trim() || `Hủy ${defectCount} phế phẩm nứt men/biến dạng sau nung`
          );
          onSuccess({
            text: `Đã ghi nhận HỦY ${defectCount} phế phẩm. Hoàn tất mẻ gốm với ${order.quantity - defectCount} sản phẩm đạt chuẩn.`,
            critical: true,
          });
          onClose();
          return;
        }
      }

      onSuccess({
        text: isCritical
          ? `CẢNH BÁO QC: Đã phát hiện ${defectCount}/${order.quantity} lỗi (${(defectRate * 100).toFixed(0)}% > 10%). Đã báo động Telegram!`
          : `ĐÃ GHI NHẬN QC: ${defectCount}/${order.quantity} sản phẩm lỗi (tỷ lệ an toàn ${(defectRate * 100).toFixed(1)}%).`,
        critical: isCritical,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi xử lý QC");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in overflow-y-auto">
      <div className="my-8 w-full max-w-lg rounded-2xl border border-clay-200 bg-white p-6 shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-clay-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-clay-900">
                Kiểm định QC & Đóng gói mẻ #{order.orderCode}
              </h3>
              <p className="text-xs text-clay-500">
                {order.quantity} {getProductTypeVi(order.productType)} (Men: {order.glazeType})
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

        {/* Input defect form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-clay-700">
              Số lượng sản phẩm phát hiện lỗi sau khi nung:
            </label>
            <input
              type="number"
              min="0"
              max={order.quantity}
              value={defectCount}
              onChange={(e) => {
                const val = Math.max(0, parseInt(e.target.value) || 0);
                setDefectCount(val);
                if (val / order.quantity > 0.1) {
                  setActionType("rework");
                } else {
                  setActionType("pass");
                }
              }}
              className="mt-1.5 w-full rounded-xl border border-clay-300 px-3.5 py-2.5 text-sm font-semibold focus:border-terracotta-500 focus:outline-none"
              autoFocus
              required
            />

            {/* Live defect rate meter */}
            <div className="mt-2 flex items-center justify-between rounded-xl bg-clay-50 p-3 border border-clay-200 text-xs">
              <span className="text-clay-600 font-medium">Tỷ lệ lỗi ước tính:</span>
              <div className="flex items-center gap-2">
                <span className={`text-sm font-bold ${isCritical ? "text-red-700" : "text-emerald-700"}`}>
                  {(defectRate * 100).toFixed(1)}% ({defectCount}/{order.quantity})
                </span>
                {isCritical ? (
                  <span className="rounded bg-red-100 text-red-800 px-2 py-0.5 text-[10px] font-bold">
                    VƯỢT NGƯỠNG 10%
                  </span>
                ) : (
                  <span className="rounded bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                    ĐẠT CHUẨN AN TOÀN
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Rework or Scrap Workflow when critical defect occurs */}
          {isCritical && (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-red-900">
                <AlertOctagon className="h-4 w-4 text-red-600 shrink-0" />
                <span>Quy trình xử lý phế phẩm & lỗi vượt ngưỡng (MES Workflow):</span>
              </div>

              {/* Radio options */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setActionType("rework")}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 font-semibold transition ${
                    actionType === "rework"
                      ? "border-terracotta-500 bg-white text-terracotta-700 shadow-sm ring-2 ring-terracotta-500/20"
                      : "border-clay-200 bg-clay-50/50 text-clay-700 hover:bg-white"
                  }`}
                >
                  <RotateCcw className="h-4 w-4 text-terracotta-600" />
                  <span>1. Làm lại (Rework)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActionType("scrap")}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 font-semibold transition ${
                    actionType === "scrap"
                      ? "border-red-500 bg-white text-red-700 shadow-sm ring-2 ring-red-500/20"
                      : "border-clay-200 bg-clay-50/50 text-clay-700 hover:bg-white"
                  }`}
                >
                  <Trash2 className="h-4 w-4 text-red-600" />
                  <span>2. Hủy phế phẩm (Scrap)</span>
                </button>
              </div>

              {/* Rework stage selector */}
              {actionType === "rework" && (
                <div className="space-y-2 pt-1">
                  <label className="block text-xs font-bold text-clay-800">
                    Chọn công đoạn quay lại làm lại:
                  </label>
                  <select
                    value={reworkStage}
                    onChange={(e) => setReworkStage(e.target.value as StageCode)}
                    className="w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs font-medium focus:border-terracotta-500 focus:outline-none"
                  >
                    <option value="glazing">Tráng men (Lỗi nứt men, men không đều)</option>
                    <option value="firing">Nung lò lại (Nung dặm nhiệt độ)</option>
                    <option value="decorating">Vẽ họa tiết lại (Lỗi lem màu vẽ)</option>
                    <option value="forming">Tạo hình mộc lại (Lỗi vỡ, nứt mộc)</option>
                  </select>
                </div>
              )}

              {/* Reason input */}
              <div>
                <label className="block text-xs font-bold text-clay-800">
                  Lý do {actionType === "rework" ? "làm lại" : "hủy bỏ"}:
                </label>
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder={
                    actionType === "rework"
                      ? "Ví dụ: Lỗi rạn men nhẹ, cần cạo men và phủ men lam nung lại..."
                      : "Ví dụ: Biến dạng xương gốm nghiêm trọng, không thể tái sử dụng..."
                  }
                  className="mt-1 w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-clay-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-clay-300 px-4 py-2 text-xs font-medium text-clay-700 hover:bg-clay-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-terracotta-500 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-terracotta-600 disabled:opacity-50 transition"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? "Đang lưu & phát thông báo…"
                  : isCritical
                    ? actionType === "rework"
                      ? "Xác nhận & Điều phối Làm lại"
                      : "Xác nhận Hủy phế phẩm"
                    : "Xác nhận ghi nhận QC"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
