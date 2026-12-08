-- Demo mode: temporary users created without an account, removed by a cleanup cron.
ALTER TABLE "User" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "User_isDemo_createdAt_idx" ON "User"("isDemo", "createdAt");
