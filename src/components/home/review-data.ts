/**
 * Data for the home page review showcase (pure: used by the server page and by unit tests).
 *
 * Source of truth: approved quotes in src/config/site.ts (`testimonials`). There is no review table in the database.
 * When there are none, development builds may show clearly labelled editorial placeholders so the layout can be
 * reviewed; production never does.
 *
 * The owner's own films (REVIEW_FILMS, ADR 0041) are steps of the same story, always labelled as Velora Valley films and
 * never as reviews. With no published reviews, production shows the films alone and keeps the honest "collecting our
 * first reviews" section beneath them.
 */
import type { Testimonial } from "@/config/site";

export interface ShowcaseProduct {
  slug: string;
  name: string;
  tagline?: string;
  images: { lifestyle: string; front?: string; cutout?: string; gallery?: string[] };
  /** catalogue pack sizes (the supporting facts beside a review: never customer statistics) */
  variants?: { label: string; shelfLife?: string }[];
}

/** The product a review is about, with catalogue facts for the supporting card. */
export interface ShowcaseReviewProduct {
  slug: string;
  name: string;
  href: string;
  tagline?: string;
  /** transparent packshot, else the studio packshot */
  packshot?: string;
  packs: string[];
  shelfLife?: string;
}

export interface ShowcaseReview {
  id: string;
  /** "placeholder" entries are layout stand-ins, "film" entries are the brand's own films: both are labelled wherever they render */
  kind: "review" | "placeholder" | "film";
  quote: string;
  name: string;
  location?: string;
  rating?: number;
  verified: boolean;
  theme: string;
  /** the customer's own milestone, e.g. "Third order" (shown only when given) */
  milestone?: string;
  product?: ShowcaseReviewProduct;
  spotlight: string;
  video?: string;
  /** films only: running time of the file ("0:42") and where the film's link goes */
  duration?: string;
  link?: { label: string; href: string };
}

export interface ShowcaseFilm {
  id: string;
  title: string;
  text: string;
  theme: string;
  video: string;
  poster: string;
  duration: string;
  /** catalogue product shown in the film, when it can be named with certainty */
  product?: string;
  link: { label: string; href: string };
}

/** The owner's three films. The first two are the homepage hero's own files, so nothing is downloaded twice. */
export const REVIEW_FILMS: readonly ShowcaseFilm[] = [
  {
    id: "film-dates",
    title: "The 4 PM craving",
    text: "Two friends, one sofa and a box of seedless dates that does not stay closed for long.",
    theme: "Arabian seedless dates",
    video: "/videos/hero/dates-hero.mp4",
    poster: "/videos/hero/dates-hero.webp",
    duration: "1:02",
    product: "arabian-premium-seedless-dates",
    link: { label: "Arabian Seedless Dates", href: "/product/arabian-premium-seedless-dates" },
  },
  {
    id: "film-raisins",
    title: "Soak tonight",
    text: "A handful of black raisins goes into water at night. By morning, it is part of the routine.",
    theme: "Premium black raisins",
    video: "/videos/hero/black-raisins-hero.mp4",
    poster: "/videos/hero/black-raisins-hero.webp",
    duration: "0:20",
    product: "premium-black-raisins",
    link: { label: "Premium Black Raisins", href: "/product/premium-black-raisins" },
  },
  {
    id: "film-better-date",
    title: "A better kind of date",
    text: "One friend has sworn off dates for good. The other simply passes the box.",
    theme: "Dates worth keeping",
    // H.264 copy for every browser; the owner's original (HEVC, HDR) is velora-hero-review-03.mp4 beside it
    video: "/videos/velora-hero-review-03-h264.mp4",
    poster: "/videos/velora-hero-review-03.webp",
    duration: "0:42",
    link: { label: "All our dates", href: "/shop?category=dates" },
  },
];

/** Figures about the published reviews themselves, computed from real reviews only (zero for placeholders). */
export interface ShowcaseStats {
  published: number;
  rated: number;
  /** mean of the customers' own ratings, one decimal; absent when nobody rated */
  average?: number;
}

export interface Showcase {
  mode: "reviews" | "placeholder" | "films" | "empty";
  reviews: ShowcaseReview[];
  /** product photographs (and the films' stills) for the background columns: no marketing creatives */
  masonry: string[];
  stats: ShowcaseStats;
}

/** Presentation categories for the stepper (not claims about customers). */
export const REVIEW_THEMES = [
  "First impressions",
  "Everyday favourites",
  "Gifting experiences",
  "Product quality",
  "Repeat customers",
  "Customer stories",
];

const EMAIL = /\S+@\S+/;
const DIGITS = /\d{3,}/;

/** First name + surname initial ("Priya Sharma" -> "Priya S."); anything that looks like an email or phone number is dropped. */
export function displayName(raw: string): string {
  const clean = raw
    .replace(EMAIL, " ")
    .replace(/\+?\d[\d\s-]{5,}\d/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || DIGITS.test(clean)) return "Velora Valley customer";
  const [first, ...rest] = clean.split(" ");
  const last = rest.filter((w) => /^\p{L}/u.test(w)).pop();
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

/** Product photography for the spotlight (the brochure lifestyle shot): never a marketing creative with printed claims. */
function spotlightFor(p?: ShowcaseProduct): string | undefined {
  return p?.images.lifestyle;
}

function reviewProduct(p: ShowcaseProduct): ShowcaseReviewProduct {
  const packs = [...new Set((p.variants ?? []).map((v) => v.label.trim()).filter(Boolean))];
  return {
    slug: p.slug,
    name: p.name,
    href: `/product/${p.slug}`,
    tagline: p.tagline,
    packshot: p.images.cutout ?? p.images.front,
    packs,
    shelfLife: p.variants?.find((v) => v.shelfLife)?.shelfLife,
  };
}

export function statsFor(reviews: ShowcaseReview[]): ShowcaseStats {
  const real = reviews.filter((r) => r.kind === "review");
  const ratings = real.map((r) => r.rating).filter((n): n is number => typeof n === "number");
  return {
    published: real.length,
    rated: ratings.length,
    average: ratings.length ? Math.round((ratings.reduce((a, n) => a + n, 0) / ratings.length) * 10) / 10 : undefined,
  };
}

/** Lays the films between the other steps (film, step, film, step ...), keeping every step and its order. */
function weave(films: ShowcaseReview[], steps: ShowcaseReview[]): ShowcaseReview[] {
  return Array.from({ length: Math.max(films.length, steps.length) }, (_, i) => [films[i], steps[i]]).flat().filter((r) => !!r);
}

export function buildShowcase(
  items: Testimonial[],
  products: ShowcaseProduct[],
  opts: { placeholders: boolean; films?: readonly ShowcaseFilm[]; /** where the films' products are looked up (default: `products`) */ catalogue?: ShowcaseProduct[] },
): Showcase {
  const bySlug = new Map([...(opts.catalogue ?? []), ...products].map((p) => [p.slug, p]));
  const films: ShowcaseReview[] = (opts.films ?? []).map((f) => {
    const p = f.product ? bySlug.get(f.product) : undefined;
    return { id: f.id, kind: "film", quote: f.text, name: f.title, verified: false, theme: f.theme, product: p && reviewProduct(p), spotlight: f.poster, video: f.video, duration: f.duration, link: f.link };
  });
  const masonry = [...new Set(products.flatMap((p) => [p.images.lifestyle, p.images.front].filter((x): x is string => !!x)))].slice(0, 18);
  // one film still per background column, a few photographs apart
  films.forEach((f, i) => masonry.splice(Math.min(masonry.length, 1 + i * 4), 0, f.spotlight));
  const fallbackImage = products[0]?.images.lifestyle ?? "";

  const real: ShowcaseReview[] = items
    .filter((t) => t.quote.trim() && t.name.trim())
    .map((t, i) => {
      const p = t.product ? bySlug.get(t.product) : undefined;
      return {
        id: `review-${i + 1}`,
        kind: "review",
        quote: t.quote.trim(),
        name: displayName(t.name),
        location: t.context?.trim() || undefined,
        rating: t.rating && t.rating >= 1 && t.rating <= 5 ? Math.round(t.rating) : undefined,
        verified: t.verified === true,
        theme: t.theme?.trim() || REVIEW_THEMES[i % REVIEW_THEMES.length],
        milestone: t.milestone?.trim() || undefined,
        product: p ? reviewProduct(p) : undefined,
        spotlight: t.image ?? spotlightFor(p) ?? masonry[i % Math.max(1, masonry.length)] ?? fallbackImage,
        video: t.video,
      };
    });
  if (real.length) return { mode: "reviews", reviews: weave(films, real), masonry, stats: statsFor(real) };
  if (films.length && (!opts.placeholders || !products.length)) return { mode: "films", reviews: films, masonry, stats: statsFor([]) };
  if (!opts.placeholders || !products.length) return { mode: "empty", reviews: [], masonry, stats: statsFor([]) };

  const placeholders: ShowcaseReview[] = REVIEW_THEMES.map((theme, i) => {
    const p = products[i % products.length];
    return {
      id: `placeholder-${i + 1}`,
      kind: "placeholder",
      quote: `Editorial placeholder. A real customer's words about ${p.name} will appear here once a review has been approved for publication.`,
      name: `Placeholder ${String(i + 1).padStart(2, "0")}`,
      verified: false,
      theme,
      milestone: "Milestone placeholder",
      product: reviewProduct(p),
      spotlight: spotlightFor(p) ?? fallbackImage,
    };
  });
  // the preview keeps its six steps: the films take the place of as many placeholders
  return { mode: "placeholder", reviews: weave(films, placeholders.slice(films.length)), masonry, stats: statsFor(placeholders) };
}
