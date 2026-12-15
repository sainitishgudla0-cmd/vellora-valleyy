/** Where a shot's subject sits: from this second on, the crop's vertical position in percent (the films are 9:16). */
type Framing = readonly (readonly [number, number])[];

export interface HeroSlide {
  key: string;
  video: string;
  poster: string;
  product: string;
  headline: string;
  text: string;
  cta: string;
  href: string;
  /** panel colour */
  tone: string;
  /** what the (silent) film shows */
  label: string;
  framing: Framing;
}

/** The homepage hero (ADR 0040): the owner's two films. Framing changes only on the films' own cuts, so it is never seen. */
export const HERO_SLIDES: readonly HeroSlide[] = [
  {
    key: "dates",
    video: "/videos/hero/dates-hero.mp4",
    poster: "/videos/hero/dates-hero.webp",
    product: "Arabian Seedless Dates",
    headline: "The 4 PM craving, sorted.",
    text: "Naturally sweet, already seedless and ready when the afternoon asks for something nice. Open the box, take one, pass it along.",
    cta: "Shop the dates",
    href: "/product/arabian-premium-seedless-dates",
    tone: "#ecdcbf",
    label: "Two friends on a sofa share a box of Velora Valley Arabian seedless dates",
    framing: [[0, 57], [16.69, 36], [18.35, 57], [19.35, 45], [21.52, 57], [37.1, 43], [38.69, 57]],
  },
  {
    key: "black-raisins",
    video: "/videos/hero/black-raisins-hero.mp4",
    poster: "/videos/hero/black-raisins-hero.webp",
    product: "Premium Black Raisins",
    headline: "Soak tonight. Enjoy tomorrow.",
    text: "You look after the outside. Here is a small daily ritual for the rest: a handful of black raisins, left in water overnight and ready by morning.",
    cta: "Shop black raisins",
    href: "/product/premium-black-raisins",
    tone: "#e6d3c3",
    label: "A woman goes through her daily routine, then eats a bowl of soaked Velora Valley black raisins",
    framing: [[0, 47], [6.27, 53], [7.77, 47], [8.94, 36], [10.35, 47], [11.44, 60], [14.77, 55], [16.6, 53], [17.44, 47], [18.77, 50]],
  },
];

export function framingAt(framing: Framing, t: number) {
  let y = framing[0][1];
  for (const [from, at] of framing) if (t >= from) y = at;
  return y;
}
