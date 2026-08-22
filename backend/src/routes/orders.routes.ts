import { Router } from "express";
import {
  createOrder,
  deleteOrder,
  getAlerts,
  getOrder,
  getOrders,
  patchOrderStage,
  postQcResult,
} from "../controllers/orders.controller.js";

export const ordersRouter = Router();

ordersRouter.post("/", createOrder);
ordersRouter.get("/", getOrders);
ordersRouter.get("/:id", getOrder);
ordersRouter.patch("/:id/stage", patchOrderStage);
ordersRouter.post("/:id/qc-result", postQcResult);
ordersRouter.delete("/:id", deleteOrder);

export const alertsRouter = Router();
alertsRouter.get("/", getAlerts);
