-- AlterTable
ALTER TABLE "SaleContract" ADD COLUMN     "barterAmount" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "barterContractId" TEXT;

-- CreateIndex
CREATE INDEX "Expense_barterContractId_idx" ON "Expense"("barterContractId");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_barterContractId_fkey" FOREIGN KEY ("barterContractId") REFERENCES "SaleContract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
