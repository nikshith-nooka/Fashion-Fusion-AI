// Node build of the same MiniLM model the browser uses, so tests exercise the real embeddings.
import { resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { setEmbedder } from '../services/textModel';

env.allowRemoteModels = false;
env.localModelPath = resolve(__dirname, '../public/models') + '/';
const extractor = pipeline('feature-extraction', 'minilm', { dtype: 'q8' });
setEmbedder(async texts => (await (await extractor)(texts, { pooling: 'mean', normalize: true })).tolist() as number[][]);
