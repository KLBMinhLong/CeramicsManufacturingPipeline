import { useState } from "react";
import { Sparkles, Loader2, CheckCircle2, AlertTriangle, AlertCircle, Plus, Wand2, X } from "lucide-react";
import { api } from "../lib/api";
import { getProductTypeVi } from "../lib/constants";

interface SampleOrder {
  label: string;
  tag: string;
  text: string;
}

const SAMPLE_ORDERS: SampleOrder[] = [
  {
    label: "Đầy đủ thông số",
    tag: "Chuẩn",
    text: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày",
  },
  {
    label: "Khẩn cấp 3 ngày",
    tag: "Gấp",
    text: "Khách cần gấp 15 lọ hoa nhỏ, giao trong 3 ngày, men gì cũng được",
  },
  {
    label: "Tra bảng men tự động",
    tag: "Men da lươn",
    text: "Cần 100 bình gốm cao 40cm, men da lươn, xong trong 20 ngày",
  },
  {
    label: "Chén men ngọc",
    tag: "Mặc định",
    text: "Làm 50 cái chén men ngọc, không cần gấp",
  },
  {
    label: "Tượng nhỏ không rõ men",
    tag: "Ưu tiên",
    text: "10 tượng gốm nhỏ, không rõ men, làm càng sớm càng tốt",
  },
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
        setMessage(`Đơn #${order.orderCode} đã được lưu nhưng chuyển sang trạng thái "Cần kiểm tra lại" do mô tả thiếu dữ liệu bắt buộc (số lượng/loại sản phẩm).`);
      } else {
        setIsNeedsReview(false);
        setMessage(`Đã tạo thành công mẻ gốm #${order.orderCode} — ${order.quantity} ${getProductTypeVi(order.productType)} (${order.glazeType}, ${order.firingTempCelsius}°C, ~${order.clayEstimateKg}kg đất).`);
      }
      setRawDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo đơn hàng");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-clay-200 bg-white p-5 sm:p-6 shadow-card transition hover:shadow-cardHover">
      {/* Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta-100 text-terracotta-600">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-clay-800">
              Tiếp nhận đơn hàng mới
            </h2>
            <p className="text-xs text-clay-500">
              Nhập ngôn ngữ tự nhiên tiếng Việt — AI tự động bóc tách quy cách & tính toán định mức
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-clay-100 px-3 py-1 text-xs font-semibold text-clay-700 border border-clay-200">
            <Wand2 className="h-3 w-3 text-terracotta-500" />
            Gemini 3.7 Flash
          </span>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <input
            type="text"
            value={rawDescription}
            onChange={(e) => setRawDescription(e.target.value)}
            placeholder='Ví dụ: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, nung 1280°C, xong trong 10 ngày"'
            className="w-full rounded-xl border border-clay-300 bg-clay-50/50 px-4 py-3 text-sm text-clay-800 placeholder-clay-400 shadow-inner transition focus:border-terracotta-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-terracotta-500/20 disabled:opacity-60"
            disabled={loading}
          />
          {rawDescription && !loading && (
            <button
              type="button"
              onClick={() => setRawDescription("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-clay-400 hover:bg-clay-100 hover:text-clay-600"
              title="Xóa nội dung"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || !rawDescription.trim()}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-terracotta-500 to-terracotta-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-terracotta-500/20 transition hover:from-terracotta-600 hover:to-terracotta-700 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang phân tích AI…</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Tạo mẻ gốm</span>
            </>
          )}
        </button>
      </form>

      {/* Loading Steps Indicator when submitting */}
      {loading && (
        <div className="mt-3.5 rounded-xl border border-terracotta-200 bg-terracotta-50/60 p-3 text-xs text-terracotta-900 animate-pulse">
          <div className="flex items-center gap-2 font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-terracotta-600" />
            <span>Đang xử lý đơn qua Google Gemini AI & Zod schema validation…</span>
          </div>
        </div>
      )}

      {/* Quick sample chips */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-clay-600">Thử nhanh câu mẫu:</span>
        {SAMPLE_ORDERS.map((sample, idx) => (
          <button
            key={idx}
            type="button"
            disabled={loading}
            onClick={() => setRawDescription(sample.text)}
            className="group inline-flex items-center gap-1 rounded-lg border border-clay-200 bg-clay-50 px-2.5 py-1 text-xs text-clay-700 transition hover:border-terracotta-300 hover:bg-terracotta-50 hover:text-terracotta-700 disabled:opacity-50"
            title={sample.text}
          >
            <span className="font-medium">{sample.label}</span>
            <span className="rounded bg-clay-200/70 px-1 py-0.2 text-[10px] text-clay-600 group-hover:bg-terracotta-100 group-hover:text-terracotta-700">
              {sample.tag}
            </span>
          </button>
        ))}
      </div>

      {/* Feedback Messages */}
      {message && (
        <div
          className={`mt-4 flex items-start justify-between gap-3 rounded-xl p-3.5 text-sm animate-fade-in ${
            isNeedsReview
              ? "border border-amber-300 bg-amber-50 text-amber-900"
              : "border border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {isNeedsReview ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span className="font-medium leading-relaxed">{message}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="p-1 text-clay-400 hover:text-clay-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900 animate-fade-in">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span className="font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 text-red-400 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
