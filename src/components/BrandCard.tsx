import type { Brand } from '../types';
import { Avatar } from './Menu';

/** Quem está anunciando, como o cliente vê. Fica sobre fundo escuro. */
export function BrandCard({ brand }: { brand: Brand }) {
  return (
    <section aria-label="Quem anuncia" className="flex items-center gap-3.5 rounded-2xl bg-white/10 p-3">
      {(brand.photoSrc || !brand.logoSrc) && <Avatar name={brand.name} src={brand.photoSrc ?? undefined} className="size-14 text-xl" />}
      <div className="min-w-0 flex-1">
        <p className="leading-tight font-bold wrap-anywhere">{brand.name}</p>
        {brand.tagline && <p className="mt-0.5 text-sm text-white/85 wrap-anywhere">{brand.tagline}</p>}
      </div>
      {brand.logoSrc && <img src={brand.logoSrc} alt="" crossOrigin="anonymous" className="h-14 max-w-24 rounded-lg bg-white object-contain p-1" />}
    </section>
  );
}
