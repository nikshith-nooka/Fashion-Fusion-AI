# Model card: FusionBot and text understanding

FusionBot answers style questions in the chat. The same sentence-embedding model also reads the mood text in AI Stylist and powers Fashion Library search.

## How a message is answered

1. **Intent** (written patterns, `services/chat.ts`): greeting, a question about your wardrobe, about your Style DNA, an outfit request, "what is <style>", or anything else.
2. Outfit requests go to the stylist; wardrobe and Style DNA questions are answered from your profile; "what is X" from the Fashion Library.
3. **Everything else** is matched against 53 written style notes (`data/knowledge.ts`) with sentence embeddings. Below a cosine similarity of 0.45 the bot says the question is outside what it knows.
4. The reply streams word by word, like the original chat.

Example: "Does navy go with black?" → "Okay, style check: Yes, if the contrast is clear. Pair a true navy with a true black and add a lighter third colour like white, grey or camel so it looks intentional, not like you dressed in the dark."

## Sentence embeddings

`sentence-transformers/all-MiniLM-L6-v2` (ONNX int8 export by Xenova, 23 MB, Apache-2.0), run in the browser with transformers.js. Mean pooling, normalised. Not fine-tuned. Uses:

- FusionBot note retrieval (above).
- AI Stylist: the mood text is compared with short descriptions of 7 style archetypes; a softmax over the similarities weights the archetypes. Weather, colour and occasion words are read with written rules on top.
- Fashion Library: a query that doesn't name a style is compared with each style's name, aliases, key elements and first sentence.

## Retrieval check

36 reworded style questions, each labelled with the note that answers it, and 10 off-topic questions (`scripts/eval_chat.ts`, report in [ml/reports/chat.json](ml/reports/chat.json)). Written after the notes and the 0.45 threshold were fixed, but by the same person who wrote the notes, so this is a sanity check, not a benchmark.

| Measure | Result |
|---|---|
| Right note first | 32 / 36 (88.9 %) |
| Right note in the top 3 | 35 / 36 (97.2 %) |
| In-scope questions wrongly turned away | 2 / 36 |
| Off-topic questions turned away | 10 / 10 |

Misses: "is it ok to pair navy blue and black" matched the brown-and-black note; "wide hips and narrow shoulders" matched hourglass instead of pear (and fell below the threshold); "basic pieces everyone should own" fell below the threshold. "Broad shoulders and slim hips, what should I wear" is routed to the stylist by the outfit pattern instead of the body-shape note.

Speed in headless Chrome on an Apple Silicon Mac: about 0.9 s for the first message (loading the model), then a few milliseconds.

## Optional local language model: tried, off by default

The brief allowed a small open instruction model running locally. `onnx-community/Qwen2.5-0.5B-Instruct` (Apache-2.0) was tested in Chrome on an Apple Silicon Mac, given the closest notes and the FusionBot persona, with greedy decoding:

| Setup | Load | Time per reply (80 tokens) | Quality |
|---|---|---|---|
| 4-bit (q4f16), WebGPU | 5.4 s | 2 to 3 s | Unusable: repeated words and garbled text on every test question |
| 4-bit (q4f16), WebAssembly | 6.3 s | about 50 s | Readable, but too slow |
| 8-bit (q8), WebAssembly | 6.4 s | 9 to 11 s | Readable, but often ignores the notes and gives wrong advice ("a wider collar" and "longer hair" to look taller) |
| Same 4-bit file in Node (CPU) | 1.2 s | about 2.6 s | Good: follows the note |

The same 4-bit file works in Node, so the WebGPU failure looks like a browser runtime problem on this machine, not a broken file. Since the written notes are more accurate and answer instantly, **retrieval is the default**. The model stays as an opt-in: `npm run fetch-chat-model` downloads the 8-bit export (512 MB, not in the repository), and the app then uses it with WebAssembly to reword the closest notes. If it fails to load, FusionBot falls back to the note.

## Compared with the cloud chat it replaces

The original FusionBot was a large cloud chat model with a stylist persona. It could talk about anything, remember a long conversation, and roast an outfit you describe in detail. This FusionBot knows 53 notes, 37 styles, the catalogue and your profile. It does not keep context between messages (each message is answered on its own), and it cannot comment on something outside its notes. No side-by-side run was done, because the project no longer has an API key.
