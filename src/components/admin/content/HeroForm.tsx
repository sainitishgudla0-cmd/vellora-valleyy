"use client";
import { useState } from "react";
import { DEFAULT_HERO, type HeroContent } from "@/data/hero";
import { adminApi, errorText } from "../api";
import { MediaField } from "./MediaField";
import { smallButton } from "./MediaLibrary";
import { Section, Text, type Errors } from "./fields";
import type { UploadMode } from "./upload";

const PACK_NAMES = ["Far left", "Left", "Centre", "Right", "Far right", "Front left (large)", "Front right (large)"];

export function HeroForm({ initial, mode }: { initial: HeroContent; mode: UploadMode }) {
  const [h, setH] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  type TextKey = { [K in keyof HeroContent]: HeroContent[K] extends string ? K : never }[keyof HeroContent];
  const text = (key: TextKey, label: string, extra: { rows?: number; maxLength?: number; hint?: string } = {}) => <Text label={label} value={h[key]} onChange={(v) => setH({ ...h, [key]: v })} error={errors[key]} {...extra} />;
  const setSlot = (list: "packs" | "polaroids", i: number, patch: Partial<{ src: string; alt: string }>) => setH((x) => ({ ...x, [list]: x[list].map((p, n) => (n === i ? { ...p, ...patch } : p)) }));
  const slot = (list: "packs" | "polaroids", i: number, name: string, hint?: string) => (
    <div key={`${list}-${i}`} className="space-y-2">
      <MediaField label={name} hint={hint} value={h[list][i].src} onChange={(src) => src && setSlot(list, i, { src })} mode={mode} error={errors[`${list}.${i}.src`]} />
      <Text label="Description for screen readers" value={h[list][i].alt} onChange={(alt) => setSlot(list, i, { alt })} error={errors[`${list}.${i}.alt`]} maxLength={120} />
    </div>
  );
  return (
    <form
      className="space-y-6"
      aria-label="Homepage hero"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg("");
        const r = await adminApi("PUT", "/api/admin/hero", h);
        setBusy(false);
        setErrors(r.ok ? {} : ((r.data.fields as Errors) ?? {}));
        setMsg(r.ok ? "Saved. The homepage is updated." : r.data.fields ? "Please check the highlighted fields." : errorText(r));
      }}
    >
      <Section title="Words">
        {text("headline", "Headline", { maxLength: 90 })}
        {text("subline", "Line under the headline", { maxLength: 80 })}
        {text("intro", "Intro text", { rows: 3, maxLength: 240 })}
        <div className="grid gap-5 sm:grid-cols-2">
          {text("eyebrow", "Small text above the headline", { maxLength: 40 })}
          {text("brandLine", "Company line", { maxLength: 60 })}
          {text("script", "Handwritten line (desktop)", { maxLength: 60 })}
          {text("place", "Location label", { maxLength: 60 })}
        </div>
      </Section>
      <Section title="Buttons" note="Links go to pages on this site, for example /shop or /shop?category=dates.">
        <div className="grid gap-5 sm:grid-cols-2">
          {text("primaryLabel", "Main button", { maxLength: 40 })}
          {text("primaryHref", "Main button link")}
          {text("secondaryLabel", "Second link", { maxLength: 60 })}
          {text("secondaryHref", "Second link address")}
        </div>
      </Section>
      <Section title="Background">
        <div className="grid gap-6 md:grid-cols-2">
          <MediaField label="Background photo" hint="Wide photo, at least 2000 px across." value={h.background} onChange={(u) => u && setH({ ...h, background: u })} mode={mode} error={errors.background} />
          <MediaField label="Background video" kind="video" hint="Optional. Plays silently over the photo; keep it short and small." value={h.video} onChange={(video) => setH({ ...h, video })} mode={mode} optional error={errors.video} />
        </div>
      </Section>
      <Section title="Product packs" note="Use PNG or WebP cut-outs with a transparent background.">
        <div className="grid gap-6 md:grid-cols-2">{PACK_NAMES.map((n, i) => slot("packs", i, n))}</div>
      </Section>
      <Section title="Side photos" note="Shown on desktop only.">
        <div className="grid gap-6 md:grid-cols-2">
          {slot("polaroids", 0, "Top photo")}
          {slot("polaroids", 1, "Lower photo")}
          <MediaField label="Rotating plate" value={h.plate} onChange={(u) => u && setH({ ...h, plate: u })} mode={mode} error={errors.plate} />
        </div>
      </Section>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : "Save homepage"}
        </button>
        <button
          type="button"
          className={smallButton}
          onClick={() => {
            setH(DEFAULT_HERO);
            setErrors({});
            setMsg("Original design loaded. Save to use it.");
          }}
        >
          Load original design
        </button>
        <a href="/" target="_blank" rel="noreferrer" className="text-[13px] underline">
          View homepage
        </a>
        <span role="status" className="text-[13px]">
          {msg}
        </span>
      </div>
    </form>
  );
}
