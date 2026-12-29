CREATE TABLE "LearningActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningActivity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LearningActivity_userId_activityDate_key"
ON "LearningActivity"("userId", "activityDate");

CREATE INDEX "LearningActivity_userId_activityDate_idx"
ON "LearningActivity"("userId", "activityDate");

ALTER TABLE "LearningActivity"
ADD CONSTRAINT "LearningActivity_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;