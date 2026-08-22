-- CreateEnum
CREATE TYPE "Stage" AS ENUM ('forming', 'drying_trimming', 'decorating', 'glazing', 'firing', 'qc_packaging');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('normal', 'urgent');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('active', 'needs_review', 'completed');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('info', 'critical');

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "orderSeq" SERIAL NOT NULL,
    "rawDescription" TEXT NOT NULL,
    "aiRawResponse" JSONB,
    "productType" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "pattern" TEXT,
    "glazeType" TEXT NOT NULL,
    "heightCm" DOUBLE PRECISION,
    "firingTempCelsius" INTEGER NOT NULL,
    "clayEstimateKg" DOUBLE PRECISION NOT NULL,
    "deadlineDays" INTEGER,
    "priority" "Priority" NOT NULL DEFAULT 'normal',
    "currentStage" "Stage" NOT NULL DEFAULT 'forming',
    "status" "OrderStatus" NOT NULL DEFAULT 'active',
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageLog" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStage" "Stage",
    "toStage" "Stage" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "defectCount" INTEGER,
    "defectRate" DOUBLE PRECISION,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderSeq_key" ON "Order"("orderSeq");

-- CreateIndex
CREATE INDEX "Order_currentStage_idx" ON "Order"("currentStage");

-- CreateIndex
CREATE INDEX "Order_deletedAt_idx" ON "Order"("deletedAt");

-- CreateIndex
CREATE INDEX "StageLog_orderId_idx" ON "StageLog"("orderId");

-- CreateIndex
CREATE INDEX "Alert_orderId_idx" ON "Alert"("orderId");

-- AddForeignKey
ALTER TABLE "StageLog" ADD CONSTRAINT "StageLog_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
