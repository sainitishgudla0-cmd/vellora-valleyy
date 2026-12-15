# 0040: Video carousel hero, and a Loyalty Points page without a programme behind it

Status: built 2026-12-15, awaiting the owner's review. Replaces the illustrated hero (0038, 0039).

## Hero
- `src/components/home/video/`: the owner's two films, `public/videos/hero/`. Footage is untouched; only the MP4 index was
  moved to the front of the file so playback starts without fetching the end first. The originals stay with the owner.
- From 1024 px: words 39%, film 61%. Below: film first, then words.
- The films are 9:16, so the frame crops them. `framing` in `slides.ts` sets the crop per shot and changes only on the cuts.
- One film plays at a time, always muted. It moves on after 20 s or at the end, and later resumes where it stopped.
  Hovering, touching or keyboard focus holds it; there is a pause button; reduced motion starts paused.

## Navigation
- Loyalty Points replaces Quality. `/quality` still exists and is linked from the footer.
- The label is longer, so the right-hand links sit closer at 1024-1179, 1280-1345 and 1400-1535 px. Logo, cart and Shop Now
  keep their exact positions.

## Loyalty page
`/loyalty-points` is content only. Customer accounts, sign-in and order history exist; points, referrals and rewards do not.
The page uses the future tense and states no rates, values, welcome amount or expiry. "My Loyalty Points" is left out because
there is nothing to show. "Join now" opens `/account`, which needs `CUSTOMER_OTP_MODE=email` and SMTP to accept sign-ups.

Needed before the programme can open:
1. Business rules: earning rate, reward values, welcome and referral rewards, expiry, refund handling, terms.
2. A points ledger (append-only, per customer) with schema migration; points granted on delivered orders, reversed on refund.
3. Redemption at checkout, inside the order transaction.
4. Referral codes and abuse checks.
5. A points tab in `/account`, and admin adjustments with audit.

## Roll back
`refs/checkpoints/pre-video-carousel-2026-12-15` holds the whole tree before this change.
