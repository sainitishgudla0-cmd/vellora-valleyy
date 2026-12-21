"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { categories } from "@/data/categories";
import type { CategorySlug, ProductImages } from "@/data/types";
import { adminApi, errorText } from "../api";
import { MediaField } from "./MediaField";
import { UploadButton, smallButton } from "./MediaLibrary";
import { Section, Text, type Errors } from "./fields";
import type { UploadMode } from "./upload";

export interface PackDraft {
  id?: string;
  sku: string;
  label: string;
  weightGrams: string;
  price: string;
  mrp: string;
  shelfLife: string;
  hsCode: string;
  image: string | null;
}
export interface ProductDraft {
  name: string;
  tagline: string;
  description: string;
  primaryCategory: CategorySlug;
  categories: CategorySlug[];
  images: Partial<ProductImages>;
  uses: string[];
  note: string;
  featured: boolean;
}
export const EMPTY_PACK: PackDraft = { sku: "", label: "", weightGrams: "", price: "", mrp: "", shelfLife: "6 months from packaging date", hsCode: "", image: null };

const packBody = (p: PackDraft) => ({ sku: p.sku, label: p.label, weightGrams: Number(p.weightGrams), price: Number(p.price), mrp: Number(p.mrp), shelfLife: p.shelfLife, hsCode: p.hsCode, image: p.image });
const productBody = (d: ProductDraft) => ({ ...d, uses: d.uses.map((u) => u.trim()).filter(Boolean), note: d.note.trim() || null });

function PackFields({ pack, set, errors, mode }: { pack: PackDraft; set: (p: PackDraft) => void; errors: Errors; mode: UploadMode }) {
  const f = (key: Exclude<keyof PackDraft, "id" | "image">, label: string, extra: { hint?: string; inputMode?: "decimal" | "numeric" } = {}) => <Text label={label} value={pack[key]} onChange={(v) => set({ ...pack, [key]: v })} error={errors[key]} {...extra} />;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {f("label", "Pack size", { hint: "For example 250g" })}
        {f("weightGrams", "Weight in grams", { inputMode: "numeric" })}
        {f("price", "Selling price (₹)", { inputMode: "decimal" })}
        {f("mrp", "MRP (₹)", { inputMode: "decimal" })}
        {f("sku", "Barcode")}
        {f("hsCode", "HS code", { inputMode: "numeric", hint: "Invoices need a GST rate for this code" })}
        {f("shelfLife", "Shelf life")}
      </div>
      <MediaField label="Pack photo" hint="Optional. Replaces the main photo when this pack is selected." value={pack.image} onChange={(image) => set({ ...pack, image })} mode={mode} optional error={errors.image} />
    </div>
  );
}

/** One saved pack, or the form that adds another. Saves by itself, apart from the product's own details. */
function PackEditor({ productId, initial, mode, onClose }: { productId: string; initial: PackDraft; mode: UploadMode; onClose?: () => void }) {
  const router = useRouter();
  const [pack, setPack] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (method: string, url: string, body?: unknown) => {
    setBusy(true);
    setMsg("");
    const r = await adminApi(method, url, body);
    setBusy(false);
    setErrors(r.ok ? {} : ((r.data.fields as Errors) ?? {}));
    setMsg(r.ok ? "Saved" : errorText(r));
    if (r.ok) router.refresh();
    return r.ok;
  };
  return (
    <form
      className="rounded-[12px] border border-forest/15 p-4"
      aria-label={pack.id ? `Pack ${initial.label}` : "New pack"}
      onSubmit={async (e) => {
        e.preventDefault();
        if (pack.id) await run("PATCH", `/api/admin/variants/${pack.id}/details`, packBody(pack));
        else if (await run("POST", `/api/admin/products/${productId}/variants`, packBody(pack))) onClose?.();
      }}
    >
      <PackFields pack={pack} set={setPack} errors={errors} mode={mode} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="rounded-full bg-forest px-4 py-2 text-[12.5px] text-cream disabled:opacity-50" disabled={busy}>
          {pack.id ? "Save pack" : "Add pack"}
        </button>
        {pack.id ? (
          <button type="button" className="text-[12px] underline" disabled={busy} onClick={() => window.confirm(`Delete the ${initial.label} pack?`) && run("DELETE", `/api/admin/variants/${pack.id}/details`)}>
            Delete pack
          </button>
        ) : (
          <button type="button" className="text-[12px] underline" onClick={onClose}>
            Cancel
          </button>
        )}
        <span role="status" className="text-[12px] text-forest/70">
          {msg}
        </span>
      </div>
    </form>
  );
}

export function ProductForm({ id, slug, active = true, initial, packs, mode }: { id?: string; slug?: string; active?: boolean; initial: ProductDraft; packs: PackDraft[]; mode: UploadMode }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [first, setFirst] = useState<PackDraft>(EMPTY_PACK);
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const set = (patch: Partial<ProductDraft>) => setD((x) => ({ ...x, ...patch }));
  const setImage = (key: "lifestyle" | "front" | "back" | "cutout" | "video") => (url: string | null) =>
    setD((x) => {
      const images = { ...x.images };
      if (url) images[key] = url;
      else delete images[key];
      return { ...x, images };
    });
  const gallery = d.images.gallery ?? [];
  const setGallery = (g: string[]) => setD((x) => ({ ...x, images: { ...x.images, gallery: g } }));
  // the first pack's errors come back as "variants.0.sku"
  const packErrors = Object.fromEntries(Object.entries(errors).flatMap(([k, v]) => (k.startsWith("variants.0.") ? [[k.slice(11), v]] : []))) as Errors;

  const send = async (method: string, url: string, body?: unknown) => {
    setBusy(true);
    setMsg("");
    const r = await adminApi(method, url, body);
    setBusy(false);
    setErrors(r.ok ? {} : ((r.data.fields as Errors) ?? {}));
    setMsg(r.ok ? "Saved" : r.data.fields ? "Please check the highlighted fields." : errorText(r));
    return r;
  };

  return (
    <div className="space-y-6">
      <form
        className="space-y-6"
        aria-label="Product"
        onSubmit={async (e) => {
          e.preventDefault();
          if (id) {
            if ((await send("PATCH", `/api/admin/products/${id}`, productBody(d))).ok) router.refresh();
          } else {
            const r = await send("POST", "/api/admin/products", { ...productBody(d), variants: [packBody(first)] });
            if (r.ok) router.push(`/admin/products/${r.data.id}`);
          }
        }}
      >
        <Section title="Details">
          <Text label="Product name" value={d.name} onChange={(name) => set({ name })} error={errors.name} maxLength={80} />
          <Text label="Tagline" value={d.tagline} onChange={(tagline) => set({ tagline })} error={errors.tagline} maxLength={120} />
          <Text label="Description" rows={4} value={d.description} onChange={(description) => set({ description })} error={errors.description} maxLength={1200} hint="Health, nutrition and certification claims need approval before they go on the shop." />
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="label">Main category</span>
              <select className="input" value={d.primaryCategory} onChange={(e) => set({ primaryCategory: e.target.value as CategorySlug })}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend className="label">Also show in</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
                {categories
                  .filter((c) => c.slug !== d.primaryCategory)
                  .map((c) => (
                    <label key={c.slug} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={d.categories.includes(c.slug)} onChange={(e) => set({ categories: e.target.checked ? [...d.categories, c.slug] : d.categories.filter((s) => s !== c.slug) })} />
                      {c.short}
                    </label>
                  ))}
              </div>
            </fieldset>
          </div>
          <Text label="Ways to enjoy" rows={4} value={d.uses.join("\n")} onChange={(v) => set({ uses: v.split("\n") })} error={Object.entries(errors).find(([k]) => k.startsWith("uses"))?.[1]} hint="One per line, up to 8." />
          <Text label="Note for customers" value={d.note} onChange={(note) => set({ note })} error={errors.note} maxLength={400} hint="Optional" />
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={d.featured} onChange={(e) => set({ featured: e.target.checked })} /> Feature on the homepage
          </label>
        </Section>

        <Section title="Photos and video" note="Shown on the shop as soon as you save.">
          <div className="grid gap-6 md:grid-cols-2">
            <MediaField label="Main photo" hint="Used on cards, search and the product page." value={d.images.lifestyle ?? null} onChange={setImage("lifestyle")} mode={mode} error={errors["images.lifestyle"] && "Add a main photo"} />
            <MediaField label="Pack front" value={d.images.front ?? null} onChange={setImage("front")} mode={mode} optional error={errors["images.front"]} />
            <MediaField label="Pack back" value={d.images.back ?? null} onChange={setImage("back")} mode={mode} optional error={errors["images.back"]} />
            <MediaField label="Video" kind="video" hint="MP4 or WebM, up to 60 MB." value={d.images.video ?? null} onChange={setImage("video")} mode={mode} optional error={errors["images.video"]} />
          </div>
          <div>
            <p className="text-[13px] font-medium">More photos ({gallery.length} of 8)</p>
            <ul className="mt-2 flex flex-wrap gap-3">
              {gallery.map((url, i) => (
                <li key={url} className="w-24 text-center text-[12px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Extra photo ${i + 1}`} className="h-24 w-24 rounded-[10px] border border-forest/15 bg-white object-contain p-1" />
                  <button type="button" className="mt-1 underline" aria-label={`Remove extra photo ${i + 1}`} onClick={() => setGallery(gallery.filter((_, n) => n !== i))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {gallery.length < 8 && (
              <div className="mt-3">
                <UploadButton mode={mode} kinds={["image"]} label="Add photo" onDone={(m) => setGallery([...gallery, m.url])} />
              </div>
            )}
          </div>
        </Section>

        {!id && (
          <Section title="First pack size" note="You can add more pack sizes after saving.">
            <PackFields pack={first} set={setFirst} errors={packErrors} mode={mode} />
          </Section>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : id ? "Save product" : "Add product"}
          </button>
          {id && active && (
            <a href={`/product/${slug}`} target="_blank" rel="noreferrer" className="text-[13px] underline">
              View on the shop
            </a>
          )}
          <span role="status" className="text-[13px]">
            {msg}
          </span>
        </div>
      </form>

      {id && (
        <>
          <Section title="Pack sizes" note="Each pack saves on its own. Stock is managed in the Products table.">
            {packs.map((p) => (
              <PackEditor key={p.id} productId={id} initial={p} mode={mode} />
            ))}
            {adding ? (
              <PackEditor productId={id} initial={{ ...EMPTY_PACK, hsCode: packs[0]?.hsCode ?? "", shelfLife: packs[0]?.shelfLife ?? EMPTY_PACK.shelfLife }} mode={mode} onClose={() => setAdding(false)} />
            ) : (
              <button type="button" className={smallButton} onClick={() => setAdding(true)}>
                Add pack size
              </button>
            )}
          </Section>
          <Section title={active ? "Delete product" : "Deleted product"} note={active ? "Takes the product off the shop. Past orders keep it, and you can restore it later." : "This product is not on the shop. Restore it to sell it again."}>
            <button
              type="button"
              className={smallButton}
              disabled={busy}
              onClick={async () => {
                if (active && !window.confirm(`Delete ${initial.name} from the shop?`)) return;
                const r = active ? await send("DELETE", `/api/admin/products/${id}`) : await send("PATCH", `/api/admin/products/${id}`, { active: true });
                if (r.ok) router.refresh();
              }}
            >
              {active ? "Delete product" : "Restore product"}
            </button>
          </Section>
        </>
      )}
    </div>
  );
}
