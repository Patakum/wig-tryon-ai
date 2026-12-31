ALTER TABLE "Wig" ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Wig" ADD COLUMN "generationCount" INTEGER NOT NULL DEFAULT 0;

-- Count the try-ons that still exist from before this counter.
UPDATE "Wig" SET "generationCount" = (
  SELECT COUNT(*) FROM "Generation"
  WHERE "Generation"."wigId" = "Wig"."id" AND "Generation"."status" = 'completed'
);
