'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/src/components/ui/button';
import MainNav from '@/src/components/MainNav';
import Logo from '@/src/components/Logo';

const HERO_IMAGE =
  'https://res.cloudinary.com/dtj6h6gpv/image/upload/v1777210734/wig-ai/wigs/iwljmmjp5i52zkwncoz5.jpg';

export default function HeroSection() {
  return (
    <section className="relative bg-stone-300">
      <Image
        src={HERO_IMAGE}
        alt="Model wearing wig"
        width={400}
        height={500}
        className="aspect-7/10 h-auto w-full object-cover object-bottom"
        priority
      />

      <div className="absolute top-4 left-2 z-10 [&_img]:size-[88px] sm:[&_img]:size-[120px]">
        <Logo size={120} />
      </div>

      <div className="absolute top-3 right-2 z-10">
        <MainNav variant="full" />
      </div>

      {/* Dark fades keep the white icons and headline readable on any photo. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent"
      />

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-5 bg-gradient-to-t from-black/80 via-black/50 to-transparent px-6 pt-28 pb-8 text-center">
        <h1 className="text-white drop-shadow-md">
          <span className="block text-3xl font-bold leading-tight md:text-5xl">
            תנסי פאה על עצמך
          </span>
          <span className="mt-2 block text-lg font-light text-white/90 md:text-2xl">
            אל תחכי עד שתגיעי לחנות
          </span>
        </h1>

        <Button asChild variant="default" size="lg" className="w-full max-w-xs">
          <Link href="/catalog">TRY WIG</Link>
        </Button>
      </div>
    </section>
  );
}
