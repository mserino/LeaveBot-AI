import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { LibSQLVector } from '@mastra/libsql'
import { databasePath, dimensions, indexName } from './config.ts'

export type KnowledgeStore = Pick<LibSQLVector, 'listIndexes' | 'createIndex' | 'describeIndex' | 'truncateIndex' | 'upsert' | 'query'>

export async function openStore(path = databasePath) {
  await mkdir(dirname(path), { recursive: true })
  return new LibSQLVector({ id: 'nebula-knowledge', url: `file:${path}` })
}

export async function verifyIndex(store: KnowledgeStore) {
  if (!(await store.listIndexes()).includes(indexName)) throw new Error('Knowledge index is missing. Run pnpm knowledge index first.')
  const info = await store.describeIndex({ indexName })
  if (info.dimension !== dimensions || info.metric !== 'cosine') throw new Error('Incompatible index: expected 384 dimensions and cosine metric')
  return info
}

export async function ensureIndex(store: KnowledgeStore) {
  if (!(await store.listIndexes()).includes(indexName)) {
    await store.createIndex({ indexName, dimension: dimensions, metric: 'cosine' })
  }
  return verifyIndex(store)
}
