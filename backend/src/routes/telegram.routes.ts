import { Router } from "express";
import { handleTelegramWebhook } from "../controllers/telegram.controller.js";

export const telegramRouter = Router();

// Telegram sẽ gửi POST request tới endpoint này
telegramRouter.post("/webhook", handleTelegramWebhook);
