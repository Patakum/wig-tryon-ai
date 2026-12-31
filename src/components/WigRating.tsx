'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Star } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { WigRatingSummary } from '@/src/services/rating';

type Props = {
  wigId: string;
  initialRating: WigRatingSummary;
  isSignedIn: boolean;
  disabled?: boolean;
};

export default function WigRating({
  wigId,
  initialRating,
  isSignedIn,
  disabled = false,
}: Props) {
  const router = useRouter();
  const [rating, setRating] = useState(initialRating);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A signed-in user sees their own stars, everyone else sees the average.
  const filled = rating.mine ?? Math.round(rating.average ?? 0);

  async function handleRate(stars: number) {
    if (!isSignedIn) {
      router.push(`/login?next=${encodeURIComponent(`/wigs/${wigId}`)}`);
      return;
    }

    const previous = rating;
    setError(null);
    setRating({ ...rating, mine: stars });
    setIsSaving(true);

    try {
      const { data } = await axios.put<WigRatingSummary>(
        `/api/wigs/${encodeURIComponent(wigId)}/rating`,
        { stars },
      );
      setRating(data);
      router.refresh();
    } catch {
      setRating(previous);
      setError('לא הצלחנו לשמור את הדירוג. נסי שוב.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2">
        <div className="flex" role="group" aria-label="דירוג הפאה">
          {[1, 2, 3, 4, 5].map((stars) => (
            <button
              key={stars}
              type="button"
              onClick={() => handleRate(stars)}
              disabled={disabled || isSaving}
              aria-label={`דירוג ${stars} מתוך 5`}
              aria-pressed={rating.mine === stars}
              className="p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900"
            >
              <Star
                size={24}
                aria-hidden="true"
                className={cn(
                  stars <= filled
                    ? 'fill-yellow-400 text-yellow-400'
                    : 'text-gray-300',
                )}
              />
            </button>
          ))}
        </div>
        <span className="text-sm text-gray-500">
          {rating.average === null
            ? 'עדיין אין דירוגים'
            : `${rating.average.toFixed(1)} (${rating.count} דירוגים)`}
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
