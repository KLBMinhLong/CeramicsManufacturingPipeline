import { PrismaClient, type Stage } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_CAPACITIES: Record<Stage, { dailyCapacity: number; batchCapacity: number | null }> = {
  forming: { dailyCapacity: 100, batchCapacity: null },
  drying_trimming: { dailyCapacity: 150, batchCapacity: null },
  decorating: { dailyCapacity: 120, batchCapacity: null },
  glazing: { dailyCapacity: 150, batchCapacity: null },
  firing: { dailyCapacity: 200, batchCapacity: 200 },
  qc_packaging: { dailyCapacity: 200, batchCapacity: null },
};

async function main() {
  console.log("🌱 Seeding Workshop Capacity Configuration...");

  for (const [stepType, config] of Object.entries(DEFAULT_CAPACITIES)) {
    const stage = stepType as Stage;
    await prisma.capacityConfig.upsert({
      where: { stepType: stage },
      update: {
        dailyCapacity: config.dailyCapacity,
        batchCapacity: config.batchCapacity,
        active: true,
      },
      create: {
        stepType: stage,
        dailyCapacity: config.dailyCapacity,
        batchCapacity: config.batchCapacity,
        active: true,
      },
    });
    console.log(`  ✓ Seeded ${stage}: ${config.dailyCapacity} pieces/day`);
  }

  console.log("✅ Seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
