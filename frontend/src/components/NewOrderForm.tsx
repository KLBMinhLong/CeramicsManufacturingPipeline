import { useState } from "react";
import { api } from "../lib/api";

export default function NewOrderForm() {
  const [rawDescription, setRawDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rawDescription.trim()) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const order = await api.createOrder(rawDescription.trim());
      setMessage(
        order.status === "needs_review"
          ? `Đơn ${order.orderCode} cần kiểm tra lại (AI).`
          : `Đã tạo ${order.orderCode} — ${order.quantity} ${order.productType}.`
      );
      setRawDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được đơn");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-lg border border-clay-200 bg-white p-4 shadow-sm">
      <h2 className="text-base font-semibold text-clay-700">Tiếp nhận đơn mới</h2>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={rawDescription}
          onChange={(e) => setRawDescription(e.target.value)}
          placeholder='VD: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm..."'
          className="min-w-0 flex-1 rounded-md border border-clay-200 px-3 py-2 text-sm focus:border-terracotta-500 focus:outline-none focus:ring-2 focus:ring-terracotta-500/20"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !rawDescription.trim()}
          className="rounded-md bg-terracotta-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-terracotta-600 disabled:opacity-50"
        >
          {loading ? "Đang phân tích đơn…" : "Tạo đơn"}
        </button>
      </form>
      {message && <p className="mt-2 text-sm text-green-700">{message}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
