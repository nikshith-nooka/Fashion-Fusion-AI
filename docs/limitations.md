# Limitations

The full list of known limits.

- **Narrower than a large cloud model.** The stylist can only suggest the 1,904 catalogue items or your own clothes, and only the occasions, moods and colours its rules know. FusionBot only knows its 53 notes, the styles and your profile; it cannot discuss a brand, a celebrity look or a current event. A large cloud model could do all of these, and write more varied text.
- **No new pictures.** Outfit images are collages of real product photos, not a styled photo of a person wearing the look.
- **Colour names are often wrong** on dark and very light items (see above), and the classifier knows 35 garment types.
- **Dated catalogue.** Listings are from an Indian retailer, 2011 to 2017. "Search on Myntra" opens a Myntra search for the line, colour and type (for example "men navy blue shirt"); the exact item may no longer be sold.
- **Trends are about attention, not sales.** All 10 tracked style articles were read less this year than earlier, so the ranking shows which styles held attention best.
- **No prices, sizes or stock.** The catalogue has no prices, sizes or stock, so the budget answer is stored but not used, neither Discover nor the Shop has a budget filter, and no screen shows a price or says a piece is available. The only shopping link is "Search on Myntra", a search for similar items; there are no links to Myntra product pages.
- **Thin spots in the catalogue.** Only 6 blazers passed the cleaning (4 men's, 2 women's), few garments are tagged for winter, and men's bottoms are mostly blue or black, so some lists lean on the same colours. Product names and labels in the dataset sometimes disagree; the build drops or corrects the clear cases (see [DATASET.md](../DATASET.md)).
- **Your data stays in one browser.** There are no accounts, so nothing syncs between devices, and clearing the browser's site data deletes your answers and wardrobe. Download your data on the Your data page to keep a copy (the file has no photos, and there is no import yet).
- **One space per browser.** People who share a browser profile share one guest space.
- **Build-time audit findings.** `npm audit` reports 4 moderate findings in `glob` and `minimatch`, used by vite-plugin-pwa while building. Nothing shipped to users has known findings (`npm audit --omit=dev` is clean).
- **Offline needs one online visit first,** and reading wardrobe photos offline needs the photo model downloaded (Make available offline, or one photo read online). Browsers may clear offline data when space runs low unless they grant persistent storage.
