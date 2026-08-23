import { Router, type Request, type Response } from "express";
import { processTelegramUpdate, type TelegramUpdate } from "../services/telegram-bot.service.js";
import { listTelegramUsers, setTelegramUserRole, type TelegramRole } from "../services/telegram-user.service.js";

export const telegramRouter = Router();

/**
 * Webhook endpoint for Telegram in production
 */
telegramRouter.post("/webhook", async (req: Request, res: Response) => {
  // Optional secret token check if configured
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secretToken && req.headers["x-telegram-bot-api-secret-token"] !== secretToken) {
    return res.status(403).json({ error: "Forbidden: Invalid secret token" });
  }

  const update = req.body as TelegramUpdate;
  if (update && typeof update.update_id === "number") {
    // Process asynchronously and respond 200 OK immediately
    processTelegramUpdate(update).catch((err) => {
      console.error("[telegram-routes] Webhook process error:", err);
    });
  }

  res.status(200).send("OK");
});

/**
 * List all Telegram members and roles
 */
telegramRouter.get("/users", async (_req: Request, res: Response) => {
  const users = await listTelegramUsers();
  res.json(users);
});

/**
 * Update role of a Telegram member (Admin only)
 */
telegramRouter.post("/users/role", async (req: Request, res: Response) => {
  const { identifier, role } = req.body as { identifier: string; role: TelegramRole };
  if (!identifier || !role) {
    return res.status(400).json({ error: "Thiếu identifier (username/telegramId) hoặc role" });
  }

  const result = await setTelegramUserRole(identifier, role);
  if (!result.success) {
    return res.status(400).json({ error: result.message });
  }

  res.json(result);
});
