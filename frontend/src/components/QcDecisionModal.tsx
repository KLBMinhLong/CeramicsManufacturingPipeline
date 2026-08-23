import { useEffect, useState } from "react";
import {
  X,
  ClipboardCheck,
  PackageCheck,
  RotateCcw,
  Trash2,
  AlertOctagon,
  Palette,
  Droplets,
  Flame,
  Sparkles,
} from "lucide-react";
import { api, type Order, type StageCode } from "../lib/api";
import { getProductTypeVi, getGlazeTypeVi, STAGE_NAMES_VI } from "../lib/constants";

interface QcDecisionModalProps {
  order: Order | null;
  onClose: () => void;
  onSuccess: (feedbackMessage: { text: string; message: string; critical: boolean }) => void;
}

const REWORK_STAGES: { code: StageCode; label: string; desc: string; icon: typeof Droplets }[] = [
  {
    code: "glazing",
    label: "Tráng men",
    desc: "Lỗi rạn men, men không đều, men thiếu bóng",
    icon: Droplets,
  },
  {
    code: "firing",
    label: "Nung lò lại",
    desc: "Nung dặm bổ sung, gia nhiệt khử tạp chất",
    icon: Flame,
  },
  {
    code: "decorating",
    label: "Vẽ họa tiết",
    desc: "Họa tiết lem hoặc vẽ chưa hoàn thiện",
    icon: Palette,
  },
  {
    code: "forming",
    label: "Tạo hình mộc",
    desc: "Khuyết tật kết cấu xương gốm, méo vẹo nghiêm trọng",
    icon: Sparkles,
  },
];

export default function QcDecisionModal({
  order,
  onClose,
  onSuccess,
}: QcDecisionModalProps) {
  if (!order) return null;

  const [defectCount, setDefectCount] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Decision branch state when critical (>10%)
  const [criticalAction, setCriticalAction] = useState<"rework" | "scrap">("rework");
  const [reworkStage, setReworkStage] = useState<StageCode>("glazing");
  const [reworkQuantity, setReworkQuantity] = useState<number>(1);
  const [reworkReason, setReworkReason] = useState("");
  const [scrapQuantity, setScrapQuantity] = useState<number>(1);
  const [scrapReason, setScrapReason] = useState("");

  const defectRate = order.quantity > 0 ? defectCount / order.quantity : 0;
  const isCritical = defectRate > 0.1; // >10% is critical
  const passedQuantity = Math.max(0, order.quantity - defectCount);

  // Auto-update rework & scrap default quantities when defectCount changes
  useEffect(() => {
    if (defectCount > 0) {
      setReworkQuantity(defectCount);
      setScrapQuantity(defectCount);
    }
  }, [defectCount]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (defectCount < 0 || defectCount > order!.quantity) {
      setError(`Số lượng lỗi phải từ 0 đến ${order!.quantity}`);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (!isCritical) {
        // Safe path: Record QC pass -> automatically completes order & moves to Archive
        await api.recordQcResult(order!.id, defectCount);
        const msg = `Đã ghi nhận QC đạt chuẩn cho mẻ #${order!.orderCode}: ${passedQuantity}/${order!.quantity} sản phẩm đạt chuẩn (${defectCount} lỗi). Hoàn tất xuất xưởng & chuyển vào Lưu trữ!`;
        onSuccess({
          text: msg,
          message: msg,
          critical: false,
        });
        onClose();
        return;
      }

      // Critical path: Require decision (rework or scrap)
      if (criticalAction === "rework") {
        const reason = reworkReason.trim() || `Lỗi QC ${defectCount} sản phẩm (${(defectRate * 100).toFixed(0)}%)`;
        await api.reworkOrder(order!.id, {
          targetStage: reworkStage,
          quantity: reworkQuantity,
          reason,
        });
        const msg = `Đã điều phối làm lại ${reworkQuantity} sản phẩm về công đoạn "${STAGE_NAMES_VI[reworkStage]}" do: ${reason}`;
        onSuccess({
          text: msg,
          message: msg,
          critical: true,
        });
        onClose();
      } else if (criticalAction === "scrap") {
        const reason = scrapReason.trim() || `Hủy ${scrapQuantity} phế phẩm nứt men/biến dạng sau nung`;
        await api.scrapOrder(order!.id, {
          scrapQuantity,
          reason,
        });
        const msg = `Đã ghi nhận hủy ${scrapQuantity} phế phẩm (${reason}). Mẻ gốm hoàn tất với ${order!.quantity - scrapQuantity} sản phẩm đạt chuẩn.`;
        onSuccess({
          text: msg,
          message: msg,
          critical: true,
        });
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi ghi nhận QC");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
      <div className="flex min-h-full items-center justify-center p-2 text-center sm:p-0">
        <div className="relative w-full max-w-xl transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all border border-clay-200 my-8">
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-clay-100 bg-white/95 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800 shadow-xs">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-clay-900">
                  Kiểm định QC & Đóng gói mẻ #{order.orderCode}
                </h3>
                <p className="text-xs text-clay-500">
                  {order.quantity} {getProductTypeVi(order.productType)} (Men: {getGlazeTypeVi(order.glazeType)})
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

          {/* Form Content */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-clay-700">
                Số lượng sản phẩm phát hiện lỗi sau khi nung (Defect Count):
              </label>
              <input
                type="number"
                min="0"
                max={order.quantity}
                value={defectCount}
                onChange={(e) => setDefectCount(Math.max(0, parseInt(e.target.value) || 0))}
                className="mt-1.5 w-full rounded-xl border border-clay-300 px-3.5 py-2.5 text-sm font-semibold focus:border-terracotta-500 focus:outline-none"
                autoFocus
                required
              />

              {/* Live defect rate meter */}
              <div className="mt-2.5 flex items-center justify-between rounded-xl bg-clay-50 p-3 border border-clay-200 text-xs">
                <span className="text-clay-600 font-medium">Tỷ lệ lỗi thực tế:</span>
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
              <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 space-y-3.5 animate-fade-in">
                <div className="flex items-center gap-2 text-xs font-bold text-red-900">
                  <AlertOctagon className="h-4 w-4 text-red-600 shrink-0" />
                  <span>Quy trình xử lý phế phẩm & làm lại (MES Rework / Scrap Workflow):</span>
                </div>

                {/* Radio options */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setCriticalAction("rework")}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 font-semibold transition ${
                      criticalAction === "rework"
                        ? "border-terracotta-500 bg-white text-terracotta-700 shadow-sm ring-2 ring-terracotta-500/20"
                        : "border-clay-200 bg-clay-50/50 text-clay-700 hover:bg-white"
                    }`}
                  >
                    <RotateCcw className="h-4 w-4 text-terracotta-600" />
                    <span>1. Làm lại (Rework)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCriticalAction("scrap")}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 font-semibold transition ${
                      criticalAction === "scrap"
                        ? "border-red-500 bg-white text-red-700 shadow-sm ring-2 ring-red-500/20"
                        : "border-clay-200 bg-clay-50/50 text-clay-700 hover:bg-white"
                    }`}
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                    <span>2. Hủy phế phẩm (Scrap)</span>
                  </button>
                </div>

                {/* Visual Rework stage selector */}
                {criticalAction === "rework" && (
                  <div className="space-y-2 pt-1">
                    <label className="block text-xs font-bold text-clay-800">
                      Chọn công đoạn chuyển lùi để sửa chữa / làm lại:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {REWORK_STAGES.map((stg) => {
                        const IconComp = stg.icon;
                        const isSelected = reworkStage === stg.code;

                        return (
                          <button
                            key={stg.code}
                            type="button"
                            onClick={() => setReworkStage(stg.code)}
                            className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                              isSelected
                                ? "border-terracotta-500 bg-white shadow-xs ring-2 ring-terracotta-500/20 text-clay-900"
                                : "border-clay-200 bg-white/70 hover:bg-white text-clay-700"
                            }`}
                          >
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                isSelected ? "bg-terracotta-100 text-terracotta-700" : "bg-clay-100 text-clay-500"
                              }`}
                            >
                              <IconComp className="h-3.5 w-3.5" />
                            </div>
                            <div>
                              <span className="block text-xs font-bold">{stg.label}</span>
                              <span className="block text-[10px] text-clay-500 leading-tight mt-0.5">
                                {stg.desc}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Rework Quantity */}
                    <div className="pt-1">
                      <label className="block text-xs font-bold text-clay-800">
                        Số lượng chuyển làm lại:
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={defectCount}
                        value={reworkQuantity}
                        onChange={(e) => setReworkQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="mt-1 w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
                      />
                    </div>

                    {/* Reason input */}
                    <div className="pt-1">
                      <label className="block text-xs font-bold text-clay-800">
                        Lý do làm lại:
                      </label>
                      <input
                        type="text"
                        value={reworkReason}
                        onChange={(e) => setReworkReason(e.target.value)}
                        placeholder="Ví dụ: Lỗi rạn men nhẹ, cần cạo men và phủ men lam nung lại..."
                        className="mt-1 w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Scrap workflow details */}
                {criticalAction === "scrap" && (
                  <div className="space-y-2 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-clay-800">
                        Số lượng phế phẩm hủy:
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={defectCount}
                        value={scrapQuantity}
                        onChange={(e) => setScrapQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="mt-1 w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-clay-800">
                        Lý do hủy bỏ:
                      </label>
                      <input
                        type="text"
                        value={scrapReason}
                        onChange={(e) => setScrapReason(e.target.value)}
                        placeholder="Ví dụ: Biến dạng xương gốm nghiêm trọng, không thể tái sử dụng..."
                        className="mt-1 w-full rounded-lg border border-clay-300 bg-white px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                {error}
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-clay-100">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-clay-300 px-4 py-2 text-xs font-medium text-clay-700 hover:bg-clay-50 transition"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
                  isCritical ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {isCritical ? <ClipboardCheck className="h-4 w-4" /> : <PackageCheck className="h-4 w-4" />}
                <span>
                  {submitting
                    ? "Đang lưu & phát thông báo…"
                    : isCritical
                      ? criticalAction === "rework"
                        ? "Xác nhận & Điều phối Làm lại"
                        : "Xác nhận Hủy phế phẩm"
                      : "Xác nhận QC Đạt & Xuất xưởng"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
