"use client";
import { useId } from "react";

export type Errors = Record<string, string>;

export function Text({ label, value, onChange, error, hint, rows, maxLength, inputMode }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; rows?: number; maxLength?: number; inputMode?: "decimal" | "numeric" }) {
  const id = useId();
  const props = { id, value, maxLength, className: "input", "aria-invalid": !!error, "aria-describedby": error || hint ? `${id}-d` : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {rows ? <textarea rows={rows} {...props} /> : <input type="text" inputMode={inputMode} {...props} />}
      {(error || hint) && (
        <p id={`${id}-d`} className={error ? "field-error" : "mt-1 text-[12px] text-forest/60"}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[14px] border border-forest/15 bg-cream-light p-5 sm:p-6">
      <h2 className="text-[26px] leading-none">{title}</h2>
      {note && <p className="mt-2 text-[12.5px] text-forest/65">{note}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}
