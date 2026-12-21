"use client";
import { useRef, useState } from "react";
import { adminApi, errorText } from "../api";
import { uploadMedia, type MediaItem, type UploadMode } from "./upload";

export const ACCEPT = { image: "image/jpeg,image/png,image/webp", video: "video/mp4,video/webm" } as const;
export const smallButton = "rounded-full border border-forest/30 px-3 py-1.5 text-[12px] hover:bg-sage disabled:opacity-50";

/* Previews use plain <img>: they are staff-only, already size-capped files, and must not depend on the optimiser. */
export function MediaThumb({ url, kind, alt = "" }: { url: string; kind: "image" | "video"; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return kind === "video" ? <video src={url} muted playsInline preload="metadata" className="h-full w-full object-contain" /> : <img src={url} alt={alt} loading="lazy" className="h-full w-full object-contain" />;
}

export function UploadButton({ mode, kinds, onDone, label = "Upload" }: { mode: UploadMode; kinds: ("image" | "video")[]; onDone: (m: MediaItem) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; text: string }>({ busy: false, text: "" });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={smallButton} disabled={state.busy || mode === "off"} onClick={() => input.current?.click()}>
        {state.busy ? "Uploading…" : label}
      </button>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        accept={kinds.map((k) => ACCEPT[k]).join(",")}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setState({ busy: true, text: "" });
          try {
            onDone(await uploadMedia(file, mode, (p) => setState({ busy: true, text: `${p}%` })));
            setState({ busy: false, text: "" });
          } catch (err) {
            setState({ busy: false, text: (err as Error).message });
          }
        }}
      />
      <span role="status" className="text-[12px] text-forest/70">
        {state.text}
      </span>
    </span>
  );
}

const size = (b: number) => (b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function MediaLibrary({ initial, mode }: { initial: MediaItem[]; mode: UploadMode }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState("");
  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <UploadButton mode={mode} kinds={["image", "video"]} label="Upload photo or video" onDone={(m) => setItems((l) => [m, ...l])} />
        <span className="text-[12px] text-forest/60">Photos: JPG, PNG or WebP. Videos: MP4 or WebM, up to 60 MB.</span>
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <p className="py-10 text-[14px] text-forest/60">Nothing uploaded yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" data-testid="media-list">
          {items.map((m) => (
            <li key={m.id} className="overflow-hidden rounded-[12px] border border-forest/15 bg-cream-light text-[12px]">
              <div className="aspect-square bg-white p-1">
                <MediaThumb url={m.url} kind={m.kind} alt={m.name} />
              </div>
              <div className="p-2.5">
                <p className="truncate" title={m.name}>
                  {m.name}
                </p>
                <p className="text-forest/60">
                  {m.kind === "video" ? "Video" : `${m.width} × ${m.height}`} · {size(m.sizeBytes)}
                </p>
                <button
                  type="button"
                  className="mt-1 underline"
                  aria-label={`Delete ${m.name}`}
                  onClick={async () => {
                    if (!window.confirm(`Delete "${m.name}"? This cannot be undone.`)) return;
                    setError("");
                    const r = await adminApi("DELETE", `/api/admin/media/${m.id}`);
                    if (r.ok) setItems((l) => l.filter((x) => x.id !== m.id));
                    else setError(errorText(r));
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
