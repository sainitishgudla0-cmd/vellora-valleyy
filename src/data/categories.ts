import type { Category, CategorySlug } from "./types";

const img = (slug: string, file = "lifestyle.webp") => `/images/products/${slug}/${file}`;

export const categories: Category[] = [
  {
    slug: "dry-fruits",
    name: "Premium Dry Fruits",
    short: "Dry Fruits",
    blurb: "Cashews, almonds, pistachios and black raisins — the everyday staples of an Indian pantry, packed with care.",
    image: img("premium-cashews"),
    cutout: img("premium-black-raisins", "cutout.webp"),
    accent: "gold",
  },
  {
    slug: "nuts",
    name: "Nuts",
    short: "Nuts",
    blurb: "Premium cashews, California almonds and salted, roasted pistachios for snacking, sweets and gifting.",
    image: img("salted-roasted-pistachios"),
    cutout: img("california-almonds", "cutout.webp"),
    accent: "forest",
  },
  {
    slug: "dates",
    name: "Dates",
    short: "Dates",
    blurb: "Safawi, Kimia and Arabian dates — seeded and seedless — in pouches, trays and gift boxes.",
    image: img("safawi-dates"),
    cutout: img("kimia-dates", "cutout.webp"),
    accent: "bark",
  },
  {
    slug: "seeds",
    name: "Seeds",
    short: "Seeds",
    blurb: "Pumpkin, watermelon, sunflower, muskmelon, chia, sabja and flax seeds, in 250 g packs.",
    image: img("chia-seeds"),
    accent: "sage",
  },
  {
    slug: "ready-to-cook",
    name: "Ready-to-Cook Foods",
    short: "Ready-to-Cook",
    blurb: "Whole wheat chapati, Malabar paratha and ragi malt — simple, home-style staples made quick.",
    image: img("malabar-paratha"),
    accent: "butter",
  },
  {
    slug: "biscuits-cookies",
    name: "Biscuits & Cookies",
    short: "Biscuits",
    blurb: "Fruit and nut cookies, classic Osmania biscuits and ragi biscuits for every chai break.",
    image: img("osmania-biscuits"),
    accent: "gold",
  },
  {
    slug: "chocolates-fruit",
    name: "Chocolates & Fruit Products",
    short: "Chocolates & Fruit",
    blurb: "Dates chocolate, dark chocolate, mixed fruit jam, jelly cubes, tutti fruity and candied karonda cherry.",
    image: img("dates-chocolate"),
    accent: "bark",
  },
];

export const categoryMap = Object.fromEntries(categories.map((c) => [c.slug, c])) as Record<CategorySlug, Category>;

export const isCategorySlug = (s: string): s is CategorySlug => s in categoryMap;

/**
 * The five categories the storefront presents, in this order, with the names shown for them. Ready-to-Cook and Biscuits
 * are not presented as categories; their data, products and routes are unchanged.
 */
export const visibleCategories = (
  [
    ["dry-fruits", "Dry Fruits"],
    ["nuts", "Nuts"],
    ["seeds", "Seeds"],
    ["dates", "Dates"],
    ["chocolates-fruit", "Chocolates"],
  ] as const
).map(([slug, label]) => ({ ...categoryMap[slug], label }));

/** Categories whose products are not listed on the storefront. */
export const HIDDEN_CATEGORY_SLUGS: readonly CategorySlug[] = ["ready-to-cook"];

/** Whether a product is listed on the storefront (its page stays reachable either way). */
export const isListed = (p: { categories: readonly CategorySlug[] }) =>
  p.categories.length > 0 && !p.categories.every((c) => HIDDEN_CATEGORY_SLUGS.includes(c));

/**
 * The Seeds category lists exactly these seven varieties (owner's decision, 2026-12-13). Any other product tagged
 * "seeds" in the database (the Roasted Super Seed Mix) is dropped from the category on the storefront; with no other
 * category it is no longer listed, but its product page, carts and past orders keep working. No database change.
 */
export const SEED_VARIETIES = ["pumpkin-seeds", "watermelon-seeds", "sunflower-seeds", "muskmelon-seeds", "chia-seeds", "sabja-seeds", "flax-seeds"] as const;

export const isSeedVariety = (slug: string) => (SEED_VARIETIES as readonly string[]).includes(slug);

/** The categories a product is shown under on the storefront. */
export const storefrontCategories = (slug: string, cats: readonly CategorySlug[]): CategorySlug[] =>
  cats.filter((c) => c !== "seeds" || isSeedVariety(slug));

