import { Marquee } from "@/components/ui/Ornaments";

/** The five product categories, in this order. */
const ITEMS = ["Dry Fruits", "Nuts", "Seeds", "Dates", "Chocolates"];
/** Copies inside one half of the marquee: together wider than the widest screen, so the loop never shows a gap. */
const COPIES = 5;

/**
 * The slim strip at the very top of every page, above the navigation (it scrolls away; the header sticks). The Marquee
 * renders the row twice and slides it by exactly one copy, so the loop has no seam. Its height is --strip-h (globals.css).
 * Reduced motion stops the animation globally.
 */
export function AnnouncementStrip() {
  return (
    <section aria-label="Our five categories: Dry Fruits, Nuts, Seeds, Dates and Chocolates" className="h-[var(--strip-h)] overflow-hidden bg-forest-deep text-cream/90" data-announcement>
      <Marquee speed={80} className="h-full items-center">
        {Array.from({ length: COPIES }, (_, c) =>
          ITEMS.map((t) => (
            <span key={`${c}-${t}`} className="flex shrink-0 items-center" aria-hidden={c > 0 || undefined}>
              <span className="whitespace-nowrap font-display text-[12.5px] font-medium leading-none tracking-[0.06em] lg:text-[13.5px]">{t}</span>
              <svg viewBox="0 0 24 24" className="mx-5 h-[9px] w-[9px] shrink-0 fill-gold lg:mx-7 lg:h-[10px] lg:w-[10px]" aria-hidden>
                <path d="M12 0c.7 6.3 2.9 9.6 12 12-9.1 2.4-11.3 5.7-12 12-.7-6.3-2.9-9.6-12-12C9.1 9.6 11.3 6.3 12 0z" />
              </svg>
            </span>
          )),
        )}
      </Marquee>
    </section>
  );
}
