-- Whether a generation spent one of the owner's credits (refunded on failure).
ALTER TABLE "Generation" ADD COLUMN "creditCharged" BOOLEAN NOT NULL DEFAULT false;

-- A signed-in user's request for more generation credits, answered by an admin.
CREATE TABLE "CreditRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requested" INTEGER NOT NULL,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "grantedAmount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "CreditRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CreditRequest_status_createdAt_idx" ON "CreditRequest"("status", "createdAt");
CREATE INDEX "CreditRequest_userId_idx" ON "CreditRequest"("userId");

ALTER TABLE "CreditRequest" ADD CONSTRAINT "CreditRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
