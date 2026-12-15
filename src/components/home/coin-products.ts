import { packCutout } from "./packs";

/**
 * The products printed on the preloader's coins, most important first: the catalogue's eight featured products, then
 * the remaining lines (the other Arabian dates, seeds, malt, biscuits, chocolate, jam). Desktop shows all sixteen,
 * mobile the first ten. The scene drops the list in reverse, so the most important land last, on top of the pile.
 *
 * Every image is an existing project asset (paths as in src/data/products.ts and packs.ts), never redrawn:
 * - "contain": a cut-out pack photograph, shown whole inside the coin's cream field;
 * - "cover": a catalogue photograph, centred and filling the field.
 */
export type CoinProduct = { slug: string; src: string; fit: "contain" | "cover" };

const productImage = (slug: string, file: string) => `/images/products/${slug}/${file}`;
const pack = (slug: string): CoinProduct => ({ slug, src: packCutout(slug), fit: "contain" });
const cutout = (slug: string): CoinProduct => ({ slug, src: productImage(slug, "cutout.webp"), fit: "contain" });
const photo = (slug: string): CoinProduct => ({ slug, src: productImage(slug, "lifestyle.webp"), fit: "cover" });

export const COIN_PRODUCTS: CoinProduct[] = [
  pack("premium-cashews"),
  pack("california-almonds"),
  pack("salted-roasted-pistachios"),
  pack("kimia-dates"),
  pack("safawi-dates"),
  pack("premium-black-raisins"),
  pack("roasted-super-seed-mix"),
  pack("dates-chocolate"),
  cutout("arabian-premium-seedless-dates"),
  cutout("arabian-seeded-dates"),
  photo("chia-seeds"),
  photo("pumpkin-seeds"),
  photo("ragi-malt"),
  photo("osmania-biscuits"),
  photo("dark-chocolate"),
  photo("mixed-fruit-jam"),
];

/** a small copy from the image optimiser: a coin face is a few hundred pixels across at most */
export const coinImageUrl = (src: string, mobile: boolean) => `/_next/image?url=${encodeURIComponent(src)}&w=${mobile ? 256 : 384}&q=75`;
