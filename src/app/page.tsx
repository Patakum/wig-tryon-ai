import WigCard from '@/src/components/WigCard';
import {
  getCheapestWigs,
  getLatestWigs,
  getMostLikedWigs,
} from '@/src/services/wig';
import { Wig } from '@/src/types';
import Footer from '../components/Footer';
import HeroSection from './HeroSection';
import PageContainer from '@/src/components/PageContainer';
import SectionHeader from '@/src/components/SectionHeader';
import WigCarousel from '@/src/components/WigCarousel';

// Likes, prices and new wigs change at runtime, so never prerender this page.
export const dynamic = 'force-dynamic';

function WigSection({ title, wigs }: { title: string; wigs: Wig[] }) {
  if (wigs.length === 0) return null;

  return (
    <section>
      <SectionHeader title={title} />
      <ul className="grid grid-cols-2 gap-4 px-4 py-6 list-none">
        {wigs.map((wig) => (
          <li key={wig.id}>
            <WigCard {...wig} href={`/wigs/${wig.id}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function Home() {
  const [mostLiked, cheapest, latest] = await Promise.all([
    getMostLikedWigs(5),
    getCheapestWigs(4),
    getLatestWigs(8),
  ]);

  return (
    <PageContainer className="font-sans">
      <HeroSection />
      {mostLiked.length > 0 && (
        <section>
          <SectionHeader title="המוצרים הכי שווים" viewAllLink="/catalog" />
          <WigCarousel wigs={mostLiked} />
        </section>
      )}
      <WigSection title="מבצעים חמים" wigs={cheapest} />
      <WigSection title="מוצרים חדשים" wigs={latest} />
      <Footer />
    </PageContainer>
  );
}
