import { byId } from "../utils.js";

export function initScrollHint(el = byId("scroll-hint")) {
  const hide = () => {
    if (window.scrollY > 24) {
      el.classList.remove("is-visible");
      removeEventListener("scroll", hide);
    }
  };

  return {
    show() {
      el.classList.add("is-visible");
      // Hide the hint as soon as the user starts scrolling.
      addEventListener("scroll", hide, { passive: true });
    },
  };
}
