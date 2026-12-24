CREATE TABLE "AdminSetting" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "settings" JSONB NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdminSetting_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminSetting_updatedById_idx"
ON "AdminSetting"("updatedById");

CREATE INDEX "AdminSetting_updatedAt_idx"
ON "AdminSetting"("updatedAt");

ALTER TABLE "AdminSetting"
ADD CONSTRAINT "AdminSetting_updatedById_fkey"
FOREIGN KEY ("updatedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
