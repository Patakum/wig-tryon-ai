'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

type BackButtonProps = {
  /** The parent page, and the fallback when useHistory has nothing to go back to. */
  href: string;
  useHistory?: boolean;
  label?: string;
  size?: number;
  className?: string;
};

// The Navigation API only counts entries from this site; history.length is the
// fallback for browsers without it.
function canGoBack() {
  const { navigation } = window as { navigation?: { canGoBack: boolean } };
  return navigation ? navigation.canGoBack : window.history.length > 1;
}

export default function BackButton({
  href,
  useHistory = false,
  label = 'חזרה',
  size = 24,
  className = 'inline-flex p-1 text-gray-800',
}: BackButtonProps) {
  const router = useRouter();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (useHistory && canGoBack()) {
      event.preventDefault();
      router.back();
    }
  }

  return (
    <Link
      href={href}
      aria-label={label}
      className={className}
      onClick={handleClick}
    >
      <ChevronLeft size={size} />
    </Link>
  );
}
