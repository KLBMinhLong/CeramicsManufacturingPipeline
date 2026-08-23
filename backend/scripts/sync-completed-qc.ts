import { prisma } from "../src/db/prisma.js";

async function main() {
  const orders = await prisma.order.findMany({
    where: {
      currentStage: "qc_packaging",
      status: "in_production",
      deletedAt: null,
    },
    include: {
      alerts: true,
      productionLogs: true,
    },
  });

  console.log(`Found ${orders.length} orders at qc_packaging in production.`);

  for (const o of orders) {
    const hasPassedQc = o.productionLogs.some((l) => l.action === "QC_PASSED") ||
                         o.alerts.some((a) => a.severity === "info");

    if (hasPassedQc) {
      const defectCount = o.alerts[0]?.defectCount ?? 0;
      const passedQuantity = Math.max(0, o.quantity - defectCount);
      await prisma.order.update({
        where: { id: o.id },
        data: {
          status: "completed",
          passedQuantity,
          scrapQuantity: defectCount,
        },
      });
      console.log(`Updated Order #${o.orderSeq} (${o.id}) -> completed (${passedQuantity}/${o.quantity} passed).`);
    }
  }

  // Sync actorType for human actors
  const humanLogs = await prisma.productionLog.updateMany({
    where: {
      actor: {
        notIn: ["Hệ thống AI Gemini", "Hệ thống"],
      },
    },
    data: {
      actorType: "USER",
    },
  });
  console.log(`Updated ${humanLogs.count} production logs to actorType USER.`);
}

main().finally(() => prisma.$disconnect());
