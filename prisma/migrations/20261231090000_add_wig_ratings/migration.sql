CREATE TABLE "WigRating" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wigId" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WigRating_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WigRating_userId_wigId_key" ON "WigRating"("userId", "wigId");
CREATE INDEX "WigRating_wigId_idx" ON "WigRating"("wigId");

ALTER TABLE "WigRating" ADD CONSTRAINT "WigRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WigRating" ADD CONSTRAINT "WigRating_wigId_fkey" FOREIGN KEY ("wigId") REFERENCES "Wig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
