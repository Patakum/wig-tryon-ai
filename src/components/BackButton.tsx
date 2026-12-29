import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

type BackButtonProps = {
  /** The parent page. Back never depends on browser history. */
  href: string;
  label?: string;
  size?: number;
  className?: string;
};

export default function BackButton({
  href,
  label = 'חזרה',
  size = 24,
  className = 'inline-flex p-1 text-gray-800',
}: BackButtonProps) {
  return (
    <Link href={href} aria-label={label} className={className}>
      <ChevronLeft size={size} />
    </Link>
  );
}
