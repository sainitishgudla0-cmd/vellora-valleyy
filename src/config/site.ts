/**
 * Central, editable brand + business configuration.
 * All contact details below are taken from the Velora Valley brochure (back cover).
 * Update them here — every page, the footer and structured data read from this file.
 */
export const site = {
  name: "Velora Valley",
  company: "Anantha Food Products",
  tagline: "Nature's Finest. Delivered to Your Table.",
  description: "Premium dry fruits, nuts, seeds, dates and chocolates from Velora Valley by Anantha Food Products, Anantapur.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  /** Brochure cover line describing the business */
  manufacturerLine:
    "Manufacturers, processors and packers of dry fruits, nuts, all types of dates and seeds, chocolates, jams, tutti frutti, candied karonda cherry and mixed jellies.",
  address: {
    line1: "2-29-1 KM Colony, JNTU Road",
    city: "Anantapur",
    state: "Andhra Pradesh",
    pincode: "515002",
    country: "India",
  },
  /**
   * Opening hours for visitors. Not stated in the brochure, so left empty and not shown anywhere.
   * Fill in once confirmed, e.g. "Mon–Sat · 9:30 am – 6:30 pm", and the Our Story "Come find us" section shows it.
   */
  hours: "" as string,
  phones: ["+91 7032405058", "+91 8978832289", "+91 9381411247"],
  email: "business@veloravalley.com",
  website: "www.veloravalley.com",
  fssaiLicense: "10126013000012",
  /** Brochure lists "@veloravalley" on Facebook, Instagram and X; verify the URLs before launch. */
  social: {
    handle: "@veloravalley",
    facebook: "https://www.facebook.com/veloravalley",
    instagram: "https://www.instagram.com/veloravalley",
    x: "https://x.com/veloravalley",
  },
  currency: "INR",
  /**
   * Delivery fee in paise added to every order. Brochure does not specify
   * delivery charges, so this defaults to 0 and the note explains how charges
   * are confirmed. Change both when a delivery policy is decided.
   */
  delivery: {
    fee: 0,
    note: "Any delivery charges for your pincode will be confirmed by our team before dispatch.",
  },
  /** Prices are initialised from brochure MRPs and can be edited in the admin dashboard. */
  priceNote: "Prices shown are brochure MRPs (inclusive of all taxes) and may be updated.",
  /** Pay-on-delivery order requests. Set to false to disable. */
  allowCashOnDelivery: true,
} as const;

export const nav = [
  { label: "Home", href: "/" },
  {
    label: "Shop",
    href: "/shop",
    menu: "shop" as const,
  },
  { label: "Dry Fruits", href: "/shop?category=dry-fruits", menu: "dry-fruits" as const },
  { label: "Nuts & Seeds", href: "/shop?category=nuts,seeds", menu: "nuts-seeds" as const },
  { label: "Dates", href: "/shop?category=dates", menu: "dates" as const },
  { label: "Our Story", href: "/our-story" },
  { label: "Loyalty Points", href: "/loyalty-points" },
  { label: "Contact", href: "/contact" },
];

export type NavItem = (typeof nav)[number];

/**
 * Testimonials. The brochure contains no customer reviews, so this list is empty.
 * Add real, approved quotes here and the review showcase on the home page renders them automatically:
 *   { quote: "...", name: "Priya S.", context: "Hyderabad", rating: 5, product: "kimia-dates", theme: "Gifting experiences" }
 * Only publish what the customer agreed to share. Names are shown as first name + initial whatever is entered here;
 * never put emails or phone numbers in these fields.
 */
export interface Testimonial {
  quote: string;
  name: string;
  /** city or region, if the customer agreed to show it */
  context?: string;
  /** 1-5, the customer's own rating */
  rating?: number;
  /** slug of the product the review is about (src/data/products.ts) */
  product?: string;
  /** true only when the review was matched to a real order */
  verified?: boolean;
  /** presentation category shown in the review stepper, e.g. "Everyday favourites" */
  theme?: string;
  /** the customer's own milestone, as they told it, e.g. "Third order" or "Ordered for Diwali gifting" */
  milestone?: string;
  /** customer photo or video under /public, shared with the customer's permission */
  image?: string;
  video?: string;
}
export const testimonials: Testimonial[] = [];
