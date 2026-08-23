import { prisma } from "../src/db/prisma.js";

async function test() {
  const users = await (prisma as any).$queryRawUnsafe(`SELECT * FROM "TelegramUser"`);
  console.log("Telegram users in DB:", users);
  await prisma.$disconnect();
}

test().catch(console.error);
