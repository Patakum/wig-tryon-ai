'use client';

import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import WigCard from '@/src/components/WigCard';
import type { Wig } from '@/src/types';

const AUTOPLAY_DELAY_MS = 3000;

export default function WigCarousel({ wigs }: { wigs: Wig[] }) {
  const [viewportRef] = useEmblaCarousel(
    { loop: true, direction: 'rtl', align: 'start' },
    [
      Autoplay({
        delay: AUTOPLAY_DELAY_MS,
        // Keep scrolling after a swipe; pause while the mouse rests on it.
        stopOnInteraction: false,
        stopOnMouseEnter: true,
      }),
    ],
  );

  return (
    // The padding sits outside the viewport so the slides line up with the two
    // columns of the grids below.
    <div className="px-4 py-6">
      <div
        ref={viewportRef}
        className="cursor-grab overflow-hidden active:cursor-grabbing"
        aria-roledescription="carousel"
      >
        {/* Spacing is per slide, so the loop seam keeps the same gap. */}
        <ul className="-ms-4 flex list-none touch-pan-y">
          {wigs.map((wig) => (
            <li key={wig.id} className="min-w-0 shrink-0 grow-0 basis-1/2 ps-4">
              <WigCard {...wig} href={`/wigs/${wig.id}`} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
