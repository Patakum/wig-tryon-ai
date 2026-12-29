'use client';

import { useState } from 'react';
import axios from 'axios';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';

type CreditRequestDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function CreditRequestDialog({
  open,
  onOpenChange,
}: CreditRequestDialogProps) {
  const [amount, setAmount] = useState('3');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const parsedAmount = Number(amount);
  const validAmount =
    Number.isInteger(parsedAmount) && parsedAmount >= 1 && parsedAmount <= 50;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setSent(false);
      setError(null);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setSending(true);
      setError(null);
      await axios.post('/api/credit-requests', {
        amount: parsedAmount,
        message: message.trim() || undefined,
      });
      setSent(true);
      setMessage('');
    } catch (err) {
      const code = axios.isAxiosError(err)
        ? err.response?.data?.error?.code
        : null;
      setError(
        code === 'CREDIT_REQUEST_PENDING'
          ? 'כבר שלחת בקשה והיא ממתינה לאישור המנהל.'
          : 'שליחת הבקשה נכשלה. אפשר לנסות שוב.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-center">בקשת קרדיטים נוספים</DialogTitle>
          <DialogDescription>
            {sent
              ? 'הבקשה נשלחה למנהל. כשהקרדיטים יתווספו אפשר ליצור תמונה נוספת.'
              : 'כמה קרדיטים תרצה לבקש? המנהל יחליט כמה להוסיף.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {sent ? null : (
            <>
              <label className="flex flex-col gap-1 text-sm">
                כמות קרדיטים (1 עד 50)
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                הודעה למנהל (לא חובה)
                <Input
                  type="text"
                  maxLength={500}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </label>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              {sent ? 'סגור' : 'לא עכשיו'}
            </Button>
            {sent ? null : (
              <Button type="submit" disabled={sending || !validAmount}>
                {sending ? 'שולח...' : 'שלח בקשה'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
