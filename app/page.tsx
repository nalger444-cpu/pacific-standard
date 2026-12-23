import { BRAND } from '@/config/brand';

/**
 * Placeholder root. Real marketing pages arrive in Phase 1
 * (docs/05-sitemap-and-content.md). Phase 0 ships structure, not content.
 */
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="text-3xl">{BRAND.name}</h1>
      <p className="prose-measure mt-6 text-graphite">{BRAND.shortDescription}</p>
      <p className="mt-12 text-sm text-graphite">
        Phase 0 — foundations. Public pages are built in Phase 1.
      </p>
    </main>
  );
}
