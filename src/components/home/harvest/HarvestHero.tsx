import { getImageProps } from "next/image";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { IconArrowRight } from "@/components/ui/Icons";
import { packCutout } from "../packs";
import { HarvestMotion } from "./HarvestMotion";
import wide from "./art/wide.json";
import mid from "./art/mid.json";
import tall from "./art/tall.json";
import css from "./HarvestHero.module.css";

/**
 * The Harvest Valley (ADR 0036): the homepage hero. The brand's mark is a valley of furrowed hills; here that valley is
 * made of the harvest itself. Cashews are the mountains, the seed mix the meadow, then hills of black raisins, Safawi
 * dates and chocolate dates, and each real pack stands behind the crest of its own harvest. The headline stands behind
 * the mountains, at first light.
 *
 * The hills are stills, rendered offline (scripts/harvest-valley): no WebGL, the same picture for everyone. There are
 * three separate compositions (landscape screens, portrait tablets, phones), each with its own hills and pack
 * positions, from art/*.json. The markup is shared: every position is a custom property per composition, and
 * HarvestHero.module.css picks one. The opening is CSS only; HarvestMotion adds depth on scroll and pointer.
 */
const ART = { w: wide, m: mid, t: tall } as const;
const MEDIA = { w: "(min-aspect-ratio: 1/1)", m: "(min-width: 600px)" } as const;

type HillId = keyof typeof wide.layers;
/** back to front; `depth` is how far each one moves on scroll and pointer (1 = the far mountains) */
const HILLS: { id: HillId; depth: number }[] = [
  { id: "cashews", depth: 1 },
  { id: "seeds", depth: 0.66 },
  { id: "raisins", depth: 0.42 },
  { id: "dates", depth: 0.34 },
  { id: "chocolate", depth: 0.1 },
];

/** in reading order across the valley; `hill` is the index of the harvest each pack stands in */
const PACKS = [
  { slug: "premium-cashews", name: "Premium Cashews", hill: 1, size: [800, 1091] },
  { slug: "premium-black-raisins", name: "Premium Black Raisins", hill: 2, size: [518, 704] },
  { slug: "dates-chocolate", name: "Dates Chocolate", hill: 4, size: [957, 591] },
  { slug: "safawi-dates", name: "Safawi Premium Dates", hill: 3, size: [598, 468] },
  { slug: "roasted-super-seed-mix", name: "Roasted Super Seed Mix", hill: 1, size: [745, 1114] },
] as const;

const pct = (v: number) => `${+(v * 100).toFixed(3)}%`;
const vars = (o: Record<string, string | number>) => o as CSSProperties;

function Hill({ id, depth, index }: { id: HillId; depth: number; index: number }) {
  const src = (k: keyof typeof ART) => {
    const l = ART[k].layers[id];
    return getImageProps({ src: `/images/brand/harvest/${l.file}`, alt: "", width: l.w, height: l.h, sizes: "104vw", loading: "eager", fetchPriority: index === 0 ? "high" : "auto" }).props;
  };
  const w = src("w"), m = src("m"), t = src("t");
  const box = Object.fromEntries(
    (["w", "m", "t"] as const).flatMap((k) => [
      [`--${k}-top`, pct(ART[k].layers[id].top)],
      [`--${k}-h`, pct(ART[k].layers[id].height)],
    ]),
  );
  return (
    <div aria-hidden data-depth={depth} className={css.plane} style={{ zIndex: (index + 1) * 10 }}>
      <picture className={css.hill} style={vars({ ...box, "--i": index })}>
        <source media={MEDIA.w} srcSet={w.srcSet} sizes={w.sizes} width={w.width} height={w.height} />
        <source media={MEDIA.m} srcSet={m.srcSet} sizes={m.sizes} width={m.width} height={m.height} />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- art-directed <picture>; props (and alt="") come from getImageProps */}
        <img {...t} />
      </picture>
    </div>
  );
}

export function HarvestHero() {
  return (
    <section data-hero="harvest" aria-labelledby="hero-title" className={css.hero} style={vars({ "--w-ratio": wide.ratio, "--m-ratio": mid.ratio, "--t-ratio": tall.ratio })}>
      <div aria-hidden className={css.sky}>
        {/* first light, drawn with the arcs printed on every pack */}
        <div className={css.glow} />
        <svg className={css.arcs} viewBox="0 0 1200 600" fill="none" stroke="currentColor">
          {Array.from({ length: 15 }, (_, i) => (
            <circle key={i} cx="600" cy="600" r={236 + i * 26} strokeWidth="1.4" vectorEffect="non-scaling-stroke" style={{ opacity: 1 - i / 16 }} />
          ))}
        </svg>
      </div>

      <div className={css.stage}>
        {HILLS.map((h, i) => (
          <Hill key={h.id} {...h} index={i} />
        ))}
        <div aria-hidden className={css.mist} style={{ zIndex: 14 }} />
        <div aria-hidden className={`${css.mist} ${css.mistLow}`} style={{ zIndex: 24 }} />

        <ul aria-label="From the valley">
          {PACKS.map(({ slug, name, hill, size }, i) => {
            const spot = Object.fromEntries(
              (["w", "m", "t"] as const).flatMap((k) => {
                const p = ART[k].packs[slug];
                return [
                  [`--${k}-x`, pct(p.cx)],
                  [`--${k}-b`, pct(p.bottom)],
                  [`--${k}-w`, pct(p.width)],
                ];
              }),
            );
            return (
              <li key={slug} data-depth={HILLS[hill].depth + 0.04} className={css.plane} style={{ zIndex: (hill + 1) * 10 - 2 }}>
                <Link href={`/product/${slug}`} aria-label={name} data-hero-pack={slug} className={css.pack} style={vars({ ...spot, "--i": i })}>
                  <span className={css.rise}>
                    <Image src={packCutout(slug)} alt="" width={size[0]} height={size[1]} sizes="(min-aspect-ratio: 1/1) 22vw, 46vw" loading="eager" className={css.photo} />
                  </span>
                  <span aria-hidden className={css.tag}>
                    {name}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={css.copy}>
        <div data-depth="1.25" className={css.title}>
          <p className={css.eyebrow}>
            <span>Velora Valley</span> <i aria-hidden /> <span>Dry fruits, nuts, seeds &amp; dates</span>
          </p>
          <h1 id="hero-title" className={css.h1}>
            <span>Nature&rsquo;s</span> <span>Finest</span>
          </h1>
        </div>
        <div data-depth="1.1" className={css.lead}>
          <p className={css.slogan}>straight from the valley</p>
        </div>
      </div>
      <div data-hero-action className={css.action}>
        <Link href="/shop" data-hero-cta className={`btn btn-lg ${css.cta}`}>
          Shop the harvest <IconArrowRight width={20} height={20} aria-hidden />
        </Link>
      </div>
      <HarvestMotion />
    </section>
  );
}
