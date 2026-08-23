import type { Stage } from "@prisma/client";
import { STAGE_LABELS } from "../constants/stages.js";

// ── Message templates (business-spec.md §5) ────────────────

export function stageCompletedMessage(
  orderCode: string,
  stage: Stage,
  detail?: string
): string {
  return `Mẻ gốm #${orderCode} đã ${STAGE_LABELS[stage]}${detail ? ` — ${detail}` : ""}`;
}

export function criticalDefectMessage(
  orderCode: string,
  defectCount: number,
  quantity: number,
  rate: number
): string {
  return `Công đoạn QC phát hiện ${defectCount}/${quantity} sản phẩm lỗi (${(rate * 100).toFixed(0)}%) ở mẻ #${orderCode} → Cần quản lý xưởng xử lý`;
}

// ── Telegram Bot API — plain fetch, no SDK ─────────────────

const TELEGRAM_API_BASE = "https://api.telegram.org/bot";

export async function sendTelegramMessage(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn("[telegram] TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set — skipping message");
    return;
  }

  const url = `${TELEGRAM_API_BASE}${token}/sendMessage`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[telegram] sendMessage failed (${res.status}): ${body}`);
    throw new Error(`Telegram API error: ${res.status}`);
  }
}

// ── Convenience wrappers ───────────────────────────────────

export async function sendTelegramAlert(text: string): Promise<void> {
  await sendTelegramMessage(text);
}

export async function notifyStageCompleted(
  orderCode: string,
  stage: Stage,
  detail?: string
): Promise<void> {
  await sendTelegramMessage(stageCompletedMessage(orderCode, stage, detail));
}

export async function notifyCriticalDefect(
  orderCode: string,
  defectCount: number,
  quantity: number,
  rate: number
): Promise<void> {
  await sendTelegramMessage(criticalDefectMessage(orderCode, defectCount, quantity, rate));
}
