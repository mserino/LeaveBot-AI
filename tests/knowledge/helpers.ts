import { vi } from 'vitest'
import type { KnowledgeStore } from '../../src/knowledge/vector-store.ts'
import { dimensions } from '../../src/knowledge/config.ts'
export const vector = Array.from({ length: dimensions }, (_, i) => i === 0 ? 1 : 0)
export function fakeStore() {
  const records = new Map<string, { metadata: Record<string, unknown>; vector: number[] }>()
  let exists = false
  const store = {
    listIndexes: vi.fn(async () => exists ? ['nebula_policies'] : []),
    createIndex: vi.fn(async () => { exists = true }),
    describeIndex: vi.fn(async () => ({ dimension: dimensions, metric: 'cosine' as const, count: records.size })),
    truncateIndex: vi.fn(async () => { records.clear() }),
    upsert: vi.fn<KnowledgeStore['upsert']>(async args => {
      args.ids!.forEach((id, i) => records.set(id, { metadata: args.metadata![i], vector: args.vectors[i] }))
      return args.ids!
    }),
    query: vi.fn<KnowledgeStore['query']>(async args => [...records].slice(0, args.topK).map(([id, r], i) => ({ id, metadata: r.metadata, score: 0.9 - i * 0.1 }))),
  } satisfies KnowledgeStore
  return { store, records }
}
