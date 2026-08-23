import cors from "cors";
import express from "express";
import { loadEnv } from "./config/env.js";
import { ordersErrorHandler } from "./controllers/orders.controller.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { alertsRouter, ordersRouter } from "./routes/orders.routes.js";
import { capacityRouter } from "./routes/capacity.routes.js";
import { telegramRouter } from "./routes/telegram.routes.js";
import { ensureCapacityConfigSeeded } from "./services/feasibility.service.js";
import { startTelegramPolling } from "./services/telegram-polling.service.js";

const env = loadEnv();
const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/orders", ordersRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/capacity", capacityRouter);
app.use("/api/telegram", telegramRouter);

app.use(notFoundHandler);
app.use(ordersErrorHandler);
app.use(errorHandler);

app.listen(env.PORT, async () => {
  try {
    await ensureCapacityConfigSeeded();
  } catch (err) {
    console.warn("CapacityConfig seeding skipped:", err);
  }

  // Start bidirectional Telegram long polling
  startTelegramPolling().catch((err) => {
    console.warn("[telegram-polling] Startup warning:", err);
  });

  console.log(`Backend listening on http://localhost:${env.PORT}`);
});
