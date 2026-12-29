import type { ComponentProps } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getOptionalUser } from '@/src/lib/api/auth';
import { isFavorite } from '@/src/services/favorite';
import { getWig } from '@/src/services/wig';
import WigDetailClient from './WigDetailClient';
import WigActionButtons from './WigActionButtons';
import WigGallery from './WigGallery';
import WigViewTracker from './WigViewTracker';
import WigStats from '@/src/components/WigStats';
import type { WigStatsValues } from '@/src/types';
import PageContainer from '@/src/components/PageContainer';

function ProductImage({
  photos,
  alt,
  favorite,
}: {
  photos: ComponentProps<typeof WigGallery>['photos'];
  alt: string;
  favorite: ComponentProps<typeof WigDetailClient>;
}) {
  return (
    <figure className="relative w-full bg-gray-50">
      <WigDetailClient {...favorite} />
      <WigGallery photos={photos} alt={alt} />
    </figure>
  );
}

function ProductInfo({
  name,
  description,
  wigPrice,
  color,
  length,
  material,
  stats,
}: {
  stats: WigStatsValues;
  name: string;
  description?: string | null;
  wigPrice?: number | string | null;
  color?: string | null;
  length?: string | null;
  material?: string | null;
}) {
  return (
    <section className="px-2 pt-5 pb-4 space-y-2">
      <h1 className="text-2xl font-semibold text-gray-900 mb-3">{name}</h1>

      <WigStats stats={stats} className="gap-4 text-sm" />

      <div className="flex items-center gap-2 mb-5">
        <div className="flex items-center gap-1">
          <span className="text-yellow-400">★</span>
          <span className="font-semibold text-gray-900">5.0</span>
        </div>
        <span className="text-gray-500 text-sm">(57 ביקורות)</span>
      </div>

      {description && (
        <p className="text-gray-700 text-sm leading-relaxed">
          <span className="font-semibold">תיאור:</span> {description}
        </p>
      )}

      {color && (
        <p className="text-gray-700 text-sm leading-relaxed">
          <span className="font-semibold">צבע:</span> {color}
        </p>
      )}

      {length && (
        <p className="text-gray-700 text-sm leading-relaxed">
          <span className="font-semibold">אורך:</span> {length}
        </p>
      )}

      {material && (
        <p className="text-gray-700 text-sm leading-relaxed">
          <span className="font-semibold">חומר:</span> {material}
        </p>
      )}

      {wigPrice && (
        <p className="text-gray-700 text-sm leading-relaxed">
          <span className="font-semibold">מחיר:</span> ₪{wigPrice}
        </p>
      )}
    </section>
  );
}

export default async function WigDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ wigId: string }>;
  searchParams: Promise<{ favorite?: string }>;
}) {
  const [{ wigId }, { favorite }] = await Promise.all([params, searchParams]);
  const [wig, user] = await Promise.all([getWig(wigId), getOptionalUser()]);

  if (!wig) {
    notFound();
  }

  const initialFavorited = user ? await isFavorite(user.id, wig.id) : false;

  return (
    <PageContainer className="p-4">
      <ProductImage
        photos={wig.photos}
        alt={wig.name}
        favorite={{
          wigId: wig.id,
          initialFavorited,
          isSignedIn: user !== null,
          autoFavorite: favorite === '1',
          canFavorite: !wig.archivedAt,
        }}
      />
      <ProductInfo
        name={wig.name}
        description={wig.description}
        wigPrice={wig.price}
        color={wig.color}
        length={wig.length}
        material={wig.material}
        stats={wig.stats}
      />
      {!wig.archivedAt && <WigViewTracker wigId={wig.id} />}
      <div className="h-36"></div>

      {wig.archivedAt ? (
        <div className="fixed bottom-0 left-0 right-0 border-t border-gray-200 bg-white px-6 py-4 text-center">
          <p className="mb-2 text-sm text-gray-700">הפאה הזו כבר לא זמינה.</p>
          <Link href="/catalog" className="text-sm underline">
            לקטלוג הפאות
          </Link>
        </div>
      ) : (
        <WigActionButtons wigId={wig.id} />
      )}
    </PageContainer>
  );
}
