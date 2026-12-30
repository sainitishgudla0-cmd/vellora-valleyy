import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const THEME_KEY = "vv-admin-insights-theme";

// Theme lives in localStorage (falls back to the OS preference); a tiny external store keeps SSR markup stable.
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function read(): Theme {
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export function writeTheme(t: Theme) {
  window.localStorage.setItem(THEME_KEY, t);
  listeners.forEach((cb) => cb());
}
/** `undefined` in server HTML, where the saved theme is unknown: the stylesheet then follows the device setting. */
export const useInsightsTheme = () => useSyncExternalStore<Theme | undefined>(subscribe, read, () => undefined);
