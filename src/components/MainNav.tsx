import Link from 'next/link';
import { Heart, History, Search, ShoppingBag } from 'lucide-react';
import NavDrawer from '@/src/components/NavDrawer';
import { cn } from '@/src/lib/utils';

const LINK_CLASS =
  'flex size-11 items-center justify-center transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current rounded-full';
const ICON_SIZE = 22;

type MainNavProps = {
  // "full" shows the quick-access icons (home page); "compact" keeps the
  // header clean and leaves everything else to the menu drawer.
  variant?: 'full' | 'compact';
};

export default function MainNav({ variant = 'compact' }: MainNavProps) {
  // The full variant sits on the hero photo, so its icons are white.
  const color =
    variant === 'full' ? 'text-white drop-shadow-md' : 'text-gray-800';
  const linkClass = cn(LINK_CLASS, color);

  return (
    <nav aria-label="פעולות מהירות">
      <ul className="flex items-center list-none">
        <li>
          <NavDrawer className={color} />
        </li>
        <li>
          <Link href="/catalog#search" aria-label="חיפוש" className={linkClass}>
            <Search size={ICON_SIZE} aria-hidden="true" />
          </Link>
        </li>
        {variant === 'full' && (
          <>
            <li>
              <Link href="/favorites" aria-label="המועדפים שלי" className={linkClass}>
                <Heart size={ICON_SIZE} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link href="/my-try-ons" aria-label="הניסיונות שלי" className={linkClass}>
                <History size={ICON_SIZE} aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link href="/cart" aria-label="עגלה" className={linkClass}>
                <ShoppingBag size={ICON_SIZE} aria-hidden="true" />
              </Link>
            </li>
          </>
        )}
      </ul>
    </nav>
  );
}
