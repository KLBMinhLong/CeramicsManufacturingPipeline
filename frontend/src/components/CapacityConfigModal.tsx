import { useState, useEffect } from "react";
import {
  X,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Save,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { api, type CapacityConfigItem, type StageCode } from "../lib/api";

interface CapacityConfigModalProps {
  onClose: () => void;
  onSuccess?: () => void;
}

export default function CapacityConfigModal({
  onClose,
  onSuccess,
}: CapacityConfigModalProps) {
  const [configs, setConfigs] = useState<CapacityConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingStage, setSavingStage] = useState<StageCode | null>(null);
  const [editValues, setEditValues] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const data = await api.getCapacityStatus();
      setConfigs(data);
      const initialEdits: Record<string, number> = {};
      data.forEach((c) => {
        initialEdits[c.stepType] = c.dailyCapacity;
      });
      setEditValues(initialEdits);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được cấu hình công suất");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigs();
  }, []);

  const handleUpdate = async (stepType: StageCode) => {
    const newVal = editValues[stepType];
    if (!newVal || newVal <= 0) {
      alert("Định mức công suất phải lớn hơn 0");
      return;
    }
    try {
      setSavingStage(stepType);
      setFeedback(null);
      setError(null);
      const updated = await api.updateCapacityConfig(stepType, Number(newVal));
      setConfigs(updated);
      setFeedback(`Đã cập nhật định mức công đoạn thành công!`);
      if (onSuccess) onSuccess();
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi cập nhật công suất");
    } finally {
      setSavingStage(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
      <div className="flex min-h-full items-center justify-center p-2 text-center sm:p-0">
        <div className="relative w-full max-w-2xl transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all border border-clay-200 my-8 flex flex-col max-h-[90vh]">
          {/* Pinned Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-clay-100 bg-white/95 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta-100 text-terracotta-700 shadow-xs">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-clay-900">
                  Định mức công suất xưởng (Capacity Settings)
                </h3>
                <p className="text-xs text-clay-500">
                  Điều chỉnh hạn mức sản xuất hàng ngày theo năng lực thực tế thợ & lò nung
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

          {/* Scrollable Body */}
          <div className="overflow-y-auto p-6 flex-1 space-y-4">
            {/* Feedback / Error */}
            {feedback && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 border border-emerald-200 animate-fade-in">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{feedback}</span>
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-800 border border-red-200">
                {error}
              </div>
            )}

            {/* Capacity List */}
            {loading ? (
              <div className="space-y-3 py-6 animate-pulse">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-clay-100" />
                ))}
              </div>
            ) : (
              <div className="space-y-3.5">
                {configs.map((cfg) => {
                  const currentEdit = editValues[cfg.stepType] ?? cfg.dailyCapacity;
                  const isChanged = currentEdit !== cfg.dailyCapacity;
                  const isSaving = savingStage === cfg.stepType;

                  return (
                    <div
                      key={cfg.stepType}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-clay-200/80 bg-clay-50/50 p-4 transition hover:bg-white hover:shadow-subtle"
                    >
                      {/* Left: Stage info & Load bar */}
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-clay-900">{cfg.label}</span>
                          <span className="text-[11px] text-clay-500">
                            Đang chạy: <strong className="text-clay-800">{cfg.committedQuantity}</strong> cái (Tải:{" "}
                            <strong
                              className={
                                cfg.utilizationPercent > 80
                                  ? "text-red-700 font-bold"
                                  : cfg.utilizationPercent > 60
                                    ? "text-amber-700 font-bold"
                                    : "text-emerald-700"
                              }
                            >
                              {cfg.utilizationPercent}%
                            </strong>
                            )
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="h-2 w-full rounded-full bg-clay-200 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              cfg.utilizationPercent > 80
                                ? "bg-red-500"
                                : cfg.utilizationPercent > 60
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(5, cfg.utilizationPercent))}%` }}
                          />
                        </div>
                      </div>

                      {/* Right: Editable Input & Save Button */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            max="2000"
                            value={currentEdit}
                            onChange={(e) =>
                              setEditValues({
                                ...editValues,
                                [cfg.stepType]: Math.max(1, parseInt(e.target.value) || 1),
                              })
                            }
                            className="w-20 rounded-xl border border-clay-300 bg-white px-2.5 py-1.5 text-xs font-bold text-clay-800 focus:border-terracotta-500 focus:outline-none"
                          />
                          <span className="text-[11px] text-clay-400">cái/ngày</span>
                        </div>

                        <button
                          type="button"
                          disabled={isSaving || !isChanged}
                          onClick={() => handleUpdate(cfg.stepType)}
                          className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold transition shadow-xs ${
                            isChanged
                              ? "bg-terracotta-500 text-white hover:bg-terracotta-600"
                              : "bg-clay-200 text-clay-400 cursor-not-allowed"
                          }`}
                        >
                          <Save className="h-3 w-3" />
                          <span>{isSaving ? "Đang lưu…" : "Lưu"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="sticky bottom-0 z-10 flex items-center justify-between border-t border-clay-100 bg-white/95 px-6 py-3.5 backdrop-blur-md">
            <button
              type="button"
              onClick={fetchConfigs}
              className="inline-flex items-center gap-1 text-xs font-medium text-clay-500 hover:text-clay-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tải lại dữ liệu</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-clay-300 px-5 py-2 text-xs font-semibold text-clay-700 hover:bg-clay-50 transition"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
