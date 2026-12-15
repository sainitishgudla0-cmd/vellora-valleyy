/** Shared between the opening card sequence (IntroCards) and the hero it hands over to. */

/**
 * The intro plays on every fresh page load: a first visit, a refresh, a return visit (owner's decision, 2026-12-14).
 * Nothing is stored in the browser to skip it. Within one page load it plays once: a client-side return to the homepage
 * (the document stays loaded) goes straight to the page.
 */
let playedThisLoad = false;
export function introAlreadySeen() {
  return playedThisLoad;
}
export function markIntroPlayed() {
  playedThisLoad = true;
}
const DONE_EVENT = "vv:intro-done";

type IntroWindow = Window & { __vvHomeIntro?: "playing" | "done" };

export function setIntroPlaying() {
  (window as IntroWindow).__vvHomeIntro = "playing";
}

export function markIntroDone() {
  (window as IntroWindow).__vvHomeIntro = "done";
  window.dispatchEvent(new Event(DONE_EVENT));
}

/**
 * Runs `cb` once the intro has handed over to the page (or straight away when no intro is playing).
 * `fromIntro` tells the hero the photo is already in place, so it should not re-animate it.
 */
/** Clears the "playing" state without announcing a hand-over (the intro was torn down). */
export function resetIntro() {
  delete (window as IntroWindow).__vvHomeIntro;
}

export function whenIntroDone(cb: (fromIntro: boolean) => void): () => void {
  if ((window as IntroWindow).__vvHomeIntro !== "playing") {
    const id = requestAnimationFrame(() => cb(false));
    return () => cancelAnimationFrame(id);
  }
  const handler = () => cb(true);
  window.addEventListener(DONE_EVENT, handler, { once: true });
  return () => window.removeEventListener(DONE_EVENT, handler);
}
