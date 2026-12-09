import { initIntro } from "./intro/intro.js";
import { initScrollHint } from "./ui/scroll-hint.js";

const scrollHint = initScrollHint();

initIntro({
  // Show the scroll hint right after the intro fades out.
  onComplete: () => setTimeout(scrollHint.show, 480),
});

// Portfolio code (sections, navigation, etc.) goes below / in new modules.
