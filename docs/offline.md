# Offline and install

How the app works without a connection, what is cached, and the measured load times.

The app is a Progressive Web App. After one visit online it opens and works with no connection; Chrome, Edge and Android offer to install it (Profile > Offline > Install app), and on iPhone or iPad you can add it with Share > Add to Home Screen.

| What | How it is kept | Size |
|---|---|---|
| App shell: HTML, JS (with the catalogue, styles and trends data), CSS, fonts, icons | Precached when the service worker installs | 1.9 MB |
| Catalogue photos (1,904) | Cache-first on first view; up to 2,500 kept | 13.8 MB |
| Text model (MiniLM) and photo model (DINOv2-small, heads) | Cache-first on first use | 46.2 MB |
| ONNX runtime (WebAssembly) | Cache-first on first use | 25.7 MB |
| Your answers, wardrobe photos, looks | IndexedDB, as before | yours |

**Profile > Offline > Make available offline** downloads every photo and both models at once, with a progress bar, and shows the storage used (92 MB in Chrome after the download, everything included). **Remove offline data** deletes the photo and model copies; the app itself stays installed and still opens. The app also asks the browser to keep its data when space runs low (`navigator.storage.persist()`) and shows the answer as given; Chrome usually says no to a site that is not installed or bookmarked.

**Needs the internet:** only the links to other sites: "Search on Myntra" and the Wikipedia and Wikimedia source links. Offline they say "(needs internet)". Everything else works offline: Stylist, Discover, Shop, product pages, Wardrobe (reading a photo needs the photo model, so download it first or use the wardrobe once online), Saved, Wishlist, FusionBot, the Style library, Trend Pulse (its data is bundled) and Profile. The optional chat model is never cached (512 MB); offline, FusionBot answers with its notes as written.

**Updates:** a new version downloads in the background and waits. A bar says "A new version is ready" with Refresh and Later; nothing reloads by itself in the middle of what you are doing. The app checks on each visit and every hour.

**A first visit with no connection** shows the browser's own offline page: nothing from the app has been downloaded yet, so nothing of the app can run. A browser "hard reload" (Shift+reload) also skips the service worker by design; a normal reload works offline.

| | Cold (not cached, from the local server) | Warm (from the offline cache, network off) |
|---|---|---|
| Text model load | 757 ms (719 ms on a second clean profile) | 350 ms, 360 ms |
| First mood embedding batch | 168 ms | 168 ms |
| Photo model load | | 153 ms |
| Reading one wardrobe photo | | 575 ms |

Cold times here leave out the download itself: from a local server the 72 MB of model and runtime files arrive almost at once. Over a real connection add their download time (about a minute at 10 Mbit/s); the browser's network throttling does not apply to the service worker's requests, so it could not be measured that way. Lighthouse (desktop and mobile): Accessibility 100, Best Practices 100, SEO 100 after adding robots.txt (91 before). Lighthouse no longer has a PWA category. The manifest (name, 192 and 512 px icons, a maskable icon, start URL, standalone display) and a service worker that controls the page meet Chrome's install criteria, but Chrome's install prompt did not fire in the automated test browser, so the Install app button itself is untested. Home page: LCP 226 ms, CLS 0.05.
