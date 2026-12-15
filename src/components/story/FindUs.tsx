"use client";
import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import { cn } from "@/lib/format";
import { IconArrowRight } from "@/components/ui/Icons";
import { REGION, STREETS } from "./findUsMap";

/**
 * Our Story: "Come find us". The address, contact and directions on the left; on the right a blueprint of where we
 * are, drawn from open data (OpenStreetMap streets, geoBoundaries states), with two views: the streets around JNTU
 * Road, and the region (Anantapur in South India).
 *
 * Only verified details from `site` are shown. KM Colony itself is not mapped, so the street view marks the JNTU Road
 * area named in the address rather than a pin on a building; Get directions searches the full address.
 */
type View = "map" | "region";

const fullAddress = `${site.address.line1}, ${site.address.city}, ${site.address.state} ${site.address.pincode}, ${site.address.country}`;
const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${site.company}, ${fullAddress}`)}`;
const tel = (p: string) => `tel:${p.replace(/\s/g, "")}`;

export function FindUs() {
  const [view, setView] = useState<View>("map");
  const [copied, setCopied] = useState(false);
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(false);
  const plate = useRef<HTMLDivElement>(null);

  // draw the blueprint the first time it scrolls into view
  useEffect(() => {
    const el = plate.current;
    if (!el) return;
    setReady(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${site.company}, ${fullAddress}`);
      setCopied(true);
    } catch {
      /* clipboard unavailable: the address is on screen to select */
    }
  };

  return (
    <section aria-labelledby="find-us-title" className="relative overflow-hidden bg-cream py-20 md:py-28">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-center lg:gap-16 lg:px-10 xl:gap-24 xl:px-14">
        {/* ── left: the details ── */}
        <div className="lg:py-6">
          <p className="eyebrow text-[12px] text-forest/60" data-reveal="fade">
            ( Where we are )
          </p>
          <h2 id="find-us-title" className="display mt-4 max-w-[3.6em] text-[clamp(3.6rem,8.4vw,8.6rem)] leading-[0.84] text-forest-deep" data-split="words">
            Come find us
          </h2>
          <p className="mt-6 max-w-[44ch] text-[clamp(1rem,1.25vw,1.15rem)] leading-relaxed text-forest/85" data-reveal="up">
            From the heart of Anantapur, Andhra Pradesh, we bring carefully sourced goodness straight from our valley to your home.
          </p>

          <div className="mt-9" data-reveal="up">
            <p className="eyebrow flex items-center gap-2.5 text-[12px] text-leaf">
              <span aria-hidden className="h-2 w-2 rounded-full bg-leaf" />
              {site.company} · {site.name}
            </p>
            <address className="mt-3 font-serif text-[clamp(1.35rem,2.1vw,2.2rem)] not-italic leading-[1.15] text-forest-deep">
              {site.address.line1}
              <br />
              {site.address.city}, {site.address.state} {site.address.pincode}
            </address>
            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4">
              <a
                href={directions}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-3 rounded-[8px] border-[1.5px] border-forest-deep px-5 py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.14em] text-forest-deep transition-colors duration-300 hover:bg-forest-deep hover:text-cream"
              >
                Get directions
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="transition-transform duration-500 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
                  <path d="M3 11 11 3M5 3h6v6" stroke="currentColor" strokeWidth="1.6" />
                </svg>
                <span className="sr-only">(opens Google Maps in a new tab)</span>
              </a>
              <button
                type="button"
                onClick={copy}
                className="group inline-flex items-center gap-2 font-mono text-[13px] font-medium uppercase tracking-[0.14em] text-forest-deep"
              >
                <span className="link-underline [background-size:100%_1.5px]">{copied ? "Address copied" : "Copy address"}</span>
                <IconArrowRight width={15} height={15} className="transition-transform duration-300 group-hover:translate-x-1" />
              </button>
              <span role="status" className="sr-only">
                {copied ? "Address copied to the clipboard" : ""}
              </span>
            </div>
          </div>

          {/* contact rows */}
          <dl className="mt-10 border-t border-forest/20" data-reveal="up">
            {site.hours && (
              <Row label="Hours">
                <p>{site.hours}</p>
              </Row>
            )}
            <Row label="Call us">
              <ul className="flex flex-wrap gap-2">
                {site.phones.map((p) => (
                  <li key={p}>
                    <a
                      href={tel(p)}
                      className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-forest/30 px-4 py-2 font-mono text-[12.5px] font-medium tracking-[0.06em] text-forest-deep transition-colors hover:border-forest-deep hover:bg-forest-deep hover:text-cream"
                    >
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full border border-current" />
                      {p}
                    </a>
                  </li>
                ))}
              </ul>
            </Row>
            <Row label="Write to us">
              <a href={`mailto:${site.email}`} className="link-underline break-all">
                {site.email}
              </a>
            </Row>
            <Row label="Enquiries">
              <p className="flex flex-wrap gap-x-6 gap-y-1">
                <a href="/contact" className="link-underline">
                  Contact form
                </a>
                <a href="/business" className="link-underline">
                  Distributors, retail &amp; wholesale
                </a>
              </p>
            </Row>
          </dl>
        </div>

        {/* ── right: the blueprint ── */}
        <div ref={plate} data-ready={ready ? "" : undefined} data-inview={inView ? "" : undefined} className="find-plate relative">
          <div className="relative aspect-[10/11] w-full overflow-hidden rounded-[18px] bg-forest-deep shadow-lift">
            <Blueprint />
            <Layer active={view === "map"} origin={`${(STREETS.area[0] / 10).toFixed(1)}% ${(STREETS.area[1] / 11).toFixed(1)}%`}>
              <StreetView />
            </Layer>
            <Layer active={view === "region"} origin={`${(REGION.cities[0].x / 10).toFixed(1)}% ${(REGION.cities[0].y / 11).toFixed(1)}%`}>
              <RegionView />
            </Layer>

            {/* title block, as on a drawing sheet */}
            <div className="pointer-events-none absolute left-4 top-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.16em] text-cream/70 sm:left-6 sm:top-6 sm:text-[11px]">
              <p className="text-cream">Velora Valley</p>
              <p>{view === "map" ? "Sheet 01 · JNTU Road, Anantapur" : "Sheet 02 · South India"}</p>
            </div>

            {/* view switch */}
            <div
              role="group"
              aria-label="Map view"
              className="absolute bottom-4 right-4 flex rounded-full border border-cream/25 bg-forest-deep/80 p-1 backdrop-blur-sm sm:bottom-6 sm:right-6"
            >
              {(
                [
                  ["map", "Map"],
                  ["region", "Region"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "rounded-full px-4 py-2 font-mono text-[12px] font-medium uppercase tracking-[0.14em] transition-colors duration-300 sm:px-5",
                    view === v ? "bg-cream text-forest-deep" : "text-cream/80 hover:text-cream",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="pointer-events-none absolute bottom-4 left-4 max-w-[46%] font-mono text-[9.5px] leading-snug text-cream/50 sm:bottom-6 sm:left-6 sm:text-[10px]">
              {view === "map" ? "© OpenStreetMap contributors" : "Boundaries: geoBoundaries (CC BY 4.0)"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-forest/20 py-5 sm:grid-cols-[150px_1fr] sm:gap-6">
      <dt className="eyebrow pt-1 text-[12px] text-forest-deep">{label}</dt>
      <dd className="text-[15px] text-forest/85">{children}</dd>
    </div>
  );
}

/** a view of the plate: crossfades and scales from the marker when switched */
function Layer({ active, origin, children }: { active: boolean; origin: string; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!active}
      className={cn(
        "absolute inset-0 transition-[opacity,transform,filter] duration-[900ms] ease-out-expo",
        active ? "opacity-100 [transform:scale(1)] [filter:blur(0)]" : "pointer-events-none opacity-0 [transform:scale(1.08)] [filter:blur(3px)]",
      )}
      style={{ transformOrigin: origin }}
    >
      {children}
    </div>
  );
}

/** drafting grid and edge ticks shared by both views */
function Blueprint() {
  const ticks = Array.from({ length: 21 }, (_, i) => i * 50);
  return (
    <svg viewBox="0 0 1000 1100" className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="none">
      <defs>
        <pattern id="fu-grid" width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M50 0H0V50" fill="none" stroke="#f5efe4" strokeOpacity=".06" strokeWidth="1" />
        </pattern>
        <pattern id="fu-grid-major" width="250" height="250" patternUnits="userSpaceOnUse">
          <path d="M250 0H0V250" fill="none" stroke="#f5efe4" strokeOpacity=".1" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="1000" height="1100" fill="url(#fu-grid)" />
      <rect width="1000" height="1100" fill="url(#fu-grid-major)" />
      <rect x="14" y="14" width="972" height="1072" fill="none" stroke="#f5efe4" strokeOpacity=".22" strokeWidth="1.2" />
      {ticks.map((t) => (
        <g key={t} stroke="#f5efe4" strokeOpacity=".3" strokeWidth="1">
          <path d={`M${t} 14v${t % 250 ? 6 : 12}M${t} 1086v-${t % 250 ? 6 : 12}`} />
          <path d={`M14 ${t}h${t % 250 ? 6 : 12}M986 ${t}h-${t % 250 ? 6 : 12}`} />
        </g>
      ))}
    </svg>
  );
}

function StreetView() {
  const [ax, ay] = STREETS.area;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a static vector sheet; nothing to optimise */}
      <img src="/images/brand/find-us/streets.svg" alt="" className="fu-draw absolute inset-0 h-full w-full" style={{ ["--fx" as string]: `${ax / 10}%`, ["--fy" as string]: `${ay / 11}%` }} />
      <svg viewBox={STREETS.viewBox} className="absolute inset-0 h-full w-full" role="img" aria-label="Street map of the JNTU Road area of Anantapur, where Velora Valley is based">
        {/* road names */}
        <g className="fu-late" fontFamily="var(--font-mono)" fontSize="15" letterSpacing="2.5" fill="#f5efe4" fillOpacity=".72">
          {STREETS.labels.map((l, i) => (
            <g key={l.text}>
              <path id={`fu-road-${i}`} d={l.d} fill="none" />
              <text dy="-7">
                <textPath href={`#fu-road-${i}`} startOffset="50%" textAnchor="middle">
                  {l.text}
                </textPath>
              </text>
            </g>
          ))}
        </g>
        {STREETS.campus && (
          <text className="fu-late" x={STREETS.area[0] - 34} y={STREETS.campus[1] + 40} textAnchor="end" fontFamily="var(--font-serif)" fontStyle="italic" fontSize="21" fill="#f5efe4" fillOpacity=".75">
            JNTU College of Engineering
          </text>
        )}
        {/* JNTU Road, the road in our address */}
        <path className="fu-route" d={STREETS.jntu} pathLength={1} fill="none" stroke="#e6ac16" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path id="fu-jntu" d={STREETS.jntuLabel} fill="none" />
        <text className="fu-late" dy="-12" fontFamily="var(--font-mono)" fontSize="16" fontWeight="500" letterSpacing="3" fill="#f4cb4d">
          <textPath href="#fu-jntu" startOffset="50%" textAnchor="middle">
            JNTU ROAD
          </textPath>
        </text>
        {/* the area named in the address */}
        <g className="fu-pin" style={{ transformOrigin: `${ax}px ${ay}px` }}>
          <circle cx={ax} cy={ay} r="64" fill="#e6ac16" fillOpacity=".1" stroke="#e6ac16" strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="5 6" />
          <circle className="fu-pulse" cx={ax} cy={ay} r="22" fill="none" stroke="#f4cb4d" strokeWidth="2" style={{ transformOrigin: `${ax}px ${ay}px` }} />
          <circle cx={ax} cy={ay} r="15" fill="#0b2a1d" stroke="#f5efe4" strokeWidth="3" />
          <circle cx={ax} cy={ay} r="8" fill="#e6ac16" />
          <path d={`M${ax + 18} ${ay - 12}l52 -52h150`} fill="none" stroke="#f5efe4" strokeOpacity=".8" strokeWidth="1.5" />
          <text x={ax + 76} y={ay - 74} fontFamily="var(--font-serif)" fontSize="34" fill="#f5efe4">
            Velora Valley
          </text>
          <text x={ax + 76} y={ay - 44} fontFamily="var(--font-mono)" fontSize="14" letterSpacing="2" fill="#f5efe4" fillOpacity=".7">
            KM COLONY · JNTU ROAD
          </text>
        </g>
        {/* north and scale (1000 units = 3.6 km) */}
        <g className="fu-late" stroke="#f5efe4" fill="none" strokeWidth="1.5" strokeOpacity=".8">
          <path d="M910 96l-16 40 16-10 16 10z" fill="#f5efe4" fillOpacity=".85" />
          <text x="910" y="86" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="15" fill="#f5efe4" stroke="none">
            N
          </text>
          <path d="M760 1010v10h139v-10M829.5 1015v5" />
          <text x="829.5" y="1000" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="14" letterSpacing="2" fill="#f5efe4" fillOpacity=".75" stroke="none">
            500 M
          </text>
        </g>
      </svg>
    </>
  );
}

function RegionView() {
  const [home, ...others] = REGION.cities;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a static vector sheet; nothing to optimise */}
      <img src="/images/brand/find-us/region.svg" alt="" className="absolute inset-0 h-full w-full" />
      <svg viewBox={REGION.viewBox} className="absolute inset-0 h-full w-full" role="img" aria-label="Map of South India showing Anantapur in Andhra Pradesh, with distances to Bengaluru, Hyderabad and Chennai">
        <text x={REGION.apLabel[0]} y={REGION.apLabel[1]} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="17" letterSpacing="5" fill="#f5efe4" fillOpacity=".75">
          ANDHRA PRADESH
        </text>
        {others.map((c) => {
          const mx = (home.x + c.x) / 2;
          const my = (home.y + c.y) / 2;
          return (
            <g key={c.name}>
              <path d={`M${home.x} ${home.y}L${c.x} ${c.y}`} stroke="#f4cb4d" strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="4 6" />
              <text x={mx + 10} y={my} fontFamily="var(--font-mono)" fontSize="14" letterSpacing="1.5" fill="#f4cb4d">
                {c.km} KM
              </text>
              <circle cx={c.x} cy={c.y} r="6" fill="#0b2a1d" stroke="#f5efe4" strokeWidth="2" />
              <text x={c.x + 14} y={c.y + 5} fontFamily="var(--font-serif)" fontSize="22" fill="#f5efe4" fillOpacity=".9">
                {c.name}
              </text>
            </g>
          );
        })}
        <circle className="fu-pulse" cx={home.x} cy={home.y} r="18" fill="none" stroke="#f4cb4d" strokeWidth="2" style={{ transformOrigin: `${home.x}px ${home.y}px` }} />
        <circle cx={home.x} cy={home.y} r="11" fill="#0b2a1d" stroke="#f5efe4" strokeWidth="2.5" />
        <circle cx={home.x} cy={home.y} r="6" fill="#e6ac16" />
        <text x={home.x - 18} y={home.y - 16} textAnchor="end" fontFamily="var(--font-serif)" fontSize="30" fill="#f5efe4">
          Anantapur
        </text>
        <text x={home.x - 18} y={home.y + 8} textAnchor="end" fontFamily="var(--font-mono)" fontSize="13" letterSpacing="2" fill="#f5efe4" fillOpacity=".7">
          VELORA VALLEY
        </text>
        <text x="40" y="150" fontFamily="var(--font-mono)" fontSize="13" letterSpacing="2" fill="#f5efe4" fillOpacity=".55">
          DISTANCES IN A STRAIGHT LINE
        </text>
      </svg>
    </>
  );
}
