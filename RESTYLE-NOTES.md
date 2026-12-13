# NEXAMED restyle — notes for the deploy

Visual and interaction restyle of the existing site. Every route, every question and the
announcement banner are unchanged; nothing was rebuilt.

## Layout in this zip

The site root is the zip root, so unzip and publish that directory:

    index.html
    year-1/index.html   year-2/index.html   year-3/index.html
    modules/<slug>/index.html        (16 modules)
    foundation-quiz/index.html
    assets/style.css  assets/nexamed.js  assets/site-extras.js
    assets/foundation-questions.js  assets/foundation-quiz.js
    assets/logo.png  assets/logo-mark.png  assets/favicon.png
    announcements.json
    build.py            (generator for the pages above; not part of the published site)

Routes are folder-per-page with `index.html`, so `/year-1` and `/modules/foundation` work on
Netlify pretty URLs and on GitHub Pages without rewriting. Links between pages are absolute
(`/year-1`), which is correct for a site served at the domain root.

## What changed

- `assets/style.css` is a full rewrite: deeper teal field, gold-on-teal card gradients with a
  corner glow and an inset top highlight, Orbitron for eyebrows and numerals, much tighter
  Manrope headline tracking, real depth on the hero (orb with rings, dots and glow), pointer
  tilt and specular on cards.
- `assets/nexamed.js` is new: pointer parallax for the orb and tilt/specular for cards. It
  exits immediately when the visitor asks for reduced motion, and the site is unchanged
  without it.
- Every page was regenerated with the new header, hero, card and footer markup. Page copy is
  the same as before where it existed.
- The quiz page keeps every element id and the whole `foundation-quiz.js` contract, so
  practice, exam, scoring, review and device progress behave exactly as before. Only the
  styling changed.
- The module art tiles are generated from the site's own inline icons for now. The licensed
  photographic images for the sixteen modules are the next step and drop into
  `assets/modules/` with no markup change beyond the tile background.

## Checks done

- Rendered at 1440x900 and 390x844 in Chrome: no horizontal overflow on any page
  (`scrollWidth == innerWidth` on all of them).
- Quiz flow exercised end to end: start practice, answer, feedback with the correct answer,
  the key point, the per-option reasons and the citations all render.
- Announcement banner and visit counter scripts untouched and still loaded on every page.
