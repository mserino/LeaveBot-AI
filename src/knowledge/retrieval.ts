import { dimensions, indexName } from './config.ts'
import { storedMetadataSchema } from './documents.ts'
import type { Embed } from './indexing.ts'
import { verifyIndex, type KnowledgeStore } from './vector-store.ts'

export async function search(query: string, embed: Embed, store: KnowledgeStore, topK = 3) {
  if (!query.trim()) throw new Error('Query must not be empty')
  if (!Number.isSafeInteger(topK) || topK < 1) throw new Error('topK must be a positive integer')
  await verifyIndex(store)
  const vectors = await embed([query])
  if (vectors.length !== 1 || vectors[0].length !== dimensions || !vectors[0].every(Number.isFinite)) throw new Error('Invalid query embedding')
  const results = await store.query({ indexName, queryVector: vectors[0], topK })
  return results.map(result => {
    if (!Number.isFinite(result.score)) throw new Error('Invalid similarity score')
    return { id: result.id, score: result.score, ...storedMetadataSchema.parse(result.metadata) }
  }).sort((a, b) => b.score - a.score)
}
