import { z } from "zod";
import { categories } from "@/data/categories";
import { HERO_PACKS, HERO_POLAROIDS } from "@/data/hero";
import type { CategorySlug } from "@/data/types";
import { isAllowedMediaUrl } from "@/lib/media/rules";

/** Input rules for everything staff can write about products and pages (ADR 0026). Pure. */
const text = (min: number, max: number) => z.string().trim().min(min, min ? "Required" : undefined).max(max, `Up to ${max} characters`);
const image = z.string().max(300).refine((u) => isAllowedMediaUrl(u, "image"), "Choose a photo from the library");
const video = z.string().max(300).refine((u) => isAllowedMediaUrl(u, "video"), "Choose a video from the library");

const slugs = categories.map((c) => c.slug) as [CategorySlug, ...CategorySlug[]];
const category = z.enum(slugs, { message: "Choose a category" });

export const productImagesSchema = z.strictObject({
  lifestyle: image,
  front: image.optional(),
  back: image.optional(),
  cutout: image.optional(),
  gallery: z.array(image).max(8).optional(),
  video: video.optional(),
});

const productFields = {
  name: text(2, 80),
  tagline: text(2, 120),
  description: text(10, 1200),
  primaryCategory: category,
  categories: z.array(category).max(slugs.length),
  images: productImagesSchema,
  uses: z.array(text(2, 140)).max(8),
  note: text(0, 400).nullable(),
  featured: z.boolean(),
};

const rupees = z.number("Enter an amount").positive("Enter an amount above 0").max(100_000);
const variantFields = {
  sku: z.string().trim().regex(/^[0-9A-Za-z-]{4,32}$/, "4-32 letters, digits or dashes"),
  label: text(1, 40),
  weightGrams: z.number("Enter the weight in grams").int().min(1).max(100_000),
  /** rupees, GST included */
  price: rupees,
  mrp: rupees,
  shelfLife: text(3, 80),
  hsCode: z.string().trim().regex(/^\d{4}(?:\d{2}){0,2}$/, "HS code is 4, 6 or 8 digits"),
  image: image.nullable(),
};

export const variantCreateSchema = z.strictObject(variantFields).refine((v) => v.price <= v.mrp, { message: "The selling price cannot be above the MRP", path: ["price"] });
/** The price/MRP relation is checked against the stored row in `updateVariantDetails`. */
export const variantPatchSchema = z.strictObject(variantFields).partial();
export const productCreateSchema = z.strictObject({ ...productFields, variants: z.array(variantCreateSchema).min(1, "Add at least one pack size").max(12) });
export const productPatchSchema = z.strictObject({ ...productFields, active: z.boolean() }).partial();

export type VariantCreate = z.infer<typeof variantCreateSchema>;
export type VariantPatch = z.infer<typeof variantPatchSchema>;
export type ProductCreate = z.infer<typeof productCreateSchema>;
export type ProductPatch = z.infer<typeof productPatchSchema>;

/** A path on this site only: no other origin, no scheme, no `//host`. */
const internalLink = z.string().trim().max(200).regex(/^\/(?![/\\])[A-Za-z0-9\-_/?=&.,%#]*$/, "Use a page on this site, starting with /");
const heroImage = z.strictObject({ src: image, alt: text(0, 120) });

export const heroSchema = z.strictObject({
  headline: text(2, 90),
  eyebrow: text(1, 40),
  brandLine: text(1, 60),
  subline: text(1, 80),
  intro: text(2, 240),
  script: text(1, 60),
  place: text(1, 60),
  primaryLabel: text(1, 40),
  primaryHref: internalLink,
  secondaryLabel: text(1, 60),
  secondaryHref: internalLink,
  background: image,
  video: video.nullable(),
  packs: z.array(heroImage).length(HERO_PACKS),
  polaroids: z.array(heroImage).length(HERO_POLAROIDS),
  plate: image,
});

export function slugify(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "product";
}
