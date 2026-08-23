import { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  TrendingUp,
} from "lucide-react";
import { api, type FeasibilityAnalysis, type Order } from "../lib/api";
import { FEASIBILITY_CONFIG, STAGE_NAMES_VI } from "../lib/constants";

interface FeasibilityDetailModalProps {
  order: Order | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function FeasibilityDetailModal({
  order,
  onClose,
  onSuccess,
}: FeasibilityDetailModalProps) {
  if (!order) return null;

  const [data, setData] = useState<FeasibilityAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [overrideReason, setOverrideReason] = useState("");
  const [isOverriding, setIsOverriding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api.getFeasibility(order.id)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Không tải được phân tích công suất");
      })
      .finally(() => setLoading(false));
  }, [order.id]);

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideReason.trim()) {
      alert("Vui lòng nhập lý do phê duyệt vượt hạn mức");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.overrideFeasibility(order.id, overrideReason.trim());
      if (onSuccess) onSuccess();
      setIsOverriding(false);
      const refreshed = await api.getFeasibility(order.id);
      setData(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi phê duyệt ngoại lệ");
    } finally {
      setSubmitting(false);
    }
  };

  const statusKey = data?.status || order.feasibilityStatus || "feasible";
  const feasibility = FEASIBILITY_CONFIG[statusKey];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in">
      <div className="flex min-h-full items-center justify-center p-2 text-center sm:p-0">
        <div className="relative w-full max-w-2xl transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all border border-clay-200 my-8 flex flex-col max-h-[90vh]">
          {/* Pinned Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-clay-100 bg-white/95 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta-100 text-terracotta-700 shadow-xs">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-clay-900">
                  Phân tích khả năng đáp ứng mẻ #{order.orderCode}
                </h3>
                <p className="text-xs text-clay-500">
                  Đánh giá thời gian sản xuất liên hoàn dựa trên tải công suất 6 công đoạn xưởng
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
            {/* Loading / Error */}
            {loading ? (
              <div className="space-y-4 py-8 animate-pulse">
                <div className="h-20 rounded-xl bg-clay-100" />
                <div className="grid grid-cols-3 gap-3">
                  <div className="h-16 rounded-xl bg-clay-100" />
                  <div className="h-16 rounded-xl bg-clay-100" />
                  <div className="h-16 rounded-xl bg-clay-100" />
                </div>
              </div>
            ) : error || !data ? (
              <div className="rounded-xl bg-red-50 p-4 text-xs font-semibold text-red-800 border border-red-200">
                {error ?? "Lỗi không tải được dữ liệu"}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Status Banner */}
                <div className={`flex items-start gap-3 rounded-2xl p-4 border ${feasibility.bg} ${feasibility.border} ${feasibility.text}`}>
                  {statusKey === "feasible" || statusKey === "overridden" ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                  ) : statusKey === "at_risk" ? (
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                  ) : (
                    <AlertOctagon className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
                  )}
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">Đánh giá chung: {feasibility.label}</span>
                      {statusKey === "not_feasible" && (
                        <button
                          type="button"
                          onClick={() => setIsOverriding(!isOverriding)}
                          className="rounded-lg bg-red-700 text-white px-2.5 py-1 text-[10px] font-bold hover:bg-red-800 transition"
                        >
                          Duyệt vượt hạn mức
                        </button>
                      )}
                    </div>
                    <p className="mt-1 leading-relaxed">{data.note || feasibility.desc}</p>
                  </div>
                </div>

                {/* Override form if opened */}
                {isOverriding && (
                  <form onSubmit={handleOverride} className="rounded-2xl border border-purple-200 bg-purple-50 p-4 space-y-3 animate-fade-in">
                    <span className="text-xs font-bold text-purple-900">
                      Nhập lý do duyệt vượt hạn mức (Override Reason):
                    </span>
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Ví dụ: Xưởng bố trí tăng ca đêm hoặc thuê thêm thợ mộc..."
                      className="w-full rounded-xl border border-purple-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-400"
                      required
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsOverriding(false)}
                        className="rounded-xl border border-purple-300 px-3 py-1.5 text-xs text-purple-800 hover:bg-purple-100"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-xl bg-purple-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-purple-800 transition"
                      >
                        Xác nhận ngoại lệ
                      </button>
                    </div>
                  </form>
                )}

                {/* Quick Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-2xl border border-clay-200 bg-clay-50/60 p-3.5">
                    <span className="text-clay-500">Thời gian cần tối thiểu</span>
                    <p className="mt-1 text-lg font-bold text-clay-900">
                      ~{data.totalDaysRequired} <span className="text-xs font-normal text-clay-500">ngày</span>
                    </p>
                  </div>

                  <div className="rounded-2xl border border-clay-200 bg-clay-50/60 p-3.5">
                    <span className="text-clay-500">Hạn giao khách yêu cầu</span>
                    <p className="mt-1 text-lg font-bold text-terracotta-700">
                      {order.deadlineDays ? `${order.deadlineDays} ngày` : (order.priority === "urgent" ? "Gấp (chưa rõ hạn)" : "Chưa xác định")}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-clay-200 bg-clay-50/60 p-3.5">
                    <span className="text-clay-500">Điểm nghẽn lớn nhất</span>
                    <p className="mt-1 text-sm font-bold text-clay-900 truncate">
                      {data.bottleneckStage.label} ({data.bottleneckStage.days}d)
                    </p>
                  </div>
                </div>

                {/* Stage Breakdown Grid */}
                <div>
                  <span className="text-xs font-bold text-clay-800 mb-2 block">
                    Phân tích tải công suất chi tiết 6 công đoạn:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {Object.entries(data.stageBreakdown).map(([stg, info]) => (
                      <div key={stg} className="rounded-2xl border border-clay-200 bg-white p-3.5 space-y-1">
                        <div className="flex items-center justify-between font-bold text-clay-800">
                          <span>{STAGE_NAMES_VI[stg as any] || stg}</span>
                          <span className="text-terracotta-700 font-extrabold">{info.daysRequired} ngày</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-clay-500">
                          <span>Định mức: {info.capacityPerDay} cái/ngày</span>
                          <span>Đang chạy: {info.committedQuantity} cái</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="sticky bottom-0 z-10 flex justify-end border-t border-clay-100 bg-white/95 px-6 py-3.5 backdrop-blur-md">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-clay-800 px-5 py-2 text-xs font-bold text-white hover:bg-clay-900 transition"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
