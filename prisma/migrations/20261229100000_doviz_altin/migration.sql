-- CreateEnum
CREATE TYPE "CashAssetKind" AS ENUM ('CURRENCY', 'GOLD', 'OTHER');

-- CreateEnum
CREATE TYPE "CashAssetTradeType" AS ENUM ('BUY', 'SELL');

-- CreateTable
CREATE TABLE "CashAsset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "CashAssetKind" NOT NULL DEFAULT 'OTHER',
    "unit" TEXT NOT NULL,
    "currency" "Currency",
    "currentPrice" DECIMAL(18,4),
    "priceDate" TIMESTAMP(3),
    "priceSource" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashAssetTrade" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "CashAssetTradeType" NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unitPrice" DECIMAL(18,4) NOT NULL,
    "place" TEXT,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CashAssetTrade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashAsset_name_key" ON "CashAsset"("name");

-- CreateIndex
CREATE INDEX "CashAssetTrade_assetId_date_idx" ON "CashAssetTrade"("assetId", "date");

-- AddForeignKey
ALTER TABLE "CashAssetTrade" ADD CONSTRAINT "CashAssetTrade_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "CashAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashAssetTrade" ADD CONSTRAINT "CashAssetTrade_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

