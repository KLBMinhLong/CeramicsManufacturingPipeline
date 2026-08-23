import { useState } from "react";
import { X, ArrowRight, Layers } from "lucide-react";
import { api, type Order, type StageCode } from "../lib/api";
import { getProductTypeVi, STAGE_NAMES_VI } from "../lib/constants";

interface StageConfirmModalProps {
  order: Order | null;
  nextStage: StageCode | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function StageConfirmModal({
  order,
  nextStage,
  onClose,
  onSuccess,
}: StageConfirmModalProps) {
  if (!order || !nextStage) return null;

  const [note, setNote] = useState("");
  const [actor, setActor] = useState("Thợ xưởng");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentStageLabel = STAGE_NAMES_VI[order.currentStage] || order.currentStage;
  const nextStageLabel = STAGE_NAMES_VI[nextStage] || nextStage;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);
      await api.advanceStage(order.id, nextStage, note.trim() || undefined, actor.trim() || undefined);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể chuyển công đoạn");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
      <div className="flex min-h-full items-center justify-center p-2 text-center sm:p-0">
        <div className="relative w-full max-w-md transform overflow-hidden rounded-3xl bg-white text-left p-6 shadow-2xl transition-all border border-clay-200 my-8">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-clay-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta-100 text-terracotta-600">
                <Layers className="h-4 w-4" />
              </div>
              <h3 className="text-base font-bold text-clay-900">
                Xác nhận chuyển công đoạn
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-clay-400 hover:bg-clay-100 hover:text-clay-600 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

        {/* Transition Summary Card */}
        <div className="mt-4 rounded-xl bg-clay-50 p-4 border border-clay-200/80">
          <div className="flex items-center justify-between text-xs text-clay-500 mb-2">
            <span>Mẻ gốm: <strong className="text-clay-800">#{order.orderCode}</strong></span>
            <span>{order.quantity} {getProductTypeVi(order.productType)}</span>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-white p-3 shadow-xs border border-clay-200">
            <div className="text-left">
              <span className="text-[10px] uppercase font-bold text-clay-400">Hiện tại:</span>
              <p className="text-xs font-bold text-clay-800">{currentStageLabel}</p>
            </div>

            <ArrowRight className="h-5 w-5 text-terracotta-500 shrink-0 mx-2" />

            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-terracotta-500">Chuyển sang:</span>
              <p className="text-xs font-bold text-terracotta-700">{nextStageLabel}</p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleConfirm} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-bold text-clay-700">Người thực hiện / Thợ phụ trách:</label>
            <input
              type="text"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              placeholder="Ví dụ: Thợ gốm Nguyễn Văn B, KCS Trần Thị C..."
              className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-clay-700">Ghi chú công đoạn (tùy chọn):</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Mộc khô đạt chuẩn, men phủ đều 2 lớp..."
              className="mt-1 w-full rounded-lg border border-clay-300 px-3 py-2 text-xs focus:border-terracotta-500 focus:outline-none"
            />
          </div>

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
              <span>{submitting ? "Đang xử lý…" : "Xác nhận chuyển bước"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  );
}
