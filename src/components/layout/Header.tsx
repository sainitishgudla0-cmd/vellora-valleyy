"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { nav, type NavItem } from "@/config/site";
import type { CategorySlug } from "@/data/types";
import { cartCount, useCart, useCartHydrated } from "@/store/cart";
import { useUI } from "@/store/ui";
import { cn, formatPrice } from "@/lib/format";
import { IconArrowRight, IconBag, IconChevron, IconClose } from "@/components/ui/Icons";
import { Roll } from "@/components/ui/Button";
import { MobileMenu } from "./MobileMenu";
import type { MenuProduct } from "./types";

type MenuKey = "dry-fruits" | "nuts-seeds" | "dates";

const MENU_CATS: Record<MenuKey, { cats: CategorySlug[]; title: string; href: string; feature: string; script: string }> = {
  "dry-fruits": { cats: ["dry-fruits"], title: "Dry Fruits", href: "/shop?category=dry-fruits", feature: "/images/products/premium-cashews/lifestyle.webp", script: "Handpicked goodness" },
  "nuts-seeds": { cats: ["nuts", "seeds"], title: "Nuts & Seeds", href: "/shop?category=nuts,seeds", feature: "/images/products/pumpkin-seeds/lifestyle.webp", script: "Small seeds, big crunch" },
  dates: { cats: ["dates"], title: "Dates", href: "/shop?category=dates", feature: "/images/products/safawi-dates/lifestyle.webp", script: "Sweet by nature" },
};

export function Logo({ className, tone = "forest" }: { className?: string; tone?: "forest" | "cream" }) {
  return (
    <Image
      src={tone === "forest" ? "/images/brand/logo-forest.png" : "/images/brand/logo-cream.png"}
      alt="Velora Valley"
      width={555}
      height={247}
      priority
      className={cn("h-auto", className)}
    />
  );
}

export function Header({ menuProducts }: { menuProducts: MenuProduct[] }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const lines = useCart((s) => s.lines);
  const hydrated = useCartHydrated();
  const count = hydrated ? cartCount(lines) : 0;
  const { openCart, menuOpen, setMenu } = useUI();
  const [open, setOpen] = useState<MenuKey | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [bump, setBump] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const prevCount = useRef(count);

  // transparent at the very top, solid once the page moves. Two thresholds (hysteresis) so the bar never flickers
  // when the scroll position hovers around one value.
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled((was) => (was ? y > 8 : y > 36));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // close menus on navigation
  useEffect(() => {
    setOpen(null);
    setMenu(false);
  }, [pathname, search, setMenu]);

  // cart badge bump
  useEffect(() => {
    if (count > prevCount.current) {
      setBump(true);
      const t = window.setTimeout(() => setBump(false), 600);
      prevCount.current = count;
      return () => window.clearTimeout(t);
    }
    prevCount.current = count;
  }, [count]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const enter = useCallback((k: MenuKey | null) => {
    window.clearTimeout(closeTimer.current);
    setOpen(k);
  }, []);
  const leave = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), 160);
  }, []);

  const isActive = (href: string) => {
    const [path, qs] = href.split("?");
    if (path === "/") return pathname === "/";
    if (qs) return pathname === path && search.get("category") === new URLSearchParams(qs).get("category");
    if (path === "/shop") return pathname.startsWith("/shop") && !search.get("category");
    return pathname.startsWith(path);
  };

  // Home and Shop are left out of the desktop bar: the centred logo goes home, and Shop Now leads to the shop
  const links = nav.filter((n) => n.href !== "/" && n.href !== "/shop");
  const left = links.slice(0, 3); // Dry Fruits · Nuts & Seeds · Dates
  const right = links.slice(3); // Our Story · Loyalty Points · Contact
  const home = pathname === "/";

  // a render function, not a component: a component declared here would remount (and drop focus) on every render
  const navLink = (item: NavItem) => {
    const menu = "menu" in item ? (item.menu as MenuKey) : null;
    const active = isActive(item.href);
    return (
      <li key={item.label} onMouseEnter={() => enter(menu)} className="relative">
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          aria-expanded={menu ? open === menu : undefined}
          aria-haspopup={menu ? "true" : undefined}
          onFocus={() => menu && enter(menu)}
          className={cn(
            "roll-host display relative flex items-center gap-1 whitespace-nowrap px-1 py-2.5 text-[clamp(16px,calc(8.9px+0.7vw),22px)] uppercase leading-none text-forest-deep xl:px-2",
            "after:absolute after:inset-x-1 after:bottom-0 after:h-[2.5px] after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-500 after:ease-out-expo hover:after:scale-x-100 xl:after:inset-x-2",
            (active || (menu && open === menu)) && "after:scale-x-100",
          )}
        >
          <Roll>{item.label}</Roll>
          {menu && <IconChevron width={15} height={15} className={cn("transition-transform duration-300", open === menu && "rotate-180")} />}
        </Link>
      </li>
    );
  };

  return (
    <>
      <header className="pointer-events-none sticky top-0 z-50 lg:pointer-events-auto" onMouseLeave={leave}>
        {/* ───────── desktop: links either side of a centred logo ───────── */}
        <div
          data-header-bar
          data-solid={scrolled ? "" : undefined}
          className={cn(
            "hidden border-b transition-[background-color,border-color,box-shadow,backdrop-filter] duration-500 ease-out lg:block",
            scrolled
              ? "border-forest/15 bg-cream-light/95 shadow-[0_10px_30px_-22px_rgba(11,42,29,.45)] backdrop-blur-md"
              : // at the top of the homepage the bar takes the hero's own flat cream (#f5f1e8, EditorialHero), so the two read as
                // one surface with no band behind the navigation; elsewhere it is clear over the page
                cn("border-transparent shadow-none", home ? "bg-[#f5f1e8]" : "bg-cream-light/0"),
          )}
        >
          <div className="mx-auto grid h-[var(--header-h)] max-w-[1880px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-5 xl:px-8 min-[1800px]:px-12">
            {/* The two link groups mirror each other around the logo: the same clearance from it and the same gap between
                links. The cart and Shop Now sit apart at the far right. */}
            <nav aria-label="Main" className="flex min-w-0 justify-end pr-[clamp(1rem,2vw,3.25rem)]">
              <ul className="flex items-center gap-[clamp(0.45rem,calc(3.5vw-1.8rem),3rem)]">{left.map(navLink)}</ul>
            </nav>
            <Link href="/" aria-label="Velora Valley home" className="block" onMouseEnter={() => enter(null)}>
              <Logo className="w-[clamp(152px,calc(80px+7vw),206px)]" />
            </Link>
            <div className="flex min-w-0 items-center">
              <ul
                aria-label="More"
                className="flex items-center gap-[clamp(0.45rem,calc(3.5vw-1.8rem),3rem)] pl-[clamp(1rem,2vw,3.25rem)] pr-1"
              >
                {right.map(navLink)}
              </ul>
              <div className="ml-auto flex shrink-0 items-center gap-0.5 xl:gap-1" onMouseEnter={() => enter(null)}>
                <button
                  onClick={openCart}
                  className="group relative flex h-11 w-11 items-center xl:h-[52px] xl:w-[52px] justify-center rounded-full transition-colors hover:bg-sage"
                  aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}
                >
                  <IconBag width={28} height={28} className="transition-transform duration-500 ease-out-expo group-hover:-rotate-12 group-hover:scale-110" />
                  <span
                    className={cn(
                      "absolute -right-0.5 -top-0.5 flex h-[23px] min-w-[23px] items-center justify-center rounded-full bg-gold px-1 text-[13px] font-semibold text-forest-deep transition-transform duration-300",
                      bump && "scale-125",
                      count === 0 && "opacity-0",
                    )}
                  >
                    {count}
                  </span>
                </button>
                <span aria-hidden className="mx-2 hidden h-8 w-px bg-forest/15 min-[1600px]:block" />
                <Link href="/shop" className="btn ml-1 flex h-[46px] items-center px-3 text-[16px] xl:h-[54px] xl:px-4 xl:text-[18px] min-[1400px]:px-5 min-[1400px]:text-[19px] min-[1600px]:ml-0 min-[1600px]:h-[58px] min-[1600px]:px-6 min-[1600px]:text-[20px] min-[1800px]:px-7 min-[1800px]:text-[21px]">
                  <Roll>Shop Now</Roll>
                  <IconArrowRight width={19} height={19} className="hidden min-[1600px]:block" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* dropdown panels */}
        <AnimatePresence>
          {open && (
            <motion.div
              key="panel"
              initial={{ opacity: 0, y: -10, clipPath: "inset(0 0 100% 0 round 14px)" }}
              animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0 round 14px)" }}
              exit={{ opacity: 0, y: -6, clipPath: "inset(0 0 100% 0 round 14px)", transition: { duration: 0.25 } }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => enter(open)}
              onMouseLeave={leave}
              className="pointer-events-auto absolute inset-x-6 top-full mx-auto mt-2 hidden max-w-site lg:block"
            >
              <div className="rounded-[14px] bg-cream-light p-6 shadow-lift">
                <CategoryPanel k={open} products={menuProducts} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ───────── mobile / tablet: the homepage ───────── */}
        {/* the hero's own quiet bar (owner's mobile reference): the menu at the left, the logo centred, the cart at the
            right with its count, on the hero's flat cream; once scrolled it turns solid so it stays readable */}
        {home && (
          <div
            data-home-mobile-bar
            className={cn(
              "pointer-events-auto grid h-[var(--header-h)] grid-cols-[54px_1fr_54px] items-center px-2.5 transition-[background-color,box-shadow] duration-500 sm:px-4 lg:hidden",
              scrolled ? "bg-cream-light/95 shadow-[0_10px_30px_-22px_rgba(11,42,29,.45)] backdrop-blur-md" : "bg-[#f5f1e8]",
            )}
          >
            <button
              onClick={() => setMenu(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="flex h-[54px] w-[54px] items-center justify-center rounded-full text-forest-deep transition-colors hover:bg-sage"
            >
              {menuOpen ? (
                <IconClose width={30} height={30} />
              ) : (
                <svg aria-hidden width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round">
                  <path d="M4 6.5h16M4 12h16M4 17.5h16" />
                </svg>
              )}
            </button>
            <Link href="/" aria-label="Velora Valley home" className="flex h-full items-center justify-center">
              <Logo className="w-[132px]" />
            </Link>
            <button
              onClick={openCart}
              aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}
              className="relative flex h-[54px] w-[54px] items-center justify-center rounded-full text-forest-deep transition-colors hover:bg-sage"
            >
              <IconBag width={31} height={31} />
              {count > 0 && (
                <span className={cn("absolute right-0.5 top-0.5 flex h-[23px] min-w-[23px] items-center justify-center rounded-full bg-gold px-1 text-[13px] font-semibold text-forest-deep transition-transform", bump && "scale-125")}>
                  {count}
                </span>
              )}
            </button>
          </div>
        )}

        {/* ───────── mobile / tablet: every other page ───────── */}
        <div className={cn("pointer-events-auto flex items-stretch gap-1.5 px-3 pt-3 transition min-[390px]:gap-2-colors duration-500 sm:px-4 lg:hidden", home && "hidden")}>
          <Link href="/shop" className="btn btn-sm h-[58px] px-3 text-[18px] min-[390px]:px-4">
            Shop
          </Link>
          <Link href="/" aria-label="Velora Valley home" className="flex h-[58px] min-w-0 flex-1 items-center justify-center rounded-[10px] px-1.5 bg-cream-light shadow-card">
            <Logo className="w-[118px]" />
          </Link>
          <button
            onClick={openCart}
            aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}
            className="relative flex h-[58px] w-[54px] shrink-0 items-center justify-center rounded-[10px] bg-cream-light shadow-card"
          >
            <IconBag width={28} height={28} />
            {count > 0 && (
              <span className={cn("absolute right-1 top-1 flex h-[21px] min-w-[21px] items-center justify-center rounded-full bg-gold px-1 text-[12px] font-semibold transition-transform", bump && "scale-125")}>
                {count}
              </span>
            )}
          </button>
          <button
            onClick={() => setMenu(!menuOpen)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            className="serif-italic flex h-[58px] items-center rounded-[10px] bg-sage px-3 text-[19px] min-[390px]:px-4 shadow-card"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </header>
      <MobileMenu products={menuProducts} />
    </>
  );
}

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
};

function CategoryPanel({ k, products }: { k: MenuKey; products: MenuProduct[] }) {
  const cfg = MENU_CATS[k];
  const list = products.filter((p) => p.categories.some((c) => cfg.cats.includes(c)));
  return (
    <div className="grid grid-cols-[300px_1fr] gap-8">
      <Link href={cfg.href} className="group relative block overflow-hidden rounded-[10px]">
        <div className="relative aspect-[4/5]">
          <Image src={cfg.feature} alt="" fill sizes="300px" className="object-cover transition-transform duration-1000 ease-out-expo group-hover:scale-105" />
        </div>
        <div className="absolute inset-x-3 bottom-3 rounded-[8px] bg-cream-light/95 p-3">
          <p className="script text-[24px] text-leaf">{cfg.script}</p>
          <p className="display text-[26px] leading-none">All {cfg.title}</p>
        </div>
      </Link>
      <div>
        <div className="mb-4 flex items-baseline justify-between border-b border-forest/15 pb-3">
          <h3 className="text-[34px] leading-none">{cfg.title}</h3>
          <Link href={cfg.href} className="link-underline text-[13px]">
            View all {list.length}
          </Link>
        </div>
        <motion.ul variants={stagger} initial="hidden" animate="show" className="grid grid-cols-3 gap-x-6 gap-y-1">
          {list.slice(0, 15).map((p) => (
            <motion.li key={p.slug} variants={item}>
              <Link href={`/product/${p.slug}`} className="group flex items-center gap-3 rounded-[8px] p-2 transition-colors hover:bg-sage/60">
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-dough">
                  <Image src={p.image} alt="" fill sizes="48px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] leading-tight">{p.name}</span>
                  <span className="text-[11px] text-forest/60">from {formatPrice(p.fromPrice)}</span>
                </span>
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </div>
  );
}
