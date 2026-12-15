import Image from "next/image";
import Link from "next/link";
import { site } from "@/config/site";
import { visibleCategories } from "@/data/categories";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { IconFacebook, IconInstagram, IconMail, IconPhone, IconPin, IconX } from "@/components/ui/Icons";
import { Polaroid } from "@/components/ui/Ornaments";

const company = [
  { label: "Our Story", href: "/our-story" },
  { label: "Quality Process", href: "/quality" },
  { label: "Business & Wholesale", href: "/business" },
  { label: "Contact", href: "/contact" },
  { label: "Shop All", href: "/shop" },
];

export function Footer() {
  return (
    <footer className="grain relative overflow-hidden bg-forest text-cream">
      <div className="edge-dash [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
      {/* watermark mark */}
      <Image
        src="/images/brand/mark-cream.png"
        alt=""
        width={420}
        height={520}
        className="pointer-events-none absolute -bottom-24 -right-16 w-[340px] opacity-[0.06] md:w-[460px]"
        aria-hidden
      />

      <div className="container-site relative pb-4 pt-7 md:pt-9">
        {/* big sign-off */}
        <div className="grid grid-cols-1 gap-6 border-b border-cream/15 pb-6 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-12">
          <div>
            <p className="script text-[30px] leading-none text-gold-light" data-reveal="up">
              From the valley, with care
            </p>
            <h2 className="mt-2 max-w-[22ch] text-[clamp(2rem,3.6vw,3.4rem)] leading-[0.9]" data-split="words">
              Nature&apos;s finest. Delivered to your table.
            </h2>
            <div className="mt-4 flex flex-wrap gap-3" data-reveal="up">
              <Link href="/shop" className="btn btn-lg max-sm:px-4 max-sm:py-2.5 max-sm:text-[15px]">
                Explore our products
              </Link>
              <Link href="/business" className="btn btn-lg btn-cream max-sm:px-4 max-sm:py-2.5 max-sm:text-[15px]">
                Business enquiry
              </Link>
            </div>
          </div>
          <div className="relative hidden h-[160px] w-[280px] lg:block" aria-hidden>
            <div className="absolute left-0 top-0 w-[122px]" data-reveal="drop">
              <Polaroid src="/images/products/kimia-dates/lifestyle.webp" alt="" tilt={-7} caption="Kimia dates" sizes="122px" />
            </div>
            <div className="absolute right-0 top-3 w-[128px]" data-reveal="drop" data-delay="0.1">
              <Polaroid src="/images/products/california-almonds/lifestyle.webp" alt="" tilt={6} caption="Almonds" sizes="128px" />
            </div>
          </div>
        </div>

        {/* columns */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 py-6 lg:grid-cols-[1.6fr_0.8fr_1fr_1.5fr_1.2fr] lg:gap-8">
          <div className="col-span-2 lg:col-span-1">
            <Image src="/images/brand/logo-cream.png" alt="Velora Valley" width={555} height={247} className="w-[140px]" />
            <p className="mt-3 max-w-[46ch] text-[13px] leading-snug text-cream/75">
              Velora Valley is the brand of {site.company}, Anantapur — manufacturers, processors and packers of dry fruits, nuts, seeds,
              dates and chocolates.
            </p>
            <div className="mt-3 flex gap-2">
              {[
                { href: site.social.instagram, label: "Instagram", Icon: IconInstagram },
                { href: site.social.facebook, label: "Facebook", Icon: IconFacebook },
                { href: site.social.x, label: "X", Icon: IconX },
              ].map(({ href, label, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Velora Valley on ${label}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-cream/25 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:border-gold hover:bg-gold hover:text-forest-deep"
                >
                  <Icon width={18} />
                </a>
              ))}
              <span className="ml-1 self-center text-[12px] text-cream/60">{site.social.handle}</span>
            </div>
          </div>

          <FooterCol title="Products">
            {visibleCategories.map((c) => (
              <li key={c.slug}>
                <Link href={`/shop?category=${c.slug}`} className="link-underline">
                  {c.label}
                </Link>
              </li>
            ))}
          </FooterCol>

          <FooterCol title="Company">
            {company.map((c) => (
              <li key={c.href}>
                <Link href={c.href} className="link-underline">
                  {c.label}
                </Link>
              </li>
            ))}
          </FooterCol>

          <div className="col-span-2 lg:col-span-1">
            <h3 className="serif-italic mb-3 border-b border-cream/20 pb-2 text-[24px] normal-case">Contact</h3>
            <ul className="space-y-2 text-[13px] text-cream/80">
              <li className="flex gap-2.5">
                <IconPin width={17} className="mt-0.5 shrink-0 text-gold" />
                <span>
                  {site.company}
                  <br />
                  {site.address.line1}, {site.address.city}, {site.address.state} {site.address.pincode}, {site.address.country}
                </span>
              </li>
              <li className="flex gap-2.5">
                <IconPhone width={17} className="mt-0.5 shrink-0 text-gold" />
                <span className="flex flex-wrap gap-x-3 lg:flex-col">
                  {site.phones.map((p) => (
                    <a key={p} href={`tel:${p.replace(/\s/g, "")}`} className="link-underline self-start">
                      {p}
                    </a>
                  ))}
                </span>
              </li>
              <li className="flex gap-2.5">
                <IconMail width={17} className="mt-0.5 shrink-0 text-gold" />
                <a href={`mailto:${site.email}`} className="link-underline break-all">
                  {site.email}
                </a>
              </li>
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <NewsletterForm />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-cream/15 pt-4 text-[11.5px] text-cream/60 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {site.company}. Velora Valley™ — all rights reserved.
          </p>
          <p>FSSAI Lic. No. {site.fssaiLicense}</p>
          <p>
            Business enquiries:{" "}
            <Link href="/business" className="link-underline text-cream">
              distributors, retail, HoReCa, export
            </Link>
          </p>
        </div>

        {/* credit required by the CC BY 4.0 licence of the robin in the homepage hero (public/models/hero/LICENSE.md) */}
        <p className="mt-2 text-[10.5px] text-cream/45" data-credit="hero-robin">
          Homepage robin: based on{" "}
          <a href="https://sketchfab.com/3d-models/robin--bird-ec1c6e2250824c3987cde64ea29ccd52" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream/80">
            &ldquo;Robin_ Bird&rdquo;
          </a>{" "}
          by{" "}
          <a href="https://sketchfab.com/Assets_Animated" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream/80">
            Assets_Animated
          </a>
          , licensed under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-cream/80">
            CC BY 4.0
          </a>
          .
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="serif-italic mb-3 border-b border-cream/20 pb-2 text-[24px] normal-case">{title}</h3>
      <ul className="space-y-1.5 text-[13px] text-cream/80">{children}</ul>
    </div>
  );
}
