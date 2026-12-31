'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import axios from 'axios';
import { Coins, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import CreditRequestDialog from '@/src/components/CreditRequestDialog';
import { Button } from '@/src/components/ui/button';
import { authClient } from '@/src/lib/auth-client';
import { cn } from '@/src/lib/utils';

type Balance = { guest: boolean; unlimited: boolean; credits: number | null };

export default function CreditBalance() {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [balance, setBalance] = useState<Balance | null>(null);
  // Remembers the page it was opened on, so navigating away closes it.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const open = openPath === pathname;

  // Refetched on navigation and on open so spending and admin grants show up.
  useEffect(() => {
    if (isPending) return;

    let active = true;
    axios
      .get<Balance>('/api/credits')
      .then(({ data }) => active && setBalance(data))
      .catch(() => active && setBalance(null));

    return () => {
      active = false;
    };
  }, [pathname, userId, isPending, open]);

  if (!balance) return null;

  const { guest, unlimited, credits } = balance;
  const empty = !unlimited && credits === 0;
  const count = unlimited ? '∞' : String(credits);

  const title = guest ? 'יצירות חינם לאורח' : 'הקרדיטים שלך';
  const hint = unlimited
    ? 'יש לך יצירות ללא הגבלה.'
    : guest
      ? empty
        ? 'ניצלת את היצירה החינמית. אפשר להתחבר כדי להמשיך.'
        : 'אפשר ליצור תמונה אחת בלי להתחבר.'
      : empty
        ? 'נגמרו הקרדיטים. אפשר לבקש עוד מהמנהל.'
        : 'כל תמונה שנוצרת משתמשת בקרדיט אחד.';

  return (
    <>
      <Popover.Root
        open={open}
        onOpenChange={(next) => setOpenPath(next ? pathname : null)}
      >
        <Popover.Trigger
          aria-label={`${title}: ${unlimited ? 'ללא הגבלה' : credits}`}
          className="fixed bottom-36 right-4 z-40 flex size-14 items-center justify-center rounded-full border border-stone-200 bg-white shadow-lg transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900"
        >
          <Coins size={26} aria-hidden="true" className="text-amber-500" />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -left-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white',
              empty ? 'bg-red-600' : 'bg-gray-900',
            )}
          >
            {count}
          </span>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            side="top"
            align="end"
            sideOffset={12}
            collisionPadding={12}
            dir="rtl"
            className="z-50 w-64 rounded-2xl border border-stone-200 bg-white p-4 text-gray-900 shadow-xl outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm text-muted-foreground">{title}</p>
              <Popover.Close
                aria-label="סגירה"
                className="-m-1 rounded-full p-1 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900"
              >
                <X size={16} aria-hidden="true" />
              </Popover.Close>
            </div>
            <p className={cn('text-3xl font-semibold', empty && 'text-red-600')}>
              {unlimited ? 'ללא הגבלה' : credits}
            </p>
            <p className="mt-1 text-sm">{hint}</p>

            {guest ? (
              <Button asChild className="mt-3 w-full">
                <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
                  התחברות
                </Link>
              </Button>
            ) : unlimited ? null : (
              <Button
                type="button"
                variant={empty ? 'default' : 'outline'}
                className="mt-3 w-full"
                onClick={() => {
                  setOpenPath(null);
                  setRequesting(true);
                }}
              >
                בקשת קרדיטים
              </Button>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <CreditRequestDialog open={requesting} onOpenChange={setRequesting} />
    </>
  );
}
