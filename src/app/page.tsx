import { isListed } from "@/data/categories";
import { getCategoryCounts, getFeatured, getProducts } from "@/lib/catalog";
import { VideoHero } from "@/components/home/video/VideoHero";
import { ParticleStory } from "@/components/home/ParticleStory";
import { BusinessSection, CategoryTicker, DatesNutsCircle, QualityPromise, Ribbons, Testimonials } from "@/components/home/Sections";
import { FeaturedCarousel } from "@/components/home/FeaturedCarousel";
import { CategoryStories } from "@/components/home/CategoryStories";
import { ProcessSteps } from "@/components/home/ProcessSteps";
import { ReviewShowcase } from "@/components/home/ReviewShowcase";
import { buildShowcase, REVIEW_FILMS } from "@/components/home/review-data";
import { testimonials } from "@/config/site";

export const revalidate = 60;

export default async function HomePage() {
  const [featuredAll, everything, counts] = await Promise.all([getFeatured(12), getProducts(), getCategoryCounts()]);
  const featured = featuredAll.filter(isListed);
  const all = everything.filter(isListed);
  const variantCount = all.reduce((n, p) => n + p.variants.length, 0);
  // Approved quotes only (src/config/site.ts). Labelled placeholders are a development-only preview of the layout.
  const showcase = buildShowcase(testimonials, featured.length ? featured : all, { placeholders: process.env.NODE_ENV === "development", films: REVIEW_FILMS, catalogue: all });

  return (
    <>
      <VideoHero />
      <ParticleStory productCount={all.length} variantCount={variantCount} />
      <CategoryTicker />
      <FeaturedCarousel products={featured} />
      <CategoryStories counts={counts} />
      <ProcessSteps />
      <Ribbons />
      {showcase.mode !== "empty" && <ReviewShowcase showcase={showcase} />}
      {(showcase.mode === "empty" || showcase.mode === "films") && <Testimonials />}
      <QualityPromise />
      <DatesNutsCircle />
      <BusinessSection />
    </>
  );
}
