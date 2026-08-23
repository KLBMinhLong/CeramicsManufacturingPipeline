import { Router } from "express";
import {
  createOrder,
  deleteOrder,
  getAlerts,
  getOrder,
  getOrderFeasibility,
  getOrders,
  patchEditOrder,
  patchFillMissing,
  patchOrderStage,
  postApproveOrder,
  postOverrideFeasibility,
  postQcResult,
  postRejectOrder,
  postRework,
  postScrap,
} from "../controllers/orders.controller.js";

export const ordersRouter = Router();

ordersRouter.post("/", createOrder);
ordersRouter.get("/", getOrders);
ordersRouter.get("/:id", getOrder);
ordersRouter.get("/:id/feasibility", getOrderFeasibility);
ordersRouter.patch("/:id/stage", patchOrderStage);
ordersRouter.post("/:id/approve", postApproveOrder);
ordersRouter.post("/:id/reject", postRejectOrder);
ordersRouter.patch("/:id/edit", patchEditOrder);
ordersRouter.patch("/:id/fill-missing", patchFillMissing);
ordersRouter.post("/:id/override-feasibility", postOverrideFeasibility);
ordersRouter.post("/:id/rework", postRework);
ordersRouter.post("/:id/scrap", postScrap);
ordersRouter.post("/:id/qc-result", postQcResult);
ordersRouter.delete("/:id", deleteOrder);

export const alertsRouter = Router();
alertsRouter.get("/", getAlerts);
