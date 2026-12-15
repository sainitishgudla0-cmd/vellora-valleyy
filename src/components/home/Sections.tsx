import Image from "next/image";
import Link from "next/link";
import { visibleCategories } from "@/data/categories";
import { site, testimonials } from "@/config/site";
import { BUSINESS_INTERESTS } from "@/lib/validation";
import { CircleText, Frame, HexBadge, Marquee, OctBadge, Polaroid, Stars } from "@/components/ui/Ornaments";
import { ButtonLink } from "@/components/ui/Button";
import {
  IconArrowRight,
  IconBox,
  IconCheck,
  IconCloche,
  IconFactory,
  IconGlobe,
  IconHandshake,
  IconLeaf,
  IconShield,
  IconStore,
  IconTruck,
  IconBadge,
} from "@/components/ui/Icons";

/* ───────────────────────── Category ticker ───────────────────────── */
export function CategoryTicker() {
  return (
    <section aria-label="Product categories" className="pb-2 pt-6 lg:pt-8">
      <p className="mb-4 text-center text-[12px] text-forest/70">Five ways to taste the valley:</p>
      <Marquee speed={55}>
        {visibleCategories.map((c) => (
          <Link
            key={c.slug}
            href={`/shop?category=${c.slug}`}
            className="tile-notch group mx-1.5 flex h-[86px] w-[250px] items-center gap-3 bg-dough px-6 transition-colors duration-500 hover:bg-sage"
          >
            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full">
              <Image src={c.image} alt="" fill sizes="56px" className="object-cover transition-transform duration-700 group-hover:scale-125" />
            </span>
            <span className="display text-[22px] leading-[0.9]">{c.label}</span>
          </Link>
        ))}
      </Marquee>
    </section>
  );
}

/* ───────────────────────── Ribbons ───────────────────────── */
function RibbonRow({ words }: { words: string[] }) {
  return (
    <>
      {words.map((w) => (
        <span key={w} className="flex items-center">
          <span className="display px-6 text-[clamp(2.4rem,6vw,5.5rem)] leading-none">{w}</span>
          <svg viewBox="0 0 24 24" className="h-8 w-8 fill-current opacity-80 md:h-10 md:w-10" aria-hidden>
            <path d="M12 2c.6 4.6 2.4 7.4 10 10-7.6 2.6-9.4 5.4-10 10-.6-4.6-2.4-7.4-10-10 7.6-2.6 9.4-5.4 10-10z" />
          </svg>
        </span>
      ))}
    </>
  );
}

export function Ribbons() {
  return (
    <section aria-hidden className="relative z-10 -my-4 overflow-hidden py-9 md:py-12">
      <div className="-mx-10 -rotate-[2.5deg] border-y-[2px] border-forest bg-sage py-3 text-forest md:py-4">
        <Marquee speed={45}>
          <RibbonRow words={["Premium dry fruits", "Handpicked nuts", "Wholesome seeds", "Ready to cook"]} />
        </Marquee>
      </div>
      <div className="-mx-10 mt-[-10px] rotate-[1.8deg] border-y-[2px] border-forest bg-gold py-3 text-forest-deep md:py-4">
        <Marquee speed={50} reverse>
          <RibbonRow words={["Safawi", "Kimia", "Arabian dates", "Seedless dates"]} />
        </Marquee>
      </div>
    </section>
  );
}

/* ───────────────────────── Testimonials ───────────────────────── */
export function Testimonials() {
  const has = testimonials.length > 0;
  return (
    <section className="container-site relative py-12 md:py-16" aria-labelledby="reviews-title">
      <div className="mb-7 flex flex-col items-center text-center">
        <p className="script -rotate-3 text-[32px] text-leaf" data-reveal="fade">
          Kind words
        </p>
        <h2 id="reviews-title" className="text-display-lg" data-split="words">
          From our customers
        </h2>
      </div>
      {has ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {testimonials.map((t, i) => (
            <div key={i} data-reveal="up" className={i % 2 ? "lg:mt-8" : ""}>
              <Frame tone="dough" n={14} innerClassName="flex h-full flex-col items-center p-6 text-center">
                {t.rating && <Stars n={t.rating} className="text-forest" />}
                <blockquote className="serif-italic mt-3 flex-1 text-[19px] leading-snug">&ldquo;{t.quote}&rdquo;</blockquote>
                <p className="mt-4 text-[12px] text-forest/60">
                  {t.name}
                  {t.context && ` — ${t.context}`}
                </p>
              </Frame>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative">
          {/* placeholder layout, ready to be populated from src/config/site.ts */}
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} data-reveal="up" className={i % 2 ? "lg:mt-6" : ""}>
                <Frame tone="dough" n={14} innerClassName="relative flex h-[150px] flex-col sm:h-[190px] items-center justify-center gap-2.5 p-6">
                  {/* decorative (out of flow): an editorial quote mark in each waiting card */}
                  <span data-deco aria-hidden className="serif-quote pointer-events-none absolute left-4 top-1 select-none text-[4.5rem] leading-none text-gold/40">
                    &ldquo;
                  </span>
                  <Stars n={0} className="text-forest/40" />
                  {[88, 72, 80, 54].map((w, j) => (
                    <span key={j} className="h-2.5 rounded-full bg-forest/10" style={{ width: `${w - i * 3}%` }} />
                  ))}
                  <span className="mt-3 h-2 w-1/3 rounded-full bg-forest/10" />
                </Frame>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div className="pointer-events-auto w-full max-w-[520px]" data-reveal="scale">
              <HexBadge h={40} tone="light" innerClassName="px-8 py-5 text-center sm:px-14 sm:py-7">
                <p className="serif-italic text-[22px] leading-tight sm:text-[26px]">We&apos;re collecting our first reviews.</p>
                <p className="mt-2 text-[12.5px] text-forest/75">Tried Velora Valley? We would love to hear what you think.</p>
                <Link href="/contact?topic=feedback" className="btn btn-sm mt-4">
                  Share your feedback
                </Link>
              </HexBadge>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── Quality promise ───────────────────────── */
const PROMISES = [
  { title: "Carefully selected ingredients", text: "Raw materials from carefully selected farms and trusted suppliers.", Icon: IconLeaf },
  { title: "Quality-controlled processing", text: "Clean, modern facilities with standardised processing to retain taste and goodness.", Icon: IconFactory },
  { title: "Multi-level quality checks", text: "Checks at multiple levels to ensure consistency, safety and freshness.", Icon: IconShield },
  { title: "Hygienic, sealed packaging", text: "Hygienic, sealed packaging to lock in freshness and ensure safety.", Icon: IconBox },
  { title: "Consistent quality", text: "A careful, well-monitored process for consistent quality, taste and freshness.", Icon: IconBadge },
  { title: "Distribution across India", text: "Bulk supply capability and timely delivery across India, with care and commitment.", Icon: IconTruck },
];

export function QualityPromise() {
  return (
    <section className="container-site relative py-10 md:py-16" aria-labelledby="promise-title">
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1fr_minmax(0,600px)] lg:gap-10">
        <div className="relative mx-auto h-[300px] w-full max-w-[480px] sm:h-[400px] lg:h-[480px] lg:max-w-[560px]" aria-hidden>
          {/* decorative backdrop (out of flow): a sage disc with a stitched ring, like a tray under the photographs */}
          <div data-deco className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(207,220,170,0.55),rgba(225,233,200,0.18)_62%,transparent_72%)]">
            <span className="absolute inset-[9%] rounded-full border-[1.5px] border-dashed border-forest/15" />
          </div>
          <div className="absolute left-[4%] top-[2%] w-[52%]" data-reveal="drop">
            <Polaroid src="/images/process/quality.webp" alt="" tilt={-5} ratio="4/5" sizes="300px" />
          </div>
          <div className="absolute right-[2%] top-[14%] w-[48%]" data-reveal="drop" data-delay="0.1">
            <Polaroid src="/images/process/sourcing.webp" alt="" tilt={6} ratio="1/1" sizes="280px" />
          </div>
          <div className="absolute bottom-[2%] left-[20%] w-[56%]" data-reveal="drop" data-delay="0.2">
            <Polaroid src="/images/products/roasted-super-seed-mix/lifestyle.webp" alt="" tilt={-1.5} ratio="5/4" sizes="320px" />
          </div>
          <p className="script absolute -right-2 bottom-[12%] hidden rotate-[-8deg] text-[32px] text-leaf sm:block">Freshness, sealed in.</p>
        </div>

        <div data-reveal="up" className="relative">
          <QualitySeal />
          <Frame tone="light" n={24} innerClassName="px-6 py-8 sm:px-10">
            <h2 id="promise-title" className="text-center text-display-sm" data-split="words">
              Our promise
            </h2>
            <ul className="mt-6 space-y-0">
              {PROMISES.map(({ title, text, Icon }) => (
                <li key={title} className="group relative border-b-[1.5px] border-forest/15 py-3 first:pt-0">
                  <span data-deco aria-hidden className="pointer-events-none absolute -bottom-[4px] left-0 h-[7px] w-[7px] rotate-45 border-[1.5px] border-gold bg-cream-light" />
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest text-gold-light shadow-[0_0_0_2px_#fbf8f1,0_0_0_3.5px_rgba(230,172,22,0.55)] transition-transform duration-500 ease-out-expo group-hover:rotate-[-12deg] group-hover:scale-110">
                      <IconCheck width={14} />
                    </span>
                    <h3 className="font-mono text-[14px] font-medium normal-case tracking-normal text-forest-deep" style={{ fontVariationSettings: "normal" }}>
                      {title}
                    </h3>
                    <Icon width={18} className="ml-auto shrink-0 text-gold-deep/70 transition-colors group-hover:text-leaf" />
                  </div>
                  <p className="mt-1.5 pl-10 text-[12.5px] leading-relaxed text-forest/70">{text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-center text-[11px] tracking-[0.12em] text-forest/70">
              <span className="relative before:absolute before:right-full before:top-1/2 before:mr-3 before:h-px before:w-10 before:bg-gold/60 after:absolute after:left-full after:top-1/2 after:ml-3 after:h-px after:w-10 after:bg-gold/60">
                FSSAI Lic. No. <span className="font-medium text-forest-deep">{site.fssaiLicense}</span>
              </span>
            </p>
            <div className="mt-5 flex justify-center">
              <ButtonLink href="/quality">See our quality process</ButtonLink>
            </div>
          </Frame>
        </div>
      </div>
    </section>
  );
}

/** Decorative, static hallmark on the promise card's corner: brand name around a leaf, in forest and gold. */
function QualitySeal() {
  return (
    <div data-deco aria-hidden className="pointer-events-none absolute -right-3 -top-7 z-10 h-[84px] w-[84px] rotate-[10deg] sm:-right-5 sm:-top-9 sm:h-[104px] sm:w-[104px]">
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-[0_10px_16px_rgba(11,42,29,0.28)]">
        <defs>
          <path id="qs-ring" d="M60 60 m -41 0 a 41 41 0 1 1 82 0 a 41 41 0 1 1 -82 0" />
        </defs>
        <circle cx="60" cy="60" r="58" fill="#13402d" />
        <circle cx="60" cy="60" r="53" fill="none" stroke="#f4cb4d" strokeWidth="1.2" />
        <circle cx="60" cy="60" r="29" fill="none" stroke="#f4cb4d" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 3" />
        <text fill="#f4cb4d" fontFamily="var(--font-mono)" fontSize="7.4" letterSpacing="1.2">
          {/* stretched to exactly one turn of the ring (2πr = 257.6), so the ends meet without overlapping */}
          <textPath href="#qs-ring" textLength="252" lengthAdjust="spacing">
            VELORA VALLEY • ANANTHA FOOD PRODUCTS •
          </textPath>
        </text>
        <path d="M60 44c8 6 10 15 0 30-10-15-8-24 0-30z" fill="#f4cb4d" />
        <path d="M60 50v26" stroke="#13402d" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/* ───────────────────────── Dates & Nuts circle ───────────────────────── */
export function DatesNutsCircle() {
  return (
    <section className="relative overflow-hidden py-10 md:py-16" aria-labelledby="circle-title">
      <h2 id="circle-title" className="sr-only">
        Dates and nuts
      </h2>
      <div className="relative mx-auto aspect-square w-[min(92vw,700px)]">
        <div className="absolute inset-0 text-forest" data-reveal="fade">
          <CircleText id="circle-dn" text="DRY FRUITS • NUTS • DATES • SEEDS • FROM THE VALLEY • " className="h-full w-full" size={700} />
        </div>
        {/* plate */}
        <div className="absolute inset-[11%] rounded-full bg-sage" data-reveal="scale">
          <div className="absolute inset-[3%] rounded-full border-[10px] border-dashed border-forest md:border-[16px]" />
          <div className="absolute inset-[7.5%]">
            <div className="relative h-full w-full overflow-hidden rounded-full bg-cream">
              <div className="absolute inset-0 [clip-path:polygon(0_0,100%_0,0_100%)]">
                <Image src="/images/products/kimia-dates/lifestyle.webp" alt="Velora Valley Kimia Dates" fill sizes="(min-width: 1024px) 640px, 70vw" className="scale-110 object-cover" />
              </div>
              <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                <Image src="/images/products/salted-roasted-pistachios/lifestyle.webp" alt="Velora Valley Salted and Roasted Pistachios" fill sizes="(min-width: 1024px) 640px, 70vw" className="scale-110 object-cover" />
              </div>
              <div className="absolute left-1/2 top-1/2 h-[3px] w-[150%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-[repeating-linear-gradient(90deg,#fbf8f1_0_14px,transparent_14px_24px)]" />
            </div>
          </div>
        </div>

        {/* cards (desktop overlap) */}
        <div className="absolute left-[-2%] top-[18%] hidden w-[280px] md:block xl:left-[-30%]" data-reveal="left">
          <CircleCard title="Dates" text="Safawi, Kimia and Arabian dates — seeded and seedless, in pouches, trays and gift boxes." href="/shop?category=dates" cta="Shop dates" />
        </div>
        <div className="absolute bottom-[14%] right-[-2%] hidden w-[280px] md:block xl:right-[-30%]" data-reveal="right">
          <CircleCard title="Nuts" text="Premium cashews, California almonds and salted, roasted pistachios." href="/shop?category=nuts" cta="Shop nuts" />
        </div>
      </div>
      <div className="container-site mt-6 grid grid-cols-2 gap-3 md:hidden">
        <CircleCard title="Dates" text="Safawi, Kimia and Arabian dates — seeded and seedless, in pouches, trays and gift boxes." href="/shop?category=dates" cta="Shop dates" />
        <CircleCard title="Nuts" text="Premium cashews, California almonds and salted, roasted pistachios." href="/shop?category=nuts" cta="Shop nuts" />
      </div>
    </section>
  );
}

function CircleCard({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return (
    <div className="drop">
      <div className="stamp text-center">
        <div className="px-2 py-3 sm:px-4 sm:py-5">
          <h3 className="text-[40px] leading-none sm:text-[56px]">{title}</h3>
          <p className="mt-2 text-[12.5px] leading-relaxed text-forest/80">{text}</p>
          <Link href={href} className="btn btn-forest mt-4 w-full">
            {cta}
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Business ───────────────────────── */
const BIZ_ICONS = { distributor: IconHandshake, retail: IconStore, bulk: IconBox, horeca: IconCloche, export: IconGlobe, franchise: IconBadge } as const;

export function BusinessSection() {
  return (
    <section className="grain relative overflow-hidden bg-forest-deep text-cream" aria-labelledby="biz-title">
      <div className="edge-dash [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
      <div className="absolute inset-0 opacity-25">
        <div className="absolute inset-x-0 -bottom-[10%] -top-[10%]" data-parallax="0.08">
          <Image src="/images/brand/valley-wide.webp" alt="" fill sizes="100vw" className="object-cover" />
        </div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-forest-deep via-forest-deep/80 to-forest-deep/95" />

      <div className="container-site relative grid grid-cols-1 gap-8 py-12 md:py-16 lg:grid-cols-[1fr_minmax(0,560px)] lg:items-center lg:gap-12">
        <div className="relative">
          <p className="script -rotate-3 text-[34px] text-gold-light" data-reveal="fade">
            Partner with us
          </p>
          <h2 id="biz-title" className="mt-1 max-w-[12ch] text-display-lg" data-split="words">
            Grow with Velora Valley
          </h2>
          <p className="mt-5 max-w-[46ch] text-[14px] text-cream/80" data-reveal="up">
            Premium quality dry fruits, seeds and ready-to-eat products crafted for modern retail, bulk supply and distribution across India.
          </p>
          <div className="relative mt-6 h-[190px] sm:h-[250px]" aria-hidden>
            <div className="absolute left-0 top-0 w-[44%] max-w-[240px]" data-reveal="drop">
              <Polaroid src="/images/process/distribution.webp" alt="" tilt={-5} ratio="4/3" sizes="240px" />
            </div>
            <div className="absolute left-[30%] top-[24%] w-[44%] max-w-[240px]" data-reveal="drop" data-delay="0.1">
              <Polaroid src="/images/process/packaging.webp" alt="" tilt={4} ratio="4/3" sizes="240px" />
            </div>
            <div className="absolute right-0 top-[4%] w-[30%] max-w-[170px]" data-reveal="scale" data-delay="0.2">
              <OctBadge value="6" label="Ways to partner" tone="gold" line="forest" />
            </div>
          </div>
        </div>

        <div data-reveal="up">
          <Frame tone="forest" line="cream" n={22} innerClassName="p-6 sm:p-9">
            <h3 className="serif-italic text-[28px] normal-case" style={{ fontVariationSettings: "'SOFT' 100, 'WONK' 1" }}>
              Business opportunities
            </h3>
            <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(BUSINESS_INTERESTS) as (keyof typeof BUSINESS_INTERESTS)[]).map((k) => {
                const Icon = BIZ_ICONS[k];
                return (
                  <li key={k}>
                    <Link
                      href={`/business?interest=${k}`}
                      className="group flex h-full items-center gap-3 rounded-[10px] border border-cream/15 p-3 transition-all duration-500 ease-out-expo hover:-translate-y-0.5 hover:border-gold hover:bg-cream/5"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-forest transition-colors duration-500 group-hover:bg-gold">
                        <Icon width={20} />
                      </span>
                      <span className="text-[13px] leading-snug">{BUSINESS_INTERESTS[k]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <ButtonLink href="/business" size="lg" icon={<IconArrowRight width={18} />}>
                Send a business enquiry
              </ButtonLink>
              <a href={`tel:${site.phones[0].replace(/\s/g, "")}`} className="link-underline text-[13px] text-cream/80">
                or call {site.phones[0]}
              </a>
            </div>
          </Frame>
        </div>
      </div>
    </section>
  );
}
