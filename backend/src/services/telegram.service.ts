import type { Stage } from "@prisma/client";
import { STAGE_LABELS, STAGE_LABELS_VI, getNextStage } from "../constants/stages.js";

// ── Types for Telegram Bot API ─────────────────────────────

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface SendMessageOptions {
  replyMarkup?: InlineKeyboardMarkup;
  chatId?: string | number;
  parseMode?: "HTML" | "MarkdownV2" | "Markdown";
}

export interface TelegramSentMessageResult {
  message_id: number;
  chat: { id: number };
}

// ── Message templates (business-spec.md §5 & enhanced) ──────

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
  return `⚠️ <b>CẢNH BÁO QC NGUY CẤP</b>\nCông đoạn QC phát hiện <b>${defectCount}/${quantity}</b> sản phẩm lỗi (<b>${(rate * 100).toFixed(0)}%</b>) ở mẻ <b>#${orderCode}</b> → Cần Quản lý / Admin ra quyết định xử lý!`;
}

// ── Telegram Bot API — plain fetch, no SDK ─────────────────

const TELEGRAM_API_BASE = "https://api.telegram.org/bot";

export async function sendTelegramMessage(
  text: string,
  options?: SendMessageOptions
): Promise<TelegramSentMessageResult | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = options?.chatId || process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn("[telegram] TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set — skipping message");
    return null;
  }

  const url = `${TELEGRAM_API_BASE}${token}/sendMessage`;

  const bodyPayload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: options?.parseMode || "HTML",
  };

  if (options?.replyMarkup) {
    bodyPayload.reply_markup = options.replyMarkup;
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bodyPayload),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[telegram] sendMessage failed (${res.status}): ${body}`);
    return null;
  }

  const json = (await res.json()) as { ok: boolean; result: TelegramSentMessageResult };
  return json.result;
}

export async function editTelegramMessageText(
  messageId: number | string,
  text: string,
  replyMarkup?: InlineKeyboardMarkup,
  chatId?: string | number
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const targetChatId = chatId || process.env.TELEGRAM_CHAT_ID;

  if (!token || !targetChatId) return false;

  const url = `${TELEGRAM_API_BASE}${token}/editMessageText`;

  const bodyPayload: Record<string, unknown> = {
    chat_id: targetChatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
  };

  if (replyMarkup) {
    bodyPayload.reply_markup = replyMarkup;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyPayload),
    });
    return res.ok;
  } catch (err) {
    console.error("[telegram] editMessageText failed:", err);
    return false;
  }
}

export async function answerTelegramCallbackQuery(
  callbackQueryId: string,
  text?: string,
  showAlert: boolean = false
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;

  const url = `${TELEGRAM_API_BASE}${token}/answerCallbackQuery`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: showAlert,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error("[telegram] answerCallbackQuery failed:", err);
    return false;
  }
}

// ── Interactive Convenience Wrappers (With Buttons) ───────

export async function sendTelegramAlert(text: string): Promise<void> {
  await sendTelegramMessage(text);
}

/**
 * Send new order intake alert with Approve/Reject buttons
 */
export async function notifyNewOrderCreatedWithButtons(params: {
  orderId: string;
  orderCode: string;
  productTypeVi: string;
  quantity: number;
  glazeTypeVi: string;
  firingTemp: number;
  deadlineDays?: number | null;
  feasibilityStatus?: string | null;
  missingFields?: string[] | null;
}): Promise<void> {
  const hasMissing = params.missingFields && params.missingFields.length > 0;
  const statusLabel =
    params.feasibilityStatus === "feasible"
      ? "🟢 Khả thi cao"
      : params.feasibilityStatus === "at_risk"
        ? "🟡 Tiến độ gấp (Cận hạn mức)"
        : "🔴 Vượt hạn mức xưởng";

  const messageText = `📋 <b>TIẾP NHẬN ĐƠN MỚI #${params.orderCode}</b>
• <b>Sản phẩm:</b> ${params.quantity} ${params.productTypeVi}
• <b>Men gốm:</b> ${params.glazeTypeVi} (Nung ${params.firingTemp}°C)
• <b>Hạn giao:</b> ${params.deadlineDays ? `${params.deadlineDays} ngày` : "Không gấp"}
• <b>Năng lực xưởng:</b> ${statusLabel}
${hasMissing ? `\n⚠️ <i>Đơn thiếu thông số: ${params.missingFields!.join(", ")}</i>` : ""}`;

  const buttons: InlineKeyboardButton[][] = [];

  if (!hasMissing) {
    buttons.push([
      {
        text: "✅ Duyệt vào sản xuất (Admin)",
        callback_data: `approve:${params.orderId}`,
      },
      {
        text: "❌ Từ chối",
        callback_data: `reject:${params.orderId}`,
      },
    ]);
  } else {
    buttons.push([
      {
        text: "✏️ Bổ sung thông số trên Web",
        url: `http://localhost:4321/review`,
      },
    ]);
  }

  await sendTelegramMessage(messageText, {
    replyMarkup: { inline_keyboard: buttons },
  });
}

/**
 * Send order approved notification with Advance to stage 2 button
 */
export async function notifyOrderApproved(
  orderCode: string,
  orderId: string,
  actor: string
): Promise<void> {
  const text = `✅ <b>MẺ GỐM #${orderCode} ĐÃ ĐƯỢC DUYỆT VÀO SẢN XUẤT!</b>
• <b>Phê duyệt bởi:</b> ${actor}
• <b>Công đoạn hiện tại:</b> 1. Tạo hình mộc

<i>Thợ xưởng tiến hành tạo hình và bấm nút dưới đây khi hoàn tất:</i>`;

  const buttons: InlineKeyboardButton[][] = [
    [
      {
        text: "➡️ Chuyển sang: Phơi sấy & Sửa mộc",
        callback_data: `advance:${orderId}:drying_trimming`,
      },
    ],
  ];

  await sendTelegramMessage(text, {
    replyMarkup: { inline_keyboard: buttons },
  });
}

/**
 * Send stage completion alert with Advance Stage button or QC decision buttons
 */
export async function notifyStageCompleted(
  orderCode: string,
  stage: Stage,
  detail?: string,
  orderId?: string
): Promise<void> {
  const nextStage = getNextStage(stage);
  const nextStageLabel = nextStage ? STAGE_LABELS_VI[nextStage] : null;

  const text = `🏭 <b>TIẾN ĐỘ CHUYỀN SẢN XUẤT</b>\nMẻ gốm <b>#${orderCode}</b> đã <b>${STAGE_LABELS[stage]}</b>${
    detail ? `\n<i>Ghi chú: ${detail}</i>` : ""
  }`;

  const buttons: InlineKeyboardButton[][] = [];

  if (stage === "qc_packaging" && orderId) {
    // QC Stage buttons right in Telegram
    buttons.push([
      {
        text: "✅ QC Đạt Chuẩn (0 lỗi - Xuất xưởng)",
        callback_data: `qc_pass:${orderId}`,
      },
    ]);
    buttons.push([
      {
        text: "⚠️ QC Báo Lỗi (Chọn số lượng lỗi)",
        callback_data: `qc_fail_menu:${orderId}`,
      },
    ]);
  } else if (nextStage && orderId) {
    buttons.push([
      {
        text: `➡️ Chuyển sang: ${nextStageLabel}`,
        callback_data: `advance:${orderId}:${nextStage}`,
      },
    ]);
  }

  await sendTelegramMessage(text, {
    replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons } : undefined,
  });
}

/**
 * Send critical QC defect alert with Rework/Scrap buttons
 */
export async function notifyCriticalDefect(
  orderCode: string,
  defectCount: number,
  quantity: number,
  rate: number,
  orderId?: string
): Promise<void> {
  const text = criticalDefectMessage(orderCode, defectCount, quantity, rate);
  const buttons: InlineKeyboardButton[][] = [];

  if (orderId) {
    buttons.push([
      {
        text: "🔄 Làm lại Tráng men (Rework)",
        callback_data: `rework:${orderId}:glazing`,
      },
      {
        text: "🗑️ Hủy phế phẩm (Scrap)",
        callback_data: `scrap:${orderId}`,
      },
    ]);
  }

  await sendTelegramMessage(text, {
    replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons } : undefined,
  });
}
