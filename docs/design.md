# Design system

The interface's tokens, components and motion, the compatibility score, and the editorial photo credits.

The interface is an editorial "atelier": warm ivory paper in light mode, charcoal in dark mode, a high-contrast Didone serif for display type and a plain grotesque for everything else. No gradients, no glass, no all-caps labels.

- **Tokens** (`index.css`, `tailwind.config.js`): colours as RGB variables per theme (`bg`, `surface`, `sunk`, `tile`, `line`, `ink`, `ink-2`, `ink-3`, `accent`, `camel`, `selvedge`, `ok`, `danger`); the Ledger theme shared by all my projects (cool neutrals, IBM Plex Sans for text and Plex Mono for numbers, one accent per app; Fashion Fusion's is oxblood `#8E2C3E` / `#CE6175`), with Bodoni Moda (variable, optical sizes) kept for headings and titles only; fonts bundled with Fontsource; radii of 0.5rem (cards) and 0.375rem (controls); hairline borders; `max-w-page` 88rem; `coarse:` and `can-hover:` variants so touch targets grow to 44px and hover effects stay on real pointers. Text contrast is at least 4.6:1 in both themes. Errors always show an alert icon with words, never colour alone, and the error red is clearly different from the oxblood (CIEDE2000 15). The checks live in `frontend/scripts/ledger_contrast.py` in the Smart Snack repo.
- **Components** (`components/ui.tsx`, `components/OutfitCard.tsx`, `components/Compare.tsx`, `components/Sidebar.tsx`): Button, IconButton, Chip, Field, Switch, ProductImage, EditorialImage (AVIF and WebP `srcset` with a JPEG fallback, lazy, revealed once on scroll), PageHeader, SectionHead, Rail (swipeable, scroll-snapped), Skeleton, EmptyState, ErrorNote, PriceNote, ShopNote, ConfirmDialog and Drawer (native `<dialog>`, a side panel on desktop and a bottom sheet on phones), LookCollage, LookCard, SaveLookButton, Swatches, CompareTray and CompareDrawer, TopBar and BottomTabs.
- **Motion** (`components/motion.ts`, framer-motion): shared easings, durations and springs; page transitions, image reveals, piece swaps with a short blur crossfade, the save and wishlist pop, drawers and dialogs, skeletons. `MotionConfig reducedMotion="user"` and a CSS block turn movement off for people who ask for reduced motion.
- **Routes** are code-split with `React.lazy`, so each screen loads on first visit.

### Compatibility score

The number on each look is the engine's own look score (pieces, colour harmony, occasion, style, season, your taste and your likes) relative to the best look in the same list: `round(100 x total / best total)`, so the top look is 100 and the rest show how close they come. Its parts are the engine's colour, occasion and style scores as percentages. It compares looks within one list; it is not an absolute grade (`services/studio.ts`, tested in `tests/studio.test.ts`).

### Photography

Six editorial photos from Wikimedia Commons, all CC0 or CC BY, stored in `public/editorial/` in two or three widths as AVIF and WebP with a JPEG fallback (3.2 MB in all). Product photos everywhere else are the real catalogue photos.

| Photo | Author | Licence | Source |
|---|---|---|---|
| City at night (landing) | kishjar? from Moscow, Russia (Flickr username) | CC BY 2.0 | [Moscow girl (53171626181).jpg](https://commons.wikimedia.org/wiki/File:Moscow_girl_(53171626181).jpg) |
| Red saree portrait | Biswarup Ganguly | CC BY 3.0 | [Ishita - Kolkata 2014-08-25 7517.JPG](https://commons.wikimedia.org/wiki/File:Ishita_-_Kolkata_2014-08-25_7517.JPG) |
| Street, leather and denim | Billie Grace Ward | CC BY 2.0 | [Leather Pants (25832516650).jpg](https://commons.wikimedia.org/wiki/File:Leather_Pants_(25832516650).jpg) |
| Studio rail and dress form | UNIFORM Studio | CC BY 2.0 | [Clothes rack.jpg](https://commons.wikimedia.org/wiki/File:Clothes_rack.jpg) |
| Crochet panel, Sybil Connolly jacket | Hunt Museum and Eamonn O'Mahony | CC0 | [Gold Short Jacket by Sybil Connolly - Panel Detail.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly_-_Panel_Detail.jpg) |
| Gold short jacket by Sybil Connolly | Hunt Museum and Eamonn O'Mahony | CC0 | [Gold Short Jacket by Sybil Connolly.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly.jpg) |

The photos are resized and re-encoded; the street photo is shown cropped to a strip and the studio photo is cropped at the bottom. The same credits are on the landing page footer and in [DATASET.md](../DATASET.md).
