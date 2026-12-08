# Brand marks

Two brands, one per audience:

- **Greenate Tech**: the company, the marketing site, the client side (D23).
- **Greenate Learning**: the LMS, for learners, guardians and the admin (D24).

Both use the design system's greens. Don't redraw, recolour or rotate either
mark, and keep clear space around each of at least a quarter of its width.

## Greenate Tech: the badge

The rail's diamond knot as a solid badge, with the G cut out of it and a small
ochre knot where the G's bar ends.

| File                        | Use it for                                                              |
| --------------------------- | ----------------------------------------------------------------------- |
| `greenate-mark.svg`         | The mark on light backgrounds. The G is transparent.                    |
| `greenate-mark-light.svg`   | The mark on green, dark or photo backgrounds.                           |
| `greenate-mark-512.png`     | Where SVG is not accepted. Transparent background.                      |
| `greenate-app-icon.svg`     | Square icon: the light mark on a green tile.                            |
| `greenate-app-icon-512.png` | Social media profile pictures, app stores. Platforms round the corners. |

Colours: green `#1D6140`, ochre `#E0A33E`, light `#F0F8F3`.

## Greenate Learning: cap, G and book

A graduation cap over a G, above an open book. In `learning/`:

| File                                 | Use it for                                   |
| ------------------------------------ | -------------------------------------------- |
| `greenate-learning-mark.svg`         | The mark on light backgrounds.               |
| `greenate-learning-mark-dark-bg.svg` | The mark on dark or green backgrounds.       |
| `greenate-learning-mark-512.png`     | Where SVG is not accepted. Transparent.      |
| `greenate-learning-app-icon.svg`     | Square icon: the mark on a dark green tile.  |
| `greenate-learning-app-icon-512.png` | Profile pictures and app stores for the LMS. |

Colours: ink `#061710`, green `#1D6140`; on dark, ink `#F0F8F3` and green
`#4FA37A`. Below 40 pixels use the compact drawing: no tassel, heavier strokes.

## In the web app

- `BrandMark` and `LearningMark` in `apps/web/components/brand/` draw the marks
  from semantic tokens, so they follow the theme.
- `apps/web/lib/brands.js` sets each section's page titles and icons. The tab
  and home-screen icons themselves are in `apps/web/public/brand/`.
- The wordmarks are live text in Bricolage Grotesque, not images: "Greenate"
  at 800, then "Tech" at 500 in the muted colour, or "Learning" at 500 in the
  brand green.
