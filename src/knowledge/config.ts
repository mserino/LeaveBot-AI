import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../../', import.meta.url))
export const policyDirectory = fileURLToPath(new URL('../../knowledge/policies/', import.meta.url))
export const cacheDirectory = fileURLToPath(new URL('../../.cache/transformers/', import.meta.url))
export const databasePath = fileURLToPath(new URL('../../.data/knowledge.db', import.meta.url))
export const modelId = 'onnx-community/all-MiniLM-L6-v2-ONNX'
export const dimensions = 384
export const maxTokens = 256
export const indexName = 'nebula_policies'
