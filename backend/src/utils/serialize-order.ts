import type { Order, StageLog, Alert, Rework, ProductionLog } from "@prisma/client";
import { formatOrderCode } from "../constants/stages.js";
import { PRODUCT_TYPE_MAP } from "../schemas/order.schema.js";

export type SerializedOrder = Omit<Order, "orderSeq"> & {
  orderCode: string;
  orderSeq: number;
  productTypeLabelVi: string;
};

export type SerializedOrderDetail = SerializedOrder & {
  stageLogs: StageLog[];
  alerts: Alert[];
  reworks: Rework[];
  productionLogs: ProductionLog[];
};

export function getProductTypeLabelVi(type: string): string {
  return PRODUCT_TYPE_MAP[type.toLowerCase()] || type;
}

export function serializeOrder(order: Order): SerializedOrder {
  const { orderSeq, productType, ...rest } = order;
  return {
    ...rest,
    productType,
    orderSeq,
    orderCode: formatOrderCode(orderSeq),
    productTypeLabelVi: getProductTypeLabelVi(productType),
  };
}

export function serializeOrderDetail(
  order: Order & {
    stageLogs: StageLog[];
    alerts: Alert[];
    reworks?: Rework[];
    productionLogs?: ProductionLog[];
  }
): SerializedOrderDetail {
  const { orderSeq, productType, stageLogs, alerts, reworks = [], productionLogs = [], ...rest } = order;
  return {
    ...rest,
    productType,
    orderSeq,
    orderCode: formatOrderCode(orderSeq),
    productTypeLabelVi: getProductTypeLabelVi(productType),
    stageLogs,
    alerts,
    reworks,
    productionLogs,
  };
}
