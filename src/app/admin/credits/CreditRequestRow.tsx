'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';

type CreditRequestRowProps = {
  request: {
    id: string;
    name: string;
    email: string;
    balance: number;
    requested: number;
    message: string | null;
  };
};

export default function CreditRequestRow({ request }: CreditRequestRowProps) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(request.requested));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedAmount = Number(amount);
  const validAmount = Number.isInteger(parsedAmount) && parsedAmount >= 1;

  const submit = async (
    body: { action: 'approve'; amount: number } | { action: 'reject' },
  ) => {
    try {
      setBusy(true);
      setError(null);
      await axios.patch(`/api/admin/credit-requests/${request.id}`, body);
      router.refresh();
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? (err.response?.data?.error?.message ?? 'Request failed')
          : 'Request failed',
      );
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-3 pt-4">
        <div>
          <p className="font-medium">
            {request.name} ({request.email})
          </p>
          <p className="text-sm text-muted-foreground">
            Balance: {request.balance} · Requested: {request.requested}
          </p>
          {request.message ? (
            <p className="mt-1 text-sm">{request.message}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`amount-${request.id}`} className="text-sm">
            Credits to grant
          </label>
          <Input
            id={`amount-${request.id}`}
            type="number"
            min={1}
            max={1000}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="w-24"
          />
          <Button
            disabled={busy || !validAmount}
            onClick={() => submit({ action: 'approve', amount: parsedAmount })}
          >
            Grant
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => submit({ action: 'reject' })}
          >
            Reject
          </Button>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
