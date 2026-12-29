import type { Settings } from "../settings";

// Only animate the pixels. The input and scoring paths never await the caret.
export function glide(element: HTMLElement, x: number, y: number, motion: Settings["motion"], snap: boolean) {
  const duration = snap || motion === "Instant" ? "0s" : motion === "Fluid" ? "0.1s" : "0.085s";
  if (element.style.transitionDuration !== duration) element.style.transitionDuration = duration;
  element.style.transform = "translate3d(" + x + "px," + y + "px,0)";
}

// Keep the outgoing view mounted until both its fade and the report are ready.
// Cancelling on restart releases the old view without delaying the new session.
export function fadeExercise(node: HTMLElement) {
  const reduced =
    document.documentElement.classList.contains("reduced") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !node.animate || document.hidden) return;
  return node.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 125,
    easing: "ease-in-out",
    fill: "forwards",
  });
}
