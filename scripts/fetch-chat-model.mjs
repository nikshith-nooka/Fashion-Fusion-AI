// Download the optional FusionBot chat model (Qwen2.5-0.5B-Instruct, Apache-2.0, ONNX export by onnx-community)
// into public/models/qwen2.5-0.5b-instruct/. About 1 GB: a 4-bit file for WebGPU and an 8-bit file for other browsers.
// Resumable: run it again after a dropped connection. config.json is written last, because the app treats its
// presence as "the model is installed".
// Usage: npm run fetch-chat-model
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const REPO = 'onnx-community/Qwen2.5-0.5B-Instruct';
const REV = '22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
const FILES = ['generation_config.json', 'tokenizer.json', 'tokenizer_config.json',
  'onnx/model_q4f16.onnx', 'onnx/model_quantized.onnx', 'config.json'];
const ID = { 'Accept-Encoding': 'identity' }; // so content-length is the file size, not a compressed size
const out = resolve(import.meta.dirname, '../public/models/qwen2.5-0.5b-instruct');

async function download(url, dest, size) {
  const part = dest + '.part';
  for (let attempt = 1; ; attempt++) {
    let have = existsSync(part) ? statSync(part).size : 0;
    if (have >= size) have = 0; // a bad earlier attempt: start over
    try {
      const res = await fetch(url, { headers: { ...ID, ...(have ? { Range: `bytes=${have}-` } : {}) } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const append = have > 0 && res.status === 206;
      await pipeline(Readable.fromWeb(res.body), createWriteStream(part, { flags: append ? 'a' : 'w' }));
      if (statSync(part).size !== size) throw new Error('incomplete');
      renameSync(part, dest);
      return;
    } catch (e) {
      if (attempt >= 20) throw e;
      console.log(`  retrying (${e.message})`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

for (const file of FILES) {
  const dest = resolve(out, file);
  const url = `https://huggingface.co/${REPO}/resolve/${REV}/${file}`;
  const head = await fetch(url, { method: 'HEAD', headers: ID });
  if (!head.ok) throw new Error(`${file}: HTTP ${head.status}`);
  const size = Number(head.headers.get('content-length'));
  if (existsSync(dest) && statSync(dest).size === size) { console.log('have', file); continue; }
  mkdirSync(dirname(dest), { recursive: true });
  await download(url, dest, size);
  console.log('got', file, `${(size / 1e6).toFixed(0)} MB`);
}
console.log('FusionBot will now use the chat model. Restart the app if it is running.');
