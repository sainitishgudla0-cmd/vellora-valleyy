"use client";
import { useState } from "react";
import { adminApi, errorText } from "../api";
import { MediaThumb, UploadButton, smallButton } from "./MediaLibrary";
import type { MediaItem, UploadMode } from "./upload";

/** One photo or video slot: shows the current file; replace it by uploading or by picking from the library. */
export function MediaField({ label, hint, kind = "image", value, onChange, mode, optional = false, error }: { label: string; hint?: string; kind?: "image" | "video"; value: string | null; onChange: (url: string | null) => void; mode: UploadMode; optional?: boolean; error?: string }) {
  const [library, setLibrary] = useState<MediaItem[] | null>(null);
  const [message, setMessage] = useState("");
  return (
    <div role="group" aria-label={label} className="flex gap-3">
      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[10px] border border-forest/15 bg-white p-1">{value ? <MediaThumb url={value} kind={kind} alt={label} /> : <span className="flex h-full items-center justify-center text-[11px] text-forest/50">None</span>}</div>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{label}</p>
        {hint && <p className="text-[12px] text-forest/60">{hint}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <UploadButton mode={mode} kinds={[kind]} label={value ? "Replace" : "Upload"} onDone={(m) => onChange(m.url)} />
          <button
            type="button"
            className={smallButton}
            aria-expanded={library !== null}
            onClick={async () => {
              if (library) return setLibrary(null);
              const r = await adminApi("GET", "/api/admin/media");
              if (!r.ok) return setMessage(errorText(r));
              setMessage("");
              setLibrary((r.data.media as MediaItem[]).filter((m) => m.kind === kind));
            }}
          >
            {library ? "Close library" : "Choose from library"}
          </button>
          {optional && value && (
            <button type="button" className="text-[12px] underline" onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
        {(error || message) && <p className="field-error">{error || message}</p>}
        {library &&
          (library.length === 0 ? (
            <p className="mt-2 text-[12px] text-forest/60">No uploaded {kind === "video" ? "videos" : "photos"} yet.</p>
          ) : (
            <ul className="mt-3 flex max-h-52 flex-wrap gap-2 overflow-y-auto">
              {library.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-label={`Use ${m.name}`}
                    title={m.name}
                    className="h-20 w-20 overflow-hidden rounded-[8px] border border-forest/20 bg-white p-0.5 hover:border-forest"
                    onClick={() => {
                      onChange(m.url);
                      setLibrary(null);
                    }}
                  >
                    <MediaThumb url={m.url} kind={m.kind} />
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}
