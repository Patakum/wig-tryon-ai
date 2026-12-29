import { Eye, Heart, Sparkles } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { WigStatsValues } from '@/src/types';

const ITEMS = [
  { key: 'views', label: 'צפיות', icon: Eye },
  { key: 'generations', label: 'מדידות', icon: Sparkles },
  { key: 'likes', label: 'לייקים', icon: Heart },
] as const;

export default function WigStats({
  stats,
  className,
}: {
  stats: WigStatsValues;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        'flex list-none items-center gap-3 text-xs text-muted-foreground',
        className,
      )}
    >
      {ITEMS.map(({ key, label, icon: Icon }) => (
        <li key={key} className="flex items-center gap-1" title={label}>
          <Icon size={14} aria-hidden="true" />
          <span>{stats[key]}</span>
          <span className="sr-only">{label}</span>
        </li>
      ))}
    </ul>
  );
}
