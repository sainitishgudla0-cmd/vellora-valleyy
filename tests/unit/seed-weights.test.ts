import { describe, expect, it } from "vitest";
import { products } from "@/data/products";
import { isListed, isSeedVariety, SEED_VARIETIES, storefrontCategories } from "@/data/categories";
import { packChoices, storefrontDescription, storefrontVariants, weightLabel, weightOptions } from "@/data/pack-weights";

const view = (slug: string) => {
  const p = products.find((x) => x.slug === slug)!;
  const variants = storefrontVariants(
    p.slug,
    p.variants.map((v, i) => ({ ...v, id: `v${i}`, price: v.mrp * 100 })),
  );
  return { slug: p.slug, categories: storefrontCategories(p.slug, p.categories), variants, description: storefrontDescription(p.slug, p.description) };
};

describe("Seeds category", () => {
  it("lists exactly the seven owner-approved varieties", () => {
    const listed = products.map((p) => ({ slug: p.slug, categories: storefrontCategories(p.slug, p.categories) })).filter((p) => isListed(p) && p.categories.includes("seeds"));
    expect(listed.map((p) => p.slug).sort()).toEqual([...SEED_VARIETIES].sort());
  });

  it("drops the super seed mix from Seeds and from the storefront, without touching other categories", () => {
    const mix = view("roasted-super-seed-mix");
    expect(mix.categories).toEqual([]);
    expect(isListed(mix)).toBe(false);
    expect(view("premium-cashews").categories).toEqual(["nuts", "dry-fruits"]);
    expect(isSeedVariety("roasted-super-seed-mix")).toBe(false);
  });
});

describe("seed weights", () => {
  it("labels the three weights", () => {
    expect([250, 500, 1000].map(weightLabel)).toEqual(["250 g", "500 g", "1 kg"]);
  });

  it("every seed variety offers 250 g / 500 g / 1 kg, mapped to its real variant or unavailable", () => {
    for (const slug of SEED_VARIETIES) {
      const p = view(slug);
      const opts = weightOptions(p)!;
      expect(opts.map((o) => o.label)).toEqual(["250 g", "500 g", "1 kg"]);
      for (const o of opts) {
        if (o.index === null) expect(p.variants.some((v) => v.weightGrams === o.grams)).toBe(false);
        else expect(p.variants[o.index].weightGrams).toBe(o.grams);
      }
      // the 250 g pack exists for all seven, and is the first (default) variant with its brochure price
      expect(p.variants[0].weightGrams).toBe(250);
      expect(opts[0].index).toBe(0);
    }
  });

  it("maps chia 250 g to its own barcode and price", () => {
    const p = view("chia-seeds");
    expect(p.variants.map((v) => [v.sku, v.weightGrams, v.mrp])).toEqual([["8908029706373", 250, 120]]);
  });

  it("other products keep their pack-size selector unchanged", () => {
    const tutti = view("tutti-fruity");
    expect(weightOptions(tutti)).toBeNull();
    expect(tutti.variants.map((v) => v.label)).toEqual(["100g", "200g"]);
    expect(packChoices(tutti)).toMatchObject({ title: "Pack size", choices: [{ label: "100g", index: 0 }, { label: "200g", index: 1 }] });
    expect(packChoices(view("premium-cashews"))).toBeNull();
  });

  it("a seed with a single pack still shows the weight selector", () => {
    expect(packChoices(view("flax-seeds"))).toMatchObject({ title: "Weight", choices: [{ label: "250 g", index: 0 }, { label: "500 g", index: null }, { label: "1 kg", index: null }] });
  });

  it("never leaves a seed without variants", () => {
    expect(storefrontVariants("chia-seeds", [{ weightGrams: 100 }])).toEqual([{ weightGrams: 100 }]);
  });

  it("seed descriptions no longer name pack sizes the selector does not offer", () => {
    expect(view("chia-seeds").description).toBe('Velora Valley Chia Seeds, from our "Harvest Fresh" seed range.');
    expect(view("premium-cashews").description).toContain("250g pouch");
  });
});
