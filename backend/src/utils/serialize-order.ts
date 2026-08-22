import type { Order, StageLog, Alert } from "@prisma/client";
import { formatOrderCode } from "../constants/stages.js";

export type SerializedOrder = Omit<Order, "orderSeq"> & {
  orderCode: string;
  orderSeq: number;
};

export type SerializedOrderDetail = SerializedOrder & {
  stageLogs: StageLog[];
  alerts: Alert[];
};

export function serializeOrder(order: Order): SerializedOrder {
  const { orderSeq, ...rest } = order;
  return {
    ...rest,
    orderSeq,
    orderCode: formatOrderCode(orderSeq),
  };
}

export function serializeOrderDetail(
  order: Order & { stageLogs: StageLog[]; alerts: Alert[] }
): SerializedOrderDetail {
  const { orderSeq, stageLogs, alerts, ...rest } = order;
  return {
    ...rest,
    orderSeq,
    orderCode: formatOrderCode(orderSeq),
    stageLogs,
    alerts,
  };
}
