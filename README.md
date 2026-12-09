# Portfolio

```
index.html
css/
  base.css          reset, variables, scroll lock
  intro.css         intro overlay
  page.css          page content (placeholder)
  scroll-hint.css   scroll hint after intro
js/
  main.js           entry point
  config.js         all settings (logo text, image count, timeline)
  utils.js          clamp01, smoothstep, mixWithWhite
  intro/
    intro.js        controller (loop, skip, resize, finish)
    stars.js        star animation
    scene.js        image fly-through canvas
    layers.js       image loading + layer preparation
    camera.js       camera path and timing
    logo.js         final logo text
  ui/
    scroll-hint.js  scroll hint
assets/images/      image1.png|jpg ... image4.png|jpg
```

ES modules do not work from file:// — use a local server (VS Code "Live Server",
`npx serve`, or `python -m http.server`).
