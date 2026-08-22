import { useState } from "react";
import { Sparkles, Loader2, CheckCircle2, AlertTriangle, AlertCircle, Plus } from "lucide-react";
import { api } from "../lib/api";

const SAMPLE_ORDERS = [
  "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày",
  "Khách cần gấp 15 lọ hoa nhỏ, giao trong 3 ngày, men gì cũng được",
  "Cần 100 bình gốm cao 40cm, men da lươn, xong trong 20 ngày",
  "Làm 50 cái chén men ngọc, không cần gấp",
  "10 tượng gốm nhỏ, không rõ men, làm càng sớm càng tốt",
];

export default function NewOrderForm() {
  const [rawDescription, setRawDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isNeedsReview, setIsNeedsReview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rawDescription.trim()) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const order = await api.createOrder(rawDescription.trim());
      if (order.status === "needs_review") {
        setIsNeedsReview(true);
        setMessage(`Đơn #${order.orderCode} đã được lưu nhưng cần kiểm tra lại (AI bóc tách thiếu dữ liệu số lượng/thông số).`);
      } else {
        setIsNeedsReview(false);
        setMessage(`Đã tạo thành công mẻ #${order.orderCode} — ${order.quantity} ${order.productType} (${order.glazeType}, ${order.firingTempCelsius}°C).`);
      }
      setRawDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được đơn");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-clay-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-terracotta-500" />
          <h2 className="text-base font-semibold text-clay-700">Tiếp nhận đơn hàng mới (Bóc tách tự động bằng AI)</h2>
        </div>
        <span className="rounded-full bg-clay-100 px-2.5 py-0.5 text-xs font-medium text-clay-600">
          Gemini 3.6 Flash
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={rawDescription}
          onChange={(e) => setRawDescription(e.target.value)}
          placeholder='Nhập mô tả tự do: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, nung 1280°C..."'
          className="min-w-0 flex-1 rounded-lg border border-clay-300 px-3.5 py-2.5 text-sm placeholder-clay-400 focus:border-terracotta-500 focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !rawDescription.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-terracotta-500 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-terracotta-600 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang phân tích AI…</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              <span>Tạo đơn</span>
            </>
          )}
        </button>
      </form>

      {/* Quick sample chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-clay-500">
        <span className="font-medium text-clay-600">Mẫu thử nhanh:</span>
        {SAMPLE_ORDERS.map((sample, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setRawDescription(sample)}
            className="rounded-md bg-clay-100 px-2.5 py-1 text-xs text-clay-700 transition hover:bg-clay-200"
          >
            Mẫu {idx + 1}
          </button>
        ))}
      </div>

      {message && (
        <div
          className={`mt-3 flex items-start gap-2.5 rounded-lg p-3 text-sm ${
            isNeedsReview
              ? "border border-amber-300 bg-amber-50 text-amber-900"
              : "border border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {isNeedsReview ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
