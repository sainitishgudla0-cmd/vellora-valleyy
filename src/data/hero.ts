/** Homepage hero content (ADR 0026). These defaults are the approved design; staff edits are stored in `SiteContent`. */
export interface HeroImage {
  src: string;
  alt: string;
}

export interface HeroContent {
  headline: string;
  eyebrow: string;
  brandLine: string;
  subline: string;
  intro: string;
  script: string;
  place: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  background: string;
  /** plays silently over the background photo; null = photo only */
  video: string | null;
  /** transparent packshots, in the design's seven fixed positions */
  packs: HeroImage[];
  /** the two tilted photos on desktop */
  polaroids: HeroImage[];
  plate: string;
}

export const HERO_PACKS = 7;
export const HERO_POLAROIDS = 2;

const cutout = (slug: string) => `/images/products/${slug}/cutout.webp`;
const photo = (slug: string) => `/images/products/${slug}/lifestyle.webp`;

export const DEFAULT_HERO: HeroContent = {
  headline: "Nature's finest. Delivered to your table.",
  eyebrow: "Velora Valley",
  brandLine: "by Anantha Food Products",
  subline: "Dry fruits · Nuts · Dates · Seeds",
  intro: "Discover the goodness of premium dry fruits, handpicked nuts, wholesome seeds and naturally delicious treats.",
  script: "Handpicked from the valley",
  place: "Anantapur, Andhra Pradesh",
  primaryLabel: "Explore our products",
  primaryHref: "/shop",
  secondaryLabel: "or shop our dates collection",
  secondaryHref: "/shop?category=dates",
  background: "/images/brand/valley-wide.webp",
  video: null,
  packs: [
    { src: cutout("arabian-seeded-dates"), alt: "Arabian Seeded Dates 1kg pouch" },
    { src: cutout("california-almonds"), alt: "California Almonds pouch" },
    { src: cutout("premium-cashews"), alt: "Premium Cashews pouch" },
    { src: cutout("salted-roasted-pistachios"), alt: "Salted and Roasted Pistachios pouch" },
    { src: cutout("premium-black-raisins"), alt: "Premium Black Raisins pouch" },
    { src: cutout("kimia-dates"), alt: "Kimia Dates tub" },
    { src: cutout("safawi-dates"), alt: "Safawi Dates gift box" },
  ],
  polaroids: [
    { src: photo("premium-cashews"), alt: "Velora Valley Premium Cashews" },
    { src: photo("premium-black-raisins"), alt: "Velora Valley Premium Black Raisins" },
  ],
  plate: photo("safawi-dates"),
};
