import { isSeedVariety } from "./categories";

/**
 * Seed varieties are sold by weight: the storefront offers exactly these three weights (owner's decision, 2026-12-13).
 * A weight maps to the product's real variant of that weight; a weight the product is not packed in is shown as
 * unavailable, never given an invented price. Other seed pack sizes in the database (100 g) are not offered on the
 * storefront; cart validation and orders read the database, so a pack already in a cart still checks out.
 */
export const SEED_WEIGHTS_GRAMS = [250, 500, 1000] as const;

export const weightLabel = (grams: number) => (grams >= 1000 && grams % 1000 === 0 ? `${grams / 1000} kg` : `${grams} g`);

export interface WeightOption {
  grams: number;
  label: string;
  /** index into the product's variants, or null when the product is not sold in this weight */
  index: number | null;
}

type Weighed = { slug: string; variants: readonly { weightGrams: number }[] };

/** The weight selector for a seed variety; null for every other product (they keep their pack-size selector). */
export function weightOptions(p: Weighed): WeightOption[] | null {
  if (!isSeedVariety(p.slug)) return null;
  return SEED_WEIGHTS_GRAMS.map((grams) => {
    const i = p.variants.findIndex((v) => v.weightGrams === grams);
    return { grams, label: weightLabel(grams), index: i < 0 ? null : i };
  });
}

/** The variants a product offers on the storefront: seed varieties keep only the three weights (all, if none match). */
export function storefrontVariants<V extends { weightGrams: number }>(slug: string, variants: V[]): V[] {
  if (!isSeedVariety(slug)) return variants;
  const kept = variants.filter((v) => (SEED_WEIGHTS_GRAMS as readonly number[]).includes(v.weightGrams));
  return kept.length ? kept : variants;
}

/** Seed descriptions name the brochure's pack sizes ("available in 100g and 250g packs"); the weight selector is the source of truth on the storefront. */
export function storefrontDescription(slug: string, description: string) {
  return isSeedVariety(slug) ? description.replace(/,\s*available in [^.]*?packs?\./, ".") : description;
}

export interface PackChoice {
  key: string;
  label: string;
  /** index into the product's variants, or null when not sold in this weight */
  index: number | null;
}

/** What the pack selector offers: seeds always show the three weights; other products their packs (when more than one). */
export function packChoices(p: { slug: string; variants: readonly { id: string; label: string; weightGrams: number }[] }) {
  const w = weightOptions(p);
  if (w) return { title: "Weight", choices: w.map((o): PackChoice => ({ key: `w${o.grams}`, label: o.label, index: o.index })) };
  if (p.variants.length < 2) return null;
  return { title: "Pack size", choices: p.variants.map((v, i): PackChoice => ({ key: v.id, label: v.label, index: i })) };
}
