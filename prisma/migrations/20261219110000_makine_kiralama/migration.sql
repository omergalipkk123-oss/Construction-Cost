-- AlterTable
ALTER TABLE "Machine" ADD COLUMN     "rentalRate" DECIMAL(18,2);

-- CreateTable
CREATE TABLE "MachineRental" (
    "id" TEXT NOT NULL,
    "machineId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "customer" TEXT NOT NULL,
    "quantity" DECIMAL(18,2) NOT NULL,
    "rate" DECIMAL(18,2) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(18,2) NOT NULL,
    "location" TEXT,
    "operator" TEXT,
    "description" TEXT,
    "entryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MachineRental_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MachineRental_entryId_key" ON "MachineRental"("entryId");

-- CreateIndex
CREATE INDEX "MachineRental_machineId_date_idx" ON "MachineRental"("machineId", "date");

-- CreateIndex
CREATE INDEX "MachineRental_customer_idx" ON "MachineRental"("customer");

-- AddForeignKey
ALTER TABLE "MachineRental" ADD CONSTRAINT "MachineRental_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineRental" ADD CONSTRAINT "MachineRental_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "MachineEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MachineRental" ADD CONSTRAINT "MachineRental_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
