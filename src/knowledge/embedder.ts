import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { AutoTokenizer, env, pipeline } from '@huggingface/transformers'
import { cacheDirectory, dimensions, maxTokens, modelId } from './config.ts'

env.cacheDir = cacheDirectory
env.allowLocalModels = true
env.localModelPath = cacheDirectory
export const modelDiagnostics = { initializationMs: 0, embeddingMs: 0, embeddedInputs: 0 }
const createPipeline = () => pipeline('feature-extraction', modelId, { dtype: 'fp32', device: 'cpu' })
let instance: ReturnType<typeof createPipeline> | undefined
let tokenizer: ReturnType<typeof AutoTokenizer.from_pretrained> | undefined

export async function getPipeline() {
  if (!instance) {
    const start = performance.now()
    instance = createPipeline().then(model => {
      // Transformers.js 4.3.2 feature-extraction truncates using this tokenizer config.
      model.tokenizer._tokenizerConfig.model_max_length = maxTokens
      modelDiagnostics.initializationMs = performance.now() - start
      return model
    }).catch(error => { instance = undefined; throw error })
  }
  return instance
}

// localOnly is used by basic chunk inspection: never fetch tokenizer or model files.
export async function tokenCounts(texts: string[], localOnly = false): Promise<number[] | null> {
  let tok
  if (localOnly) {
    try {
      await Promise.all(['tokenizer.json', 'tokenizer_config.json'].map(file => access(join(cacheDirectory, modelId, file))))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
    tok = await AutoTokenizer.from_pretrained(modelId, { local_files_only: true })
  } else {
    tokenizer ??= AutoTokenizer.from_pretrained(modelId)
    tok = await tokenizer
  }
  return texts.map(text => {
    const encoded = tok(text, { truncation: false, padding: false, add_special_tokens: true })
    return encoded.input_ids.size
  })
}

export function warnTruncation(counts: number[], labels: string[]) {
  counts.forEach((count, i) => {
    if (count > maxTokens) console.warn(`Truncation warning: ${labels[i]} has ${count} tokens; limit is ${maxTokens}.`)
  })
}

export function validateVector(vector: number[]) {
  if (vector.length !== dimensions || !vector.every(Number.isFinite)) throw new Error(`Expected ${dimensions} finite embedding values`)
  const norm = Math.hypot(...vector)
  if (Math.abs(norm - 1) > 0.001) throw new Error(`Embedding is not normalised: norm=${norm}`)
}

export async function embed(texts: string[]): Promise<number[][]> {
  if (!texts.length) return []
  const model = await getPipeline()
  const counts = await tokenCounts(texts)
  warnTruncation(counts!, texts.map((_, i) => `input ${i + 1}`))
  const start = performance.now()
  const vectors: number[][] = []
  for (const text of texts) {
    const output = await model(text, { pooling: 'mean', normalize: true })
    const vector = Array.from(output.data, Number)
    validateVector(vector)
    vectors.push(vector)
  }
  modelDiagnostics.embeddingMs += performance.now() - start
  modelDiagnostics.embeddedInputs += texts.length
  return vectors
}
