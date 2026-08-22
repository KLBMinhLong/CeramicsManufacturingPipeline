import cors from "cors";
import express from "express";
import { loadEnv } from "./config/env.js";
import { ordersErrorHandler } from "./controllers/orders.controller.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { alertsRouter, ordersRouter } from "./routes/orders.routes.js";

const env = loadEnv();
const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/orders", ordersRouter);
app.use("/api/alerts", alertsRouter);

app.use(notFoundHandler);
app.use(ordersErrorHandler);
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`Backend listening on http://localhost:${env.PORT}`);
});
