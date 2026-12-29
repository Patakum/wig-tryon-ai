// Shared TypeScript types
interface Wig {
  id: string;
  name: string;
  imageUrl: string;
  price?: number | null;
  description?: string | null;
  stats?: WigStatsValues;
}

interface WigStatsValues {
  views: number;
  generations: number;
  likes: number;
}

interface UploadedPhoto {
  photoId: string;
  imageUrl: string;
}

export type { Wig, WigStatsValues, UploadedPhoto };