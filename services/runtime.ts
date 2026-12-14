// One place that points transformers.js at files shipped with the app, so nothing is fetched from the internet:
// model weights come from /models/ (public/models/), the ONNX runtime's WASM from the bundle.
import { env } from '@huggingface/transformers';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = `${import.meta.env.BASE_URL}models/`;
if (env.backends.onnx?.wasm) env.backends.onnx.wasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm };
// The service worker keeps one offline copy of the models and the runtime (services/offline.ts). transformers.js would keep a
// second one in its own cache, and would also cache the optional 512 MB chat model, so its caching is off.
env.useBrowserCache = false;
env.useWasmCache = false;

/** The ONNX runtime files, for the offline download. */
export const ortFiles = [ortMjs, ortWasm];
export { env };
