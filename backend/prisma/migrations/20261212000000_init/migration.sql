CREATE TABLE "AdminUser" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'ADMIN',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Service" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "titleEn" TEXT NOT NULL,
  "titleAm" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "descriptionEn" TEXT NOT NULL,
  "descriptionAm" TEXT NOT NULL,
  "priceInfo" TEXT,
  "durationMinutes" INTEGER NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "displayOrder" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "Appointment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "patientName" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "serviceId" TEXT NOT NULL,
  "preferredDate" DATETIME NOT NULL,
  "preferredTime" TEXT NOT NULL,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Appointment_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "HealthTip" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "titleEn" TEXT NOT NULL,
  "titleAm" TEXT NOT NULL,
  "summaryEn" TEXT NOT NULL,
  "summaryAm" TEXT NOT NULL,
  "contentEn" TEXT NOT NULL,
  "contentAm" TEXT NOT NULL,
  "tag" TEXT NOT NULL,
  "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");
CREATE INDEX "Service_isActive_displayOrder_idx" ON "Service"("isActive", "displayOrder");
CREATE INDEX "Appointment_status_createdAt_idx" ON "Appointment"("status", "createdAt");
CREATE INDEX "Appointment_serviceId_idx" ON "Appointment"("serviceId");
CREATE INDEX "HealthTip_publishedAt_idx" ON "HealthTip"("publishedAt");
