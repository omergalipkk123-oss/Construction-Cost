-- CreateEnum
CREATE TYPE "WageType" AS ENUM ('DAILY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "EmployeePaymentType" AS ENUM ('ADVANCE', 'SALARY', 'OTHER');

-- CreateEnum
CREATE TYPE "ChequeDirection" AS ENUM ('RECEIVED', 'GIVEN');

-- CreateEnum
CREATE TYPE "ChequeKind" AS ENUM ('CHEQUE', 'NOTE');

-- CreateEnum
CREATE TYPE "ChequeState" AS ENUM ('PORTFOLIO', 'DEPOSITED', 'ENDORSED', 'CLEARED', 'BOUNCED', 'CANCELLED');

-- AlterTable
ALTER TABLE "CashAsset" ADD COLUMN     "marketCode" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "employeePaymentId" TEXT;

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "identityNo" TEXT,
    "trade" TEXT,
    "wageType" "WageType" NOT NULL DEFAULT 'DAILY',
    "wage" DECIMAL(18,2) NOT NULL,
    "overtimeRate" DECIMAL(18,2),
    "projectId" TEXT,
    "startDate" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "projectId" TEXT,
    "date" DATE NOT NULL,
    "days" DECIMAL(3,2) NOT NULL,
    "overtimeHours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePayment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "EmployeePaymentType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "projectId" TEXT,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "EmployeePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cheque" (
    "id" TEXT NOT NULL,
    "direction" "ChequeDirection" NOT NULL,
    "kind" "ChequeKind" NOT NULL DEFAULT 'CHEQUE',
    "number" TEXT,
    "bank" TEXT,
    "branch" TEXT,
    "drawer" TEXT,
    "counterparty" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'TRY',
    "issueDate" DATE,
    "dueDate" DATE NOT NULL,
    "status" "ChequeState" NOT NULL DEFAULT 'PORTFOLIO',
    "statusDate" DATE,
    "endorsedTo" TEXT,
    "projectId" TEXT,
    "bankTransactionId" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Cheque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Employee_active_name_idx" ON "Employee"("active", "name");

-- CreateIndex
CREATE INDEX "Attendance_projectId_date_idx" ON "Attendance"("projectId", "date");

-- CreateIndex
CREATE INDEX "Attendance_date_idx" ON "Attendance"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_employeeId_date_key" ON "Attendance"("employeeId", "date");

-- CreateIndex
CREATE INDEX "EmployeePayment_employeeId_date_idx" ON "EmployeePayment"("employeeId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Cheque_bankTransactionId_key" ON "Cheque"("bankTransactionId");

-- CreateIndex
CREATE INDEX "Cheque_direction_status_dueDate_idx" ON "Cheque"("direction", "status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_employeePaymentId_key" ON "Expense"("employeePaymentId");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_employeePaymentId_fkey" FOREIGN KEY ("employeePaymentId") REFERENCES "EmployeePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePayment" ADD CONSTRAINT "EmployeePayment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePayment" ADD CONSTRAINT "EmployeePayment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePayment" ADD CONSTRAINT "EmployeePayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_bankTransactionId_fkey" FOREIGN KEY ("bankTransactionId") REFERENCES "BankTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cheque" ADD CONSTRAINT "Cheque_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Önerilen döviz / altın türlerine piyasa fiyat kodu
UPDATE "CashAsset" SET "marketCode" = 'USD' WHERE "name" = 'Amerikan doları' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'EUR' WHERE "name" = 'Euro' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'GBP' WHERE "name" = 'Sterlin' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'gram-altin' WHERE "name" = 'Gram altın (24 ayar)' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'ceyrek-altin' WHERE "name" = 'Çeyrek altın' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'yarim-altin' WHERE "name" = 'Yarım altın' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'tam-altin' WHERE "name" = 'Tam altın' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = 'cumhuriyet-altini' WHERE "name" = 'Cumhuriyet altını' AND "marketCode" IS NULL;
UPDATE "CashAsset" SET "marketCode" = '22-ayar-bilezik' WHERE "name" = '22 ayar bilezik' AND "marketCode" IS NULL;
