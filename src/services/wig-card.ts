// Shared shape of a wig shown on a card, with its public counters.
export const WIG_CARD_SELECT = {
  id: true,
  name: true,
  imageUrl: true,
  price: true,
  viewCount: true,
  generationCount: true,
  _count: { select: { favorites: true } },
} as const;

type WigCardRow = {
  id: string;
  name: string;
  imageUrl: string;
  price: number | null;
  viewCount: number;
  generationCount: number;
  _count: { favorites: number };
};

export function toWigCard({
  viewCount,
  generationCount,
  _count,
  ...wig
}: WigCardRow) {
  return {
    ...wig,
    stats: {
      views: viewCount,
      generations: generationCount,
      likes: _count.favorites,
    },
  };
}
