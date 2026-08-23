import type { Stage } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { STAGE_LABELS_VI, STAGE_ORDER, formatOrderCode } from "../constants/stages.js";
import {
  advanceStage,
  approveOrder,
  getOrderById,
  initiateRework,
  listOrders,
  recordQcResult,
  recordScrap,
  rejectOrder,
} from "./orders.service.js";
import {
  getOrRegisterTelegramUser,
  listTelegramUsers,
  normalizeRole,
  setTelegramUserRole,
} from "./telegram-user.service.js";
import {
  answerTelegramCallbackQuery,
  editTelegramMessageText,
  sendTelegramMessage,
  type InlineKeyboardMarkup,
} from "./telegram.service.js";
import { extractOrderInfo } from "./ai.service.js";
import { calculateFeasibility } from "./feasibility.service.js";

// Telegram Update Types
export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from: {
      id: number;
      is_bot?: boolean;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    chat: {
      id: number;
      type: string;
      title?: string;
    };
    text?: string;
    date: number;
  };
  callback_query?: {
    id: string;
    from: {
      id: number;
      is_bot?: boolean;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    message?: {
      message_id: number;
      chat: { id: number };
      text?: string;
    };
    data?: string;
  };
}

/**
 * Main dispatcher for Telegram webhook and polling events
 */
export async function processTelegramUpdate(update: TelegramUpdate): Promise<void> {
  try {
    // 1. Handle Callback Query (Button click)
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query);
      return;
    }

    // 2. Handle Text Command (Only when message starts with '/')
    if (update.message?.text) {
      await handleTextMessage(update.message);
      return;
    }
  } catch (err) {
    console.error("[telegram-bot] Error processing update:", err);
  }
}

// ─── CALLBACK QUERY (BUTTON CLICK) HANDLER ───────────────────

async function handleCallbackQuery(cb: NonNullable<TelegramUpdate["callback_query"]>): Promise<void> {
  const { id: queryId, from, data, message } = cb;
  if (!data) return;

  // 1. Resolve User & Role
  const user = await getOrRegisterTelegramUser({
    telegramId: from.id,
    username: from.username,
    firstName: from.first_name,
    lastName: from.last_name,
  });

  const userName = from.first_name || (from.username ? `@${from.username}` : `User ${from.id}`);
  const isAdmin = user.role === "ADMIN";
  const [action, orderId, param] = data.split(":");

  console.log(`[telegram-bot] Action "${action}" by ${userName} (Role: ${user.role}) for order ${orderId}`);

  // ── ACTION: APPROVE ORDER (Admin Only) ──
  if (action === "approve") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(
        queryId,
        "⛔ Bạn không có quyền duyệt đơn! Quyền này chỉ dành cho Admin / Quản lý xưởng.",
        true
      );
      return;
    }

    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy đơn hàng!", true);
        return;
      }

      if (order.status !== "ready_for_review" && order.status !== "needs_input") {
        await answerTelegramCallbackQuery(queryId, `ℹ️ Đơn này đã ở trạng thái: ${order.status}`, true);
        return;
      }

      await approveOrder(orderId!, `Duyệt qua Telegram bởi ${userName}`, `${userName} (Admin Telegram)`);

      await answerTelegramCallbackQuery(queryId, `✅ Đã duyệt đơn #${formatOrderCode(order.orderSeq)} vào sản xuất!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n✅ <b>ĐÃ DUYỆT BỞI:</b> ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i> → Chuyển vào <b>Bước 1: Tạo hình mộc</b>`;
        const nextButton: InlineKeyboardMarkup = {
          inline_keyboard: [
            [
              {
                text: "➡️ Chuyển sang: Phơi sấy & Sửa mộc",
                callback_data: `advance:${orderId}:drying_trimming`,
              },
            ],
          ],
        };
        await editTelegramMessageText(message.message_id, updatedText, nextButton, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi khi duyệt: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: REJECT ORDER (Admin Only) ──
  if (action === "reject") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(
        queryId,
        "⛔ Bạn không có quyền từ chối đơn! Quyền này chỉ dành cho Admin / Quản lý xưởng.",
        true
      );
      return;
    }

    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy đơn hàng!", true);
        return;
      }

      await rejectOrder(orderId!, `Từ chối qua Telegram bởi ${userName}`, `${userName} (Admin Telegram)`);

      await answerTelegramCallbackQuery(queryId, `❌ Đã từ chối đơn #${formatOrderCode(order.orderSeq)}`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n❌ <b>ĐÃ TỪ CHỐI BỞI:</b> ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: ADVANCE STAGE (Both Admin & Staff) ──
  if (action === "advance") {
    const targetStage = param as Stage;
    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const roleBadge = isAdmin ? "Admin" : "Nhân viên";
      const actorName = `${userName} (${roleBadge} Telegram)`;

      await advanceStage(orderId!, targetStage, `Chuyển công đoạn qua Telegram`, actorName);

      const targetLabel = STAGE_LABELS_VI[targetStage] || targetStage;
      await answerTelegramCallbackQuery(queryId, `✅ Đã chuyển #${formatOrderCode(order.orderSeq)} sang "${targetLabel}"!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🏭 <b>ĐÃ CHUYỂN BƯỚC:</b> ${targetLabel}\n👤 <b>Thực hiện bởi:</b> ${userName} (${roleBadge})\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;

        // If moved into qc_packaging stage, provide QC action buttons directly
        let nextKeyboard: InlineKeyboardMarkup | undefined;
        if (targetStage === "qc_packaging") {
          nextKeyboard = {
            inline_keyboard: [
              [{ text: "✅ QC Đạt Chuẩn (0 lỗi - Xuất xưởng)", callback_data: `qc_pass:${orderId}` }],
              [{ text: "⚠️ QC Báo Lỗi (Chọn số lượng lỗi)", callback_data: `qc_fail_menu:${orderId}` }],
            ],
          };
        }
        await editTelegramMessageText(message.message_id, updatedText, nextKeyboard, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi chuyển bước: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: QC PASS (0 Defect -> Complete & Archive) (Admin Only) ──
  if (action === "qc_pass") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(queryId, "⛔ Quyền kiểm định QC chỉ dành cho Admin / Quản lý xưởng!", true);
      return;
    }

    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const actorName = `${userName} (Admin Telegram)`;
      await recordQcResult(orderId!, 0, actorName);

      await answerTelegramCallbackQuery(
        queryId,
        `✅ QC Đạt Chuẩn cho #${formatOrderCode(order.orderSeq)}! Hoàn tất mẻ gốm & chuyển vào Lưu trữ.`,
        false
      );

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n✅ <b>QC ĐẠT TIÊU CHUẨN (0 LỖI)</b>\n• Toàn bộ <b>${order.quantity}/${order.quantity}</b> sản phẩm đạt chuẩn xuất xưởng.\n• Kiểm định bởi: ${userName} (Admin)\n• <b>Trạng thái:</b> Đã hoàn tất & chuyển vào Kho Lưu Trữ.`;
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi ghi nhận QC: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: QC FAIL MENU (Choose defect amount) (Admin Only) ──
  if (action === "qc_fail_menu") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(queryId, "⛔ Quyền kiểm định QC chỉ dành cho Admin / Quản lý xưởng!", true);
      return;
    }

    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const total = order.quantity;
      const count5Pct = Math.max(1, Math.round(total * 0.05));
      const count10Pct = Math.max(1, Math.round(total * 0.1));
      const count15Pct = Math.max(1, Math.round(total * 0.15));
      const count25Pct = Math.max(1, Math.round(total * 0.25));

      const menuButtons: InlineKeyboardMarkup = {
        inline_keyboard: [
          [
            { text: `⚠️ ${count5Pct} lỗi (5% - An toàn)`, callback_data: `qc_fail:${orderId}:${count5Pct}` },
            { text: `⚠️ ${count10Pct} lỗi (10% - Cận ngưỡng)`, callback_data: `qc_fail:${orderId}:${count10Pct}` },
          ],
          [
            { text: `🚨 ${count15Pct} lỗi (15% - Cảnh báo)`, callback_data: `qc_fail:${orderId}:${count15Pct}` },
            { text: `🚨 ${count25Pct} lỗi (25% - Cảnh báo)`, callback_data: `qc_fail:${orderId}:${count25Pct}` },
          ],
          [
            { text: "✅ QC Đạt Chuẩn (0 lỗi)", callback_data: `qc_pass:${orderId}` },
          ],
        ],
      };

      if (message) {
        const promptText = `${message.text}\n\n🔍 <b>CHỌN SỐ LƯỢNG SẢN PHẨM LỖI CHO MẺ #${formatOrderCode(order.orderSeq)} (${total} cái):</b>`;
        await editTelegramMessageText(message.message_id, promptText, menuButtons, message.chat.id);
      }
      await answerTelegramCallbackQuery(queryId);
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: QC FAIL SUBMIT (Submit specific defect count) (Admin Only) ──
  if (action === "qc_fail") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(queryId, "⛔ Quyền kiểm định QC chỉ dành cho Admin / Quản lý xưởng!", true);
      return;
    }

    const defectCount = parseInt(param || "0", 10);
    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const actorName = `${userName} (Admin Telegram)`;
      const alertResult = await recordQcResult(orderId!, defectCount, actorName);
      const defectRate = order.quantity > 0 ? defectCount / order.quantity : 0;
      const isCritical = defectRate > 0.1;

      await answerTelegramCallbackQuery(queryId, `Đã ghi nhận ${defectCount} lỗi cho mẻ #${formatOrderCode(order.orderSeq)}`, false);

      if (message) {
        if (isCritical) {
          const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🚨 <b>CẢNH BÁO QC NGUY CẤP (>10% LỖI)</b>\n• Phát hiện: <b>${defectCount}/${order.quantity}</b> lỗi (<b>${(defectRate * 100).toFixed(0)}%</b>)\n• Ghi nhận bởi: ${userName} (Admin)\n👉 <i>Vui lòng chọn phương án xử lý dưới đây:</i>`;
          const decisionButtons: InlineKeyboardMarkup = {
            inline_keyboard: [
              [
                { text: "🔄 Làm lại Tráng men (Rework)", callback_data: `rework:${orderId}:glazing` },
                { text: "🗑️ Hủy phế phẩm (Scrap)", callback_data: `scrap:${orderId}` },
              ],
            ],
          };
          await editTelegramMessageText(message.message_id, updatedText, decisionButtons, message.chat.id);
        } else {
          const passed = order.quantity - defectCount;
          const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n✅ <b>GHI NHẬN QC THÀNH CÔNG (TRONG NGƯỠNG)</b>\n• Đạt chuẩn: <b>${passed}/${order.quantity}</b> sản phẩm (${defectCount} lỗi).\n• Ghi nhận bởi: ${userName} (Admin)\n• Đã hoàn tất xuất xưởng và lưu trữ!`;
          await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
        }
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: REWORK (Admin Only) ──
  if (action === "rework") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(queryId, "⛔ Chỉ Admin / Quản lý xưởng mới có quyền ra quyết định Làm lại (Rework)!", true);
      return;
    }

    const targetStage = (param as Stage) || "glazing";
    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const reworkQty = Math.max(1, order.alerts?.[0]?.defectCount || Math.round(order.quantity * 0.15));
      await initiateRework(orderId!, reworkQty, targetStage, `Điều phối làm lại qua Telegram bởi ${userName}`);

      const stageName = STAGE_LABELS_VI[targetStage] || targetStage;
      await answerTelegramCallbackQuery(queryId, `🔄 Đã điều phối làm lại ${reworkQty} cái về bước "${stageName}"!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🔄 <b>ĐÃ XỬ LÝ LÀM LẠI (REWORK):</b>\n• Chuyển lùi về: <b>${stageName}</b> (${reworkQty} cái)\n• Quyết định bởi: ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;
        const nextButton: InlineKeyboardMarkup = {
          inline_keyboard: [
            [
              {
                text: "➡️ Tiếp tục nung lại (Sau khi sửa men)",
                callback_data: `advance:${orderId}:firing`,
              },
            ],
          ],
        };
        await editTelegramMessageText(message.message_id, updatedText, nextButton, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: SCRAP (Admin Only) ──
  if (action === "scrap") {
    if (!isAdmin) {
      await answerTelegramCallbackQuery(queryId, "⛔ Chỉ Admin / Quản lý xưởng mới có quyền quyết định Hủy phế phẩm (Scrap)!", true);
      return;
    }

    try {
      const order = await getOrderById(orderId!);
      if (!order) {
        await answerTelegramCallbackQuery(queryId, "❌ Không tìm thấy mẻ gốm!", true);
        return;
      }

      const scrapQty = Math.max(1, order.alerts?.[0]?.defectCount || Math.round(order.quantity * 0.15));
      await recordScrap(orderId!, scrapQty, `Xác nhận hủy phế phẩm qua Telegram bởi ${userName}`);

      await answerTelegramCallbackQuery(queryId, `🗑️ Đã ghi nhận hủy ${scrapQty} phế phẩm mẻ #${formatOrderCode(order.orderSeq)}!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🗑️ <b>ĐÃ XÁC NHẬN HỦY PHẾ PHẨM (SCRAP):</b>\n• Hủy: ${scrapQty} cái\n• Đạt chuẩn hoàn tất: ${order.quantity - scrapQty} cái\n• Quyết định bởi: ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // ── ACTION: REVIEW LIST (View pending orders needing review) ──
  if (action === "review_list") {
    try {
      const needsInputOrders = await listOrders({ status: "needs_input" });
      const readyOrders = await listOrders({ status: "ready_for_review" });
      const allPending = [...needsInputOrders, ...readyOrders];

      if (allPending.length === 0) {
        await answerTelegramCallbackQuery(queryId, "🎉 Hiện không có đơn hàng nào cần bổ sung thông số!", true);
        return;
      }

      await answerTelegramCallbackQuery(queryId);
      const lines = allPending.slice(0, 10).map(o => `• <b>#${formatOrderCode(o.orderSeq)}</b>: ${o.quantity} ${o.productType} (${o.status === "needs_input" ? "⚠️ Thiếu thông số" : "Chờ duyệt"}) - <i>${o.rawDescription.slice(0, 50)}...</i>`);
      await sendTelegramMessage(`📋 <b>DANH SÁCH ĐƠN HÀNG CHỜ DUYỆT / BỔ SUNG (${allPending.length} đơn):</b>\n\n${lines.join("\n")}\n\n👉 <i>Dùng lệnh <code>/order GOM-xx</code> để xem chi tiết hoặc mở Cổng Kiểm Duyệt trên Web.</i>`);
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`, true);
    }
    return;
  }

  // Default fallback
  await answerTelegramCallbackQuery(queryId);
}

// ─── TEXT MESSAGE & COMMAND HANDLER ──────────────────────────

async function handleTextMessage(msg: NonNullable<TelegramUpdate["message"]>): Promise<void> {
  const text = msg.text?.trim();
  if (!text) return;

  // IMPORTANT: Only process messages starting with '/' so normal group chats are not intercepted!
  if (!text.startsWith("/")) {
    return;
  }

  const from = msg.from;
  const chatId = msg.chat.id;

  // 1. Resolve User
  const user = await getOrRegisterTelegramUser({
    telegramId: from.id,
    username: from.username,
    firstName: from.first_name,
    lastName: from.last_name,
  });

  const userName = from.first_name || (from.username ? `@${from.username}` : `User ${from.id}`);
  const isAdmin = user.role === "ADMIN";

  // Parse command token (e.g. "/status@botname" -> "/status")
  const parts = text.split(/\s+/);
  const rawCommand = parts[0]?.toLowerCase() || "";
  const command = rawCommand.split("@")[0] || "";

  // ── COMMAND: /start or /myid ──
  if (command === "/start" || command === "/myid") {
    const roleVi = user.role === "ADMIN" ? "👑 Admin (Toàn quyền quản lý & duyệt)" : "👷 Nhân viên (Vận hành & tra cứu)";
    const replyText = `👋 <b>Xin chào ${userName}!</b>
• <b>Telegram ID:</b> <code>${from.id}</code>
• <b>Username:</b> ${from.username ? `@${from.username}` : "<i>Chưa đặt username</i>"}
• <b>Vai trò của bạn:</b> ${roleVi}

${
  user.role === "ADMIN"
    ? `<i>Bạn có toàn quyền: duyệt đơn, từ chối, chuyển bước, nhập QC và gán quyền nhân viên.</i>`
    : `<i>Bạn có quyền: chuyển trạng thái công đoạn, tra cứu tiến độ chuyền xưởng.</i>`
}

<b>Các lệnh chuẩn của Bot:</b>
• <code>/status</code>: Xem tiến độ chuyền 6 công đoạn
• <code>/review</code>: Xem danh sách đơn chờ duyệt
• <code>/order GOM-10</code>: Tra cứu chi tiết mẻ gốm
• <code>/create &lt;mô tả&gt;</code>: Tạo đơn hàng bằng AI Gemini
• <code>/users</code>: Xem danh sách thành viên xưởng
• <code>/setrole @username ADMIN|STAFF</code>: Gán role cho thành viên (Admin)
• <code>/help</code>: Xem trợ giúp chi tiết`;

    await sendTelegramMessage(replyText, { chatId });
    return;
  }

  // ── COMMAND: /help ──
  if (command === "/help") {
    const helpText = `📖 <b>HƯỚNG DẪN ĐIỀU PHỐI QUA TELEGRAM</b>

1️⃣ <b>Xem tiến độ chuyền:</b> Gõ <code>/status</code>
2️⃣ <b>Duyệt đơn mới (Admin):</b> Gõ <code>/review</code> hoặc bấm nút [✅ Duyệt] trên thông báo
3️⃣ <b>Chuyển công đoạn (Mọi người):</b> Bấm nút [➡️ Chuyển sang: ...] trên thông báo
4️⃣ <b>Nhập QC (Admin):</b> Bấm nút [✅ QC Đạt Chuẩn] hoặc [⚠️ QC Báo Lỗi] ngay trên thông báo
5️⃣ <b>Gán quyền (Admin):</b> Gõ <code>/setrole @username ADMIN</code> hoặc <code>/setrole @username STAFF</code>
6️⃣ <b>Tạo đơn hàng bằng AI:</b> Gõ <code>/create &lt;mô tả&gt;</code> (VD: <code>/create 200 lọ hoa men lam cao 30cm giao 10 ngày</code>)`;

    await sendTelegramMessage(helpText, { chatId });
    return;
  }

  // ── COMMAND: /status (Chuyền sản xuất) ──
  if (command === "/status") {
    const orders = await listOrders({ status: "in_production" });

    let statusText = `🏭 <b>TIẾN ĐỘ CHUYỀN SẢN XUẤT (6 CÔNG ĐOẠN)</b>\n<i>Tổng số mẻ đang chạy: ${orders.length} mẻ</i>\n\n`;

    STAGE_ORDER.forEach((stg, idx) => {
      const stageOrders = orders.filter((o) => o.currentStage === stg);
      const stageName = STAGE_LABELS_VI[stg];
      statusText += `<b>${idx + 1}. ${stageName}</b> (${stageOrders.length} mẻ):\n`;

      if (stageOrders.length === 0) {
        statusText += `  <i>— Trống —</i>\n`;
      } else {
        stageOrders.forEach((o) => {
          const code = formatOrderCode(o.orderSeq);
          statusText += `  • <b>#${code}</b>: ${o.quantity} ${o.productType} (Men: ${o.glazeType})\n`;
        });
      }
      statusText += `\n`;
    });

    await sendTelegramMessage(statusText, { chatId });
    return;
  }

  // ── COMMAND: /review (Đơn chờ duyệt) ──
  if (command === "/review") {
    const pendingOrders = await listOrders({ status: "ready_for_review" });

    if (pendingOrders.length === 0) {
      await sendTelegramMessage(`✨ <b>Hiện không có đơn nào chờ duyệt!</b> Tất cả đơn hàng đã vào chuyền sản xuất.`, { chatId });
      return;
    }

    let reviewText = `📋 <b>DANH SÁCH ĐƠN CHỜ QUẢN LÝ DUYỆT (${pendingOrders.length} đơn):</b>\n\n`;
    const keyboard: InlineKeyboardMarkup = { inline_keyboard: [] };

    pendingOrders.slice(0, 5).forEach((o) => {
      const code = formatOrderCode(o.orderSeq);
      reviewText += `• <b>#${code}</b>: ${o.quantity} ${o.productType} | Men: ${o.glazeType} | Nung: ${o.firingTempCelsius}°C\n  <i>"${o.rawDescription}"</i>\n\n`;

      if (isAdmin) {
        keyboard.inline_keyboard.push([
          { text: `✅ Duyệt #${code}`, callback_data: `approve:${o.id}` },
          { text: `❌ Từ chối #${code}`, callback_data: `reject:${o.id}` },
        ]);
      }
    });

    await sendTelegramMessage(reviewText, {
      chatId,
      replyMarkup: keyboard.inline_keyboard.length > 0 ? keyboard : undefined,
    });
    return;
  }

  // ── COMMAND: /users (List members) ──
  if (command === "/users") {
    const users = await listTelegramUsers();
    let textOut = `👥 <b>DANH SÁCH THÀNH VIÊN ĐIỀU PHỐI:</b>\n\n`;
    users.forEach((u, i) => {
      const badge = u.role === "ADMIN" ? "👑 Admin" : "👷 Nhân viên";
      const name = u.firstName ? `${u.firstName} ${u.lastName || ""}`.trim() : u.username || u.telegramId;
      textOut += `${i + 1}. <b>${name}</b> (@${u.username || "n/a"}) — ${badge}\n   ID: <code>${u.telegramId}</code>\n`;
    });
    await sendTelegramMessage(textOut, { chatId });
    return;
  }

  // ── COMMAND: /setrole (Admin Only) ──
  if (command === "/setrole") {
    if (!isAdmin) {
      await sendTelegramMessage(`⛔ Bạn không có quyền gán role. Lệnh này chỉ dành cho Admin.`, { chatId });
      return;
    }

    if (parts.length < 3) {
      await sendTelegramMessage(
        `ℹ️ <b>Cú pháp:</b> <code>/setrole &lt;@username hoặc Telegram_ID&gt; &lt;ADMIN | STAFF&gt;</code>\n<i>Ví dụ:</i> <code>/setrole @hoang_ql ADMIN</code>`,
        { chatId }
      );
      return;
    }

    const target = parts[1]!;
    const rawRole = parts[2]!;
    const normalizedRole = normalizeRole(rawRole);

    if (!normalizedRole) {
      await sendTelegramMessage(
        `❌ Vai trò "<code>${rawRole}</code>" không hợp lệ.\nChỉ chấp nhận: <code>ADMIN</code> (Quản lý) hoặc <code>STAFF</code> (Nhân viên).`,
        { chatId }
      );
      return;
    }

    const result = await setTelegramUserRole(target, normalizedRole);
    await sendTelegramMessage(result.message, { chatId });
    return;
  }

  // ── COMMAND: /order or /don (Tra cứu đơn hàng) ──
  if (command === "/order" || command === "/don") {
    const codeQuery = parts[1]?.toUpperCase().replace("#", "").trim();

    if (!codeQuery) {
      await sendTelegramMessage(`ℹ️ <b>Cú pháp:</b> <code>/order GOM-10</code>`, { chatId });
      return;
    }

    const orders = await listOrders();
    const found = orders.find((o) => formatOrderCode(o.orderSeq).toUpperCase() === codeQuery || o.id === codeQuery);

    if (!found) {
      await sendTelegramMessage(`❌ Không tìm thấy mẻ gốm <b>#${codeQuery}</b>.`, { chatId });
      return;
    }

    const stageLabel = STAGE_LABELS_VI[found.currentStage] || found.currentStage;
    const detailText = `📦 <b>THÔNG TIN MẺ GỐM #${formatOrderCode(found.orderSeq)}</b>
• <b>Trạng thái:</b> ${found.status}
• <b>Công đoạn hiện tại:</b> ${stageLabel}
• <b>Sản phẩm:</b> ${found.quantity} ${found.productType}
• <b>Men gốm:</b> ${found.glazeType} (Nung ${found.firingTempCelsius}°C)
• <b>Đất sét:</b> ~${found.clayEstimateKg} kg
• <b>Hạn hoàn thành:</b> ${found.deadlineDays ? `${found.deadlineDays} ngày` : "Không gấp"}
• <b>Mô tả gốc:</b> <i>"${found.rawDescription}"</i>`;

    const buttons: InlineKeyboardMarkup = { inline_keyboard: [] };

    // If order is in QC packaging stage, offer QC action buttons
    if (found.currentStage === "qc_packaging" && (found.status === "in_production" || found.status === "approved")) {
      buttons.inline_keyboard.push([
        { text: "✅ QC Đạt Chuẩn (0 lỗi)", callback_data: `qc_pass:${found.id}` },
        { text: "⚠️ QC Báo Lỗi", callback_data: `qc_fail_menu:${found.id}` },
      ]);
    }

    await sendTelegramMessage(detailText, {
      chatId,
      replyMarkup: buttons.inline_keyboard.length > 0 ? buttons : undefined,
    });
    return;
  }

  // ── COMMAND: /create or /new (Explicit AI Order Creation) ──
  if (command === "/create" || command === "/new" || command === "/order_create") {
    const description = parts.slice(1).join(" ").trim();
    if (!description || description.length < 10) {
      await sendTelegramMessage(
        `ℹ️ <b>Cú pháp tạo đơn:</b> <code>/create &lt;Mô tả yêu cầu đơn hàng&gt;</code>\n<i>Ví dụ:</i> <code>/create 200 lọ hoa men lam cao 35cm nung 1250 độ giao trong 10 ngày</code>`,
        { chatId }
      );
      return;
    }

    try {
      const waitMsg = await sendTelegramMessage(`🤖 <i>Đang gọi AI Gemini bóc tách đơn hàng: "${description}"...</i>`, { chatId });

      const extraction = await extractOrderInfo(description);
      const isSuccess = extraction.status === "active";
      const fields = isSuccess ? extraction.fields : null;

      const quantity = fields?.quantity || 100;
      const deadlineDays = fields?.deadlineDays ?? null;

      const feasibility = calculateFeasibility(quantity, deadlineDays);

      const hasMissing = !isSuccess || (fields?.missingFields && fields.missingFields.length > 0);
      const orderStatus = hasMissing ? "needs_input" : "ready_for_review";

      const createdOrder = await prisma.order.create({
        data: {
          rawDescription: description,
          aiRawResponse: extraction.aiRawResponse as object,
          productType: fields?.productType || "vase",
          quantity: quantity,
          pattern: fields?.pattern ?? null,
          glazeType: fields?.glazeType || "men lam",
          heightCm: fields?.heightCm ?? null,
          firingTempCelsius: fields?.firingTempCelsius || 1200,
          clayEstimateKg: fields?.clayEstimateKg || 50,
          deadlineDays: deadlineDays,
          priority: fields?.priority || "normal",
          currentStage: "forming",
          status: orderStatus,
          missingFields: hasMissing ? ((fields?.missingFields || (extraction as any).missingFields) as any) : null,
          warnings: fields?.warnings ? (fields.warnings as any) : null,
          feasibilityStatus: feasibility.status as any,
          feasibilityNote: feasibility.note,
        },
      });

      const orderCode = formatOrderCode(createdOrder.orderSeq);

      await prisma.productionLog.create({
        data: {
          orderId: createdOrder.id,
          actor: `${userName} (Telegram)`,
          actorType: "USER",
          action: orderStatus === "needs_input" ? "ORDER_CREATED_NEEDS_INPUT" : "ORDER_CREATED_READY_FOR_REVIEW",
          note: `Tạo qua lệnh /create. Bóc tách AI: ${quantity} ${fields?.productType || "gốm"}, men ${fields?.glazeType || "mặc định"}`,
        },
      });

      const responseText = `✨ <b>ĐÃ TIẾP NHẬN ĐƠN MỚI #${orderCode}</b>
• <b>Sản phẩm:</b> ${createdOrder.quantity} ${createdOrder.productType}
• <b>Men gốm:</b> ${createdOrder.glazeType} (Nung ${createdOrder.firingTempCelsius}°C)
• <b>Hạn hoàn thành:</b> ${createdOrder.deadlineDays ? `${createdOrder.deadlineDays} ngày` : "Không gấp"}
• <b>Đánh giá công suất:</b> ${feasibility.status === "feasible" ? "🟢 Khả thi" : "🟡 Gấp"}

<i>Đơn đã được lưu vào Cổng Kiểm Duyệt trên Web!</i>`;

      const buttons: InlineKeyboardMarkup = {
        inline_keyboard: [
          [
            { text: `✅ Duyệt #${orderCode} (Admin)`, callback_data: `approve:${createdOrder.id}` },
            { text: `❌ Từ chối`, callback_data: `reject:${createdOrder.id}` },
          ],
        ],
      };

      if (waitMsg) {
        await editTelegramMessageText(waitMsg.message_id, responseText, buttons, chatId);
      } else {
        await sendTelegramMessage(responseText, { chatId, replyMarkup: buttons });
      }
    } catch (err) {
      console.error("[telegram-bot] AI intake error:", err);
      await sendTelegramMessage(`❌ Lỗi khi bóc tách đơn hàng: ${err instanceof Error ? err.message : String(err)}`, { chatId });
    }
  }
}
