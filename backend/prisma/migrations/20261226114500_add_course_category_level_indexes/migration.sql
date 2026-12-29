-- CreateIndex
CREATE INDEX "Course_category_level_idx" ON "Course"("category", "level");

-- CreateIndex
CREATE INDEX "Course_level_idx" ON "Course"("level");
