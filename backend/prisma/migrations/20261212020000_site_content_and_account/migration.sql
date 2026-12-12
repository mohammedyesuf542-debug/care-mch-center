ALTER TABLE "AdminUser" ADD COLUMN "username" TEXT;
ALTER TABLE "AdminUser" ADD COLUMN "credentialVersion" INTEGER NOT NULL DEFAULT 0;
UPDATE "AdminUser" SET "username" = CASE WHEN "email" = 'admin@caremch.com' THEN 'clinic-admin' ELSE 'admin-' || lower("id") END;
CREATE UNIQUE INDEX "AdminUser_username_key" ON "AdminUser"("username");

ALTER TABLE "Doctor" ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "Service" ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "Service" ADD COLUMN "priceInfoAm" TEXT;
ALTER TABLE "Facility" ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "HealthTip" ADD COLUMN "photoUrl" TEXT;

CREATE TABLE "SiteContent" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "section" TEXT NOT NULL,
  "labelEn" TEXT NOT NULL,
  "labelAm" TEXT NOT NULL,
  "valueEn" TEXT NOT NULL,
  "valueAm" TEXT NOT NULL,
  "updatedAt" DATETIME NOT NULL
);
CREATE INDEX "SiteContent_section_key_idx" ON "SiteContent"("section", "key");

