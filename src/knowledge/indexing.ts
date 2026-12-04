import { dimensions, indexName } from './config.ts'
import { chunkMetadata, type Chunk } from './documents.ts'
import { ensureIndex, type KnowledgeStore } from './vector-store.ts'

export type Embed = (texts: string[]) => Promise<number[][]>

export async function indexSnapshot(chunks: Chunk[], embed: Embed, store: KnowledgeStore) {
  const start = performance.now()
  if (new Set(chunks.map(c => c.id)).size !== chunks.length) throw new Error('Duplicate chunk IDs')
  // Prepare the complete snapshot before any destructive operation.
  const vectors = chunks.length ? await embed(chunks.map(c => c.embeddingInput)) : []
  if (vectors.length !== chunks.length || vectors.some(v => v.length !== dimensions || !v.every(Number.isFinite))) {
    throw new Error('Invalid embedding batch; active index was not modified')
  }
  await ensureIndex(store)
  await store.truncateIndex({ indexName })
  if (chunks.length) {
    await store.upsert({ indexName, ids: chunks.map(c => c.id), vectors, metadata: chunks.map(chunkMetadata) })
  }
  return { ...await store.describeIndex({ indexName }), elapsedMs: performance.now() - start,
    vectorSample: vectors[0]?.slice(0, 8) ?? [], documents: new Set(chunks.map(c => c.documentId)).size }
}
