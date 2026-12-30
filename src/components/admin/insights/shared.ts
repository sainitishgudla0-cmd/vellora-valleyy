import { formatPrice } from "@/lib/format";
import { compactRupees } from "@/lib/ops/insights";

export const PALETTE = ["var(--accent)", "var(--accent-2)", "var(--accent-3)", "var(--accent-4)", "var(--accent-5)"];
export const STATUS_LABEL: Record<string, string> = {
  pending_confirmation: "To confirm",
  awaiting_payment: "Awaiting payment",
  confirmed: "Confirmed",
  paid: "Paid",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const rupees = (paise: number) => (paise >= 10_000_000 ? compactRupees(paise) : formatPrice(Math.round(paise / 100) * 100));
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
