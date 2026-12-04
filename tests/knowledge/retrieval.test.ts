import { expect, it, vi } from 'vitest'
import { loadChunks, chunkMetadata } from '../../src/knowledge/documents.ts'
import { indexSnapshot } from '../../src/knowledge/indexing.ts'
import { search } from '../../src/knowledge/retrieval.ts'
import { fakeStore, vector } from './helpers.ts'

it('defaults to three, preserves metadata and score, and embeds only the query', async () => {
  const { store } = fakeStore()
  const chunks = await loadChunks()
  await indexSnapshot(chunks, async texts => texts.map(() => vector), store)
  const embed = vi.fn(async () => [vector])
  const results = await search('synthetic query', embed, store)
  expect(embed.mock.calls).toEqual([['synthetic query']].map(args => [args]))
  expect(store.query).toHaveBeenCalledWith({ indexName: 'nebula_policies', queryVector: vector, topK: 3 })
  expect(results).toHaveLength(3)
  expect(results[0]).toEqual({ id: chunks[0].id, score: 0.9, ...chunkMetadata(chunks[0]) })
  await search('another query', embed, store, 1)
  expect(store.query).toHaveBeenLastCalledWith({ indexName: 'nebula_policies', queryVector: vector, topK: 1 })
})

it('validates input and reports missing indexes without invoking the model', async () => {
  const { store } = fakeStore()
  const embed = vi.fn(async () => [vector])
  for (const topK of [0, -1, 1.5, NaN]) await expect(search('query', embed, store, topK)).rejects.toThrow('topK')
  await expect(search(' ', embed, store)).rejects.toThrow('empty')
  await expect(search('query', embed, store)).rejects.toThrow('index is missing')
  expect(embed).not.toHaveBeenCalled()
})
