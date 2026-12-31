import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/src/components/ui/button';

interface SectionHeaderProps {
  title: string;
  viewAllLink?: string;
}

export default function SectionHeader({
  title,
  viewAllLink,
}: SectionHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4 border-b bg-secondary border-stone-200 px-4 py-3">
      <h2 className="text-xs font-bold uppercase tracking-widest text-stone-700">
        {title}
      </h2>
      {viewAllLink && (
        <Button asChild size="sm" className="shrink-0">
          <Link href={viewAllLink}>
            לראות את כל המוצרים
            <ChevronLeft aria-hidden="true" />
          </Link>
        </Button>
      )}
    </header>
  );
}
