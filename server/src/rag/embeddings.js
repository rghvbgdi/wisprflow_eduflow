import { HuggingFaceTransformersEmbeddings } from '@langchain/community/embeddings/huggingface_transformers';
import { config } from './config.js';

let emb;
/** Local open-source sentence embeddings: no API key, runs on CPU. Downloaded once, then cached. */
export const getEmbeddings = () => (emb ||= new HuggingFaceTransformersEmbeddings({ model: config().embeddingModel }));
