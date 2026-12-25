# Architecture

How the app is put together and what each folder holds.

A visitor loads the React app and its models from a Cloudflare Worker, and everything else happens in the browser: the style engine and FusionBot use on-device models, and every change goes to IndexedDB. There is no API.

The two diagrams below were drawn for V2.5 and still show the optional account server (Nginx, Fastify, MongoDB, Redis, sync) that V3.0 removed; the browser half is unchanged.

![Architecture as of V2.5. Live: a visitor loads the React app and its models from a Cloudflare Worker, and everything else happens in the browser. The optional account server drawn below it was removed in V3.0.](architecture.svg)

The main request, from a mood to a saved look:

![Sequence. The Outfit Studio sends the mood and occasion to the outfit engine, which turns the mood into an embedding with MiniLM, scores pieces, applies the rules and returns 24 ranked looks. Saving a look writes it to IndexedDB. The outbox and server sync steps drawn after that were removed in V3.0.](outfit-request.svg)

| Path | Contents |
|---|---|
| `features/`, `components/`, `contexts/` | Screens and UI (React 18, TypeScript, Tailwind, framer-motion) |
| `services/outfits.ts` | Outfit engine: piece scores, candidate looks, rules, ranking and variety, explanations, swaps, Discover categories |
| `services/feedback.ts` | Likes, dislikes and not interested: the decayed affinity model |
| `services/styleEngine.ts` | Quiz, Style DNA, library search, trends; re-exports the outfit engine |
| `services/garments.ts`, `services/colour.ts` | Wardrobe photo reader: DINOv2 features, classifier heads, colour rule, pairing rule |
| `services/chat.ts`, `services/localChatModel.ts` | FusionBot: intents, note retrieval, optional local model |
| `services/textModel.ts` | MiniLM sentence embeddings (mood, library search, chat) |
| `services/collage.ts` | Outfit moodboard from real photos |
| `services/shop.ts` | Shop search, filters, sort, product description, similar pieces, Style this piece |
| `services/gaps.ts` | Gap finder: complete-outfit count and the gain from each missing piece |
| `services/dbService.ts` | The guest space: profile, wardrobe pieces and photos (Blobs), wishlist, saved and recent looks, feedback, predictions and corrections in IndexedDB (Dexie); the move from old accounts (schema 7); export and delete everything |
| `features/YourData.tsx` | `/your-data`: what is stored, download, delete everything |
| `cloudflare/` | Prepares the build for the live site: headers, split files, the worker and its list of app routes |
| `deploy/`, `Dockerfile`, `docker-compose.yml` | Nginx and Fly.io settings and the web image (an alternative to Cloudflare) |
| `tests/`, `e2e/` | Unit and end-to-end tests |
| `services/offline.ts`, `components/AppStatus.tsx`, `features/OfflineCard.tsx` | Offline copies of photos and models, storage, the offline indicator, the update prompt, Profile > Offline |
| `services/personalise.ts` | Onboarding choices; turns answers into mood words, home requests and the engine's Taste |
| `data/` | Catalogue (1,904 items), styles, trends, quiz, archetypes, style notes |
| `public/models/` | DINOv2-small and MiniLM (int8 ONNX), the trained heads |
| `ml/`, `scripts/` | Offline pipeline: download, prepare, extract features, train, evaluate, build data |
