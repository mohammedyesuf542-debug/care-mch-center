CREATE TABLE "new_Appointment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "patientName" TEXT,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "serviceId" TEXT,
  "preferredDate" DATETIME,
  "preferredTime" TEXT,
  "seenAt" DATETIME,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Appointment_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_Appointment" ("id", "patientName", "phone", "email", "serviceId", "preferredDate", "preferredTime", "seenAt", "notes", "status", "createdAt")
SELECT "id", "patientName", "phone", "email", "serviceId", "preferredDate", "preferredTime", "seenAt", "notes", "status", "createdAt"
FROM "Appointment";
DROP TABLE "Appointment";
ALTER TABLE "new_Appointment" RENAME TO "Appointment";
CREATE INDEX "Appointment_status_createdAt_idx" ON "Appointment"("status", "createdAt");
CREATE INDEX "Appointment_serviceId_idx" ON "Appointment"("serviceId");
