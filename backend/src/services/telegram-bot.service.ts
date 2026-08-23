import type { Stage } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { STAGE_LABELS_VI, STAGE_ORDER, formatOrderCode } from "../constants/stages.js";
import {
  advanceStage,
  approveOrder,
  getOrderById,
  initiateRework,
  listOrders,
  recordScrap,
  rejectOrder,
} from "./orders.service.js";
import {
  getOrRegisterTelegramUser,
  listTelegramUsers,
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
import { serializeOrder } from "../utils/serialize-order.js";

// Telegram types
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

    // 2. Handle Text Message or Command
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
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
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
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
      }
    } catch (err) {
      await answerTelegramCallbackQuery(queryId, `❌ Lỗi chuyển bước: ${err instanceof Error ? err.message : String(err)}`, true);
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

      const reworkQty = Math.max(1, order.alerts?.[0]?.defectCount || 10);
      await initiateRework(orderId!, reworkQty, targetStage, `Điều phối làm lại qua Telegram bởi ${userName}`);

      const stageName = STAGE_LABELS_VI[targetStage] || targetStage;
      await answerTelegramCallbackQuery(queryId, `🔄 Đã điều phối làm lại ${reworkQty} cái về bước "${stageName}"!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🔄 <b>ĐÃ XỬ LÝ LÀM LẠI (REWORK):</b>\n• Chuyển lùi về: ${stageName} (${reworkQty} cái)\n• Quyết định bởi: ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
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

      const scrapQty = Math.max(1, order.alerts?.[0]?.defectCount || 10);
      await recordScrap(orderId!, scrapQty, `Xác nhận hủy phế phẩm qua Telegram bởi ${userName}`);

      await answerTelegramCallbackQuery(queryId, `🗑️ Đã ghi nhận hủy ${scrapQty} phế phẩm mẻ #${formatOrderCode(order.orderSeq)}!`, false);

      if (message) {
        const updatedText = `${message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n🗑️ <b>ĐÃ XÁC NHẬN HỦY PHẾ PHẨM (SCRAP):</b>\n• Hủy: ${scrapQty} cái (Không thể sửa chữa)\n• Quyết định bởi: ${userName} (Admin)\n⏱ <i>Lúc: ${new Date().toLocaleTimeString("vi-VN")}</i>`;
        await editTelegramMessageText(message.message_id, updatedText, undefined, message.chat.id);
      }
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

  // ── COMMAND: /start or /myid or /info ──
  if (text.startsWith("/start") || text.startsWith("/myid") || text.startsWith("/info")) {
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

<b>Các lệnh hữu ích:</b>
• <code>/chuyen</code> hoặc <code>/status</code>: Xem tiến độ chuyền 6 công đoạn
• <code>/review</code> hoặc <code>/duyet</code>: Xem danh sách đơn chờ duyệt
• <code>/don GOM-10</code>: Tra cứu chi tiết một mẻ gốm
• <code>/users</code>: Xem danh sách thành viên xưởng (Admin)`;

    await sendTelegramMessage(replyText, { chatId });
    return;
  }

  // ── COMMAND: /help ──
  if (text.startsWith("/help")) {
    const helpText = `📖 <b>HƯỚNG DẪN ĐIỀU PHỐI QUA TELEGRAM</b>

1️⃣ <b>Tra cứu chuyền:</b> Gõ <code>/chuyen</code> hoặc <code>/status</code>
2️⃣ <b>Duyệt đơn mới (Admin):</b> Gõ <code>/review</code> hoặc bấm nút [✅ Duyệt] trên thông báo
3️⃣ <b>Chuyển công đoạn (Mọi người):</b> Bấm nút [➡️ Chuyển sang: ...] trên thông báo
4️⃣ <b>Gán quyền nhân viên (Admin):</b> Gõ <code>/setrole @username STAFF</code> hoặc <code>/setrole 123456789 ADMIN</code>
5️⃣ <b>Tạo đơn hàng bằng ngôn ngữ tự nhiên:</b> Nhắn tin trực tiếp yêu cầu của khách (VD: <i>"Làm 200 lọ hoa men rạn nung 1200 độ cao 30cm giao 10 ngày"</i>), AI sẽ tự động bóc tách!`;

    await sendTelegramMessage(helpText, { chatId });
    return;
  }

  // ── COMMAND: /status or /chuyen (Chuyền sản xuất) ──
  if (text.startsWith("/status") || text.startsWith("/chuyen")) {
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

  // ── COMMAND: /review or /duyet (Đơn chờ duyệt) ──
  if (text.startsWith("/review") || text.startsWith("/duyet")) {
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
  if (text.startsWith("/users") || text.startsWith("/thanhvien")) {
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
  if (text.startsWith("/setrole")) {
    if (!isAdmin) {
      await sendTelegramMessage(`⛔ Bạn không có quyền gán role. Lệnh này chỉ dành cho Admin.`, { chatId });
      return;
    }

    const parts = text.split(/\s+/);
    if (parts.length < 3) {
      await sendTelegramMessage(
        `ℹ️ <b>Cú pháp:</b> <code>/setrole &lt;@username hoặc Telegram_ID&gt; &lt;ADMIN | STAFF&gt;</code>\n<i>Ví dụ:</i> <code>/setrole @hoang_ql ADMIN</code>`,
        { chatId }
      );
      return;
    }

    const target = parts[1]!;
    const roleArg = parts[2]!.toUpperCase();

    if (roleArg !== "ADMIN" && roleArg !== "STAFF") {
      await sendTelegramMessage(`❌ Vai trò không hợp lệ. Chỉ chấp nhận: <code>ADMIN</code> hoặc <code>STAFF</code>`, { chatId });
      return;
    }

    const result = await setTelegramUserRole(target, roleArg);
    await sendTelegramMessage(result.message, { chatId });
    return;
  }

  // ── COMMAND: /don (Tra cứu đơn hàng) ──
  if (text.startsWith("/don")) {
    const parts = text.split(/\s+/);
    const codeQuery = parts[1]?.toUpperCase().replace("#", "").trim();

    if (!codeQuery) {
      await sendTelegramMessage(`ℹ️ <b>Cú pháp:</b> <code>/don GOM-10</code>`, { chatId });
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

    await sendTelegramMessage(detailText, { chatId });
    return;
  }

  // ── NATURAL LANGUAGE ORDER INTAKE (AI Gemini Extraction) ──
  if (
    text.length >= 15 &&
    (text.toLowerCase().includes("bình") ||
      text.toLowerCase().includes("lọ") ||
      text.toLowerCase().includes("chén") ||
      text.toLowerCase().includes("bát") ||
      text.toLowerCase().includes("đĩa") ||
      text.toLowerCase().includes("ấm") ||
      text.toLowerCase().includes("tạo đơn") ||
      text.toLowerCase().includes("đặt hàng"))
  ) {
    try {
      const waitMsg = await sendTelegramMessage(`🤖 <i>Đang gọi AI Gemini bóc tách đơn hàng từ tin nhắn...</i>`, { chatId });

      const extraction = await extractOrderInfo(text);
      const isSuccess = extraction.status === "active";
      const fields = isSuccess ? extraction.fields : null;

      const quantity = fields?.quantity || 100;
      const deadlineDays = fields?.deadlineDays ?? null;

      const feasibility = calculateFeasibility(quantity, deadlineDays);

      const hasMissing = !isSuccess || (fields?.missingFields && fields.missingFields.length > 0);
      const orderStatus = hasMissing ? "needs_input" : "ready_for_review";

      const createdOrder = await prisma.order.create({
        data: {
          rawDescription: text,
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
          note: `Tiếp nhận qua tin nhắn Telegram. Bóc tách AI: ${quantity} ${fields?.productType || "gốm"}, men ${fields?.glazeType || "mặc định"}`,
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
