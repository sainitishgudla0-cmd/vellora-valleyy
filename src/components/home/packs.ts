/**
 * Cut-out pack photographs used on the homepage stage (hero and opening cards). Made from the catalogue photographs
 * (studio floor, props and loose product removed); the catalogue images themselves are untouched.
 */
const FILES: Record<string, string> = {
  "premium-cashews": "premium-cashews",
  "california-almonds": "california-almonds",
  "salted-roasted-pistachios": "salted-roasted-pistachios",
  "kimia-dates": "kimia-dates",
  "safawi-dates": "safawi-dates-box",
  "premium-black-raisins": "premium-black-raisins",
  "roasted-super-seed-mix": "roasted-super-seed-mix",
  "dates-chocolate": "dates-chocolate",
};

export const packCutout = (slug: string) => `/images/brand/packs/${FILES[slug] ?? slug}.webp`;
