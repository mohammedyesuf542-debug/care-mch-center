CREATE TABLE "Doctor" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "nameEn" TEXT NOT NULL,
  "nameAm" TEXT NOT NULL,
  "roleEn" TEXT NOT NULL,
  "roleAm" TEXT NOT NULL,
  "specialtyEn" TEXT NOT NULL,
  "specialtyAm" TEXT NOT NULL,
  "bioEn" TEXT NOT NULL,
  "bioAm" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "displayOrder" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "Facility" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "nameEn" TEXT NOT NULL,
  "nameAm" TEXT NOT NULL,
  "categoryEn" TEXT NOT NULL,
  "categoryAm" TEXT NOT NULL,
  "descriptionEn" TEXT NOT NULL,
  "descriptionAm" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "displayOrder" INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX "Doctor_isActive_displayOrder_idx" ON "Doctor"("isActive", "displayOrder");
CREATE INDEX "Facility_isActive_displayOrder_idx" ON "Facility"("isActive", "displayOrder");
