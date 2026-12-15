import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { IconArrowRight, IconBag, IconHandshake, IconLeaf, IconSprout } from "@/components/ui/Icons";
import { CircleText } from "@/components/ui/Ornaments";
import { cn } from "@/lib/format";

/**
 * Loyalty Points (ADR 0040). There is no points programme behind this page yet: no ledger, balance, referral or
 * redemption exists. So it says what is planned, in the future tense, and gives no rates, values, expiry or welcome
 * amount. "Join now" opens the existing customer account. Change the wording only together with a real programme.
 */
export const metadata: Metadata = {
  title: "Loyalty Points",
  description: "Velora Valley Loyalty Points is opening soon: a simple way to get more from every order of dry fruits, nuts, seeds and dates.",
};

const JOIN = "/account";
const PACK = "/images/brand/packs";

const STEPS = [
  ["Enter your email", "Your email address is your account. There is no password to remember."],
  ["Confirm with a code", "We send a six-digit code to check that it is really you."],
  ["You are ready", "When points open, they will belong to the account you already have."],
];

const EARN = [
  { title: "Shop with Velora Valley", text: "Your orders are the heart of it. Points will follow what you buy while you are signed in.", image: "/images/products/premium-cashews/lifestyle.webp", alt: "Velora Valley Premium Cashews" },
  { title: "Bring a friend", text: "Know someone who would love a better snack drawer? Introducing them will count too.", image: "/images/brand/loyalty/share.webp", alt: "A friend smiling as a box of Velora Valley dates is passed over" },
  { title: "Join in on promotions", text: "Festivals and new arrivals will bring chances to earn. Each one will say clearly how it works.", image: "/images/products/safawi-dates/lifestyle.webp", alt: "Velora Valley Safawi Dates gift box" },
];

const BENEFITS = [
  { Icon: IconBag, title: "Points from your orders", text: "The things you already buy, giving a little back." },
  { Icon: IconSprout, title: "A welcome reward", text: "Something to start your balance when you become a member." },
  { Icon: IconHandshake, title: "Better with friends", text: "A thank-you when someone you invite becomes a customer." },
  { Icon: IconGift, title: "Rewards worth having", text: "Points to put towards the dry fruits, nuts and dates you love." },
];

function IconGift({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4 11h16v9.5H4zM3 7h18v4H3zM12 7v13.5M12 7C9.5 7 7 6.2 7 4.4 7 3.3 7.8 2.6 8.8 2.6 10.8 2.6 12 5 12 7zM12 7c2.5 0 5-.8 5-2.6 0-1.1-.8-1.8-1.8-1.8C13.2 2.6 12 5 12 7z" />
    </svg>
  );
}

/** the round seal with turning letters that marks each picture */
function Seal({ id, text, className, tone = "forest" }: { id: string; text: string; className?: string; tone?: "forest" | "gold" }) {
  return (
    <div aria-hidden className={cn("absolute z-10 grid aspect-square place-items-center rounded-full", tone === "forest" ? "bg-forest text-cream" : "bg-gold text-forest-deep", className)}>
      <CircleText id={id} size={300} text={text} className="absolute inset-0 h-full w-full" />
      <Image src={tone === "forest" ? "/images/brand/mark-cream.png" : "/images/brand/mark-forest.png"} alt="" width={420} height={520} sizes="80px" className="h-auto w-[30%]" />
    </div>
  );
}

function Pack({ name, alt, w, h, className, sizes = "(min-width: 1024px) 260px, 40vw" }: { name: string; alt: string; w: number; h: number; className: string; sizes?: string }) {
  return <Image src={`${PACK}/${name}.webp`} alt={alt} width={w} height={h} sizes={sizes} className={cn("absolute h-auto drop-shadow-[0_22px_22px_rgba(44,32,22,0.35)]", className)} />;
}

/** one numbered chapter: a picture and its words, side by side on wide screens */
function Chapter({ n, id, title, art, flip, children }: { n: string; id: string; title: string; art: ReactNode; flip?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="container-site grid scroll-mt-24 grid-cols-1 items-center gap-8 py-8 md:py-12 lg:grid-cols-2 lg:gap-20">
      <div className={cn("relative aspect-square overflow-hidden rounded-[18px] sm:aspect-[5/4] lg:aspect-square", flip && "lg:order-2")} data-reveal="up">
        {art}
      </div>
      <div className="lg:px-4">
        <h2 id={`${id}-title`} className="text-display-md text-forest">
          <span className="text-gold-deep">{n}.</span> {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

const body = "font-serif text-[17px] leading-relaxed text-forest-deep/90 md:text-[18px]";
const Join = ({ className }: { className?: string }) => (
  <ButtonLink href={JOIN} size="lg" variant="forest" className={className} icon={<IconArrowRight width={18} height={18} />}>
    Join now
  </ButtonLink>
);

export default function LoyaltyPage() {
  return (
    <div className="overflow-x-clip pb-20 md:pb-28">
      {/* introduction */}
      <section className="container-site grid grid-cols-1 items-center gap-10 pb-12 pt-8 md:pt-12 lg:grid-cols-2 lg:gap-20 lg:pb-16">
        <div>
          <nav aria-label="Breadcrumb" className="mb-6">
            <ol className="flex items-center gap-2 text-[12px] text-forest/70">
              <li>
                <Link href="/" className="link-underline">
                  Home
                </Link>
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden className="h-1 w-1 rotate-45 bg-gold" />
                <span aria-current="page" className="text-forest">
                  Loyalty Points
                </span>
              </li>
            </ol>
          </nav>
          <h1 className="text-[clamp(3rem,7vw,6.8rem)] leading-[0.88] text-forest">Velora Valley Loyalty Points</h1>
          <p className="mt-6 max-w-[34ch] font-serif text-[clamp(1.25rem,1.8vw,1.6rem)] leading-snug text-forest-deep">Shop, earn rewards and enjoy more from every order.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Join />
            <ButtonLink href="#earn" size="lg" variant="cream">
              See how it will work
            </ButtonLink>
          </div>
          <div data-loyalty-status className="mt-8 max-w-[52ch] rounded-[12px] bg-sage px-5 py-4 text-forest-deep">
            <p className="font-serif text-[18px] font-medium">Opening soon</p>
            <p className="mt-1 font-serif text-[16px] leading-relaxed">Points are not being collected yet. What they are worth, and the full terms, will be published here before the programme starts.</p>
          </div>
        </div>
        <div className="relative aspect-square overflow-hidden rounded-[18px] bg-[#dcb98a] sm:aspect-[5/4] lg:aspect-[10/11]">
          <div aria-hidden className="absolute inset-x-[9%] bottom-0 top-[16%] rounded-t-full bg-[#c98f5a]" />
          <Pack name="premium-cashews" alt="Velora Valley Premium Cashews" w={800} h={1091} className="bottom-[20%] left-[10%] w-[31%]" />
          <Pack name="roasted-super-seed-mix" alt="Velora Valley Roasted Super Seed Mix" w={745} h={1114} className="bottom-[20%] right-[10%] w-[29%]" />
          <Pack name="premium-black-raisins" alt="Velora Valley Premium Black Raisins" w={518} h={704} className="bottom-[17%] left-[35%] w-[31%]" />
          <Pack name="dates-chocolate" alt="Velora Valley Dates Chocolate" w={957} h={591} className="bottom-[7%] left-[14%] w-[38%]" />
          <Pack name="safawi-dates-box" alt="Velora Valley Safawi Dates gift box" w={598} h={468} className="bottom-[7%] right-[14%] w-[31%]" />
          <Seal id="seal-intro" text="Shop ✦ Earn ✦ Enjoy more ✦ " className="right-[5%] top-[5%] w-[26%]" />
        </div>
      </section>

      <Chapter
        n="01"
        id="sign-up"
        title="Sign up"
        art={
          <>
            <Image src="/images/brand/loyalty/dates-tray.webp" alt="An open box of Velora Valley Arabian seedless dates" fill sizes="(min-width: 1024px) 45vw, 92vw" className="object-cover" />
            <Seal id="seal-sign" text="Free to join ✦ Free to join ✦ " tone="gold" className="right-[5%] top-[5%] w-[28%]" />
          </>
        }
      >
        <p className={cn(body, "mt-5 max-w-[46ch]")}>Membership will live in your Velora Valley account, so joining starts with creating one. It is free and takes about a minute.</p>
        <ol className="mt-7 max-w-[50ch] divide-y divide-forest/15 border-y border-forest/15">
          {STEPS.map(([title, text]) => (
            <li key={title} className="py-4">
              <h3 className="text-[24px] leading-tight text-forest">{title}</h3>
              <p className={cn(body, "mt-1 !text-[16px]")}>{text}</p>
            </li>
          ))}
        </ol>
        <Join className="mt-8" />
      </Chapter>

      {/* earn */}
      <section id="earn" aria-labelledby="earn-title" className="mt-8 scroll-mt-20 bg-dough py-14 md:mt-12 md:py-20">
        <div className="container-site">
          <div className="grid grid-cols-1 items-end gap-4 lg:grid-cols-2 lg:gap-20">
            <h2 id="earn-title" className="text-display-md text-forest">
              <span className="text-gold-deep">02.</span> Earn points
            </h2>
            <p className={cn(body, "max-w-[46ch] lg:px-4")}>Three simple ways are planned. Nothing extra to learn: shop as you do now, and share what you like.</p>
          </div>
          <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-3">
            {EARN.map((e) => (
              <li key={e.title} data-reveal="up">
                <div className="relative aspect-[5/4] overflow-hidden rounded-[14px] bg-cream sm:aspect-[4/5]">
                  <Image src={e.image} alt={e.alt} fill sizes="(min-width: 640px) 31vw, 92vw" className="object-cover" />
                </div>
                <h3 className="mt-5 text-display-xs text-forest">{e.title}</h3>
                <p className={cn(body, "mt-2 max-w-[38ch] !text-[16px]")}>{e.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="h-8 md:h-12" />
      <Chapter
        n="03"
        id="redeem"
        title="Redeem rewards"
        flip
        art={
          <div className="grain absolute inset-0 bg-forest">
            <Image src="/images/brand/mark-cream.png" alt="" width={420} height={520} sizes="45vw" className="absolute left-1/2 top-1/2 h-auto w-[78%] -translate-x-1/2 -translate-y-1/2 opacity-[0.07]" />
            <div aria-hidden className="absolute bottom-[17%] left-1/2 h-[9%] w-[74%] -translate-x-1/2 rounded-[50%] bg-forest-deep/70 blur-md" />
            <Pack name="safawi-dates-box" alt="Velora Valley Safawi Dates gift box" w={598} h={468} className="bottom-[20%] left-1/2 w-[64%] -translate-x-1/2" sizes="(min-width: 1024px) 30vw, 60vw" />
            <Seal id="seal-redeem" text="Your points, your pick ✦ " tone="gold" className="left-[6%] top-[6%] w-[30%]" />
          </div>
        }
      >
        <p className={cn(body, "mt-5 max-w-[46ch]")}>A reward should feel like a treat, not homework. The idea is to let you put your points towards something from the range on a later order.</p>
        <p className={cn(body, "mt-4 max-w-[46ch]")}>You will be able to see your balance in your account and decide when to use it. The rewards and what each one takes will be listed here first.</p>
        <ButtonLink href="/shop" size="lg" variant="forest" className="mt-8">
          Browse the range
        </ButtonLink>
      </Chapter>

      <Chapter
        n="04"
        id="community"
        title="Join the community"
        art={
          <>
            <Image src="/images/brand/loyalty/community.webp" alt="Two friends on a red sofa, sharing Velora Valley dates" fill sizes="(min-width: 1024px) 45vw, 92vw" className="object-cover object-[50%_40%]" />
            <div className="absolute inset-x-0 bottom-0 bg-forest px-6 py-5 text-center text-cream">
              <p className="display text-[clamp(1.4rem,2.3vw,2.2rem)] leading-none">Packed in Anantapur. Shared everywhere.</p>
            </div>
          </>
        }
      >
        <p className={cn(body, "mt-5 max-w-[46ch]")}>Velora Valley is the brand of Anantha Food Products in Anantapur, and it grows one shared box at a time: at family tables, in office drawers, on the sofa with a friend.</p>
        <p className={cn(body, "mt-4 max-w-[46ch]")}>Loyalty Points is our way of saying thank you to the people who keep coming back. We would love you to be one of them.</p>
        <Join className="mt-8" />
      </Chapter>

      {/* benefits */}
      <section aria-labelledby="benefits-title" className="container-site pt-10 md:pt-14">
        <h2 id="benefits-title" className="text-center text-display-sm text-forest">
          What members can look forward to
        </h2>
        <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ Icon, title, text }) => (
            <li key={title} className="flex flex-col items-center rounded-[14px] bg-cream-light px-6 py-8 text-center" data-reveal="up">
              <span className="grid h-[76px] w-[76px] place-items-center rounded-full bg-sage-deep text-forest">
                <Icon className="h-9 w-9" />
              </span>
              <h3 className="mt-5 text-[27px] leading-none text-forest">{title}</h3>
              <p className={cn(body, "mt-2 max-w-[26ch] !text-[16px]")}>{text}</p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-8 flex max-w-[60ch] items-start justify-center gap-2 text-center font-serif text-[15px] text-forest/80">
          <IconLeaf width={18} height={18} className="mt-0.5 shrink-0 text-leaf" />
          <span>
            Planned benefits, not yet active. Questions?{" "}
            <Link href="/contact" className="underline underline-offset-4">
              Contact us
            </Link>
            .
          </span>
        </p>
      </section>
    </div>
  );
}
