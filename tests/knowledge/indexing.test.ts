import { expect, it, vi } from 'vitest'
import { loadChunks, chunkMetadata } from '../../src/knowledge/documents.ts'
import { indexSnapshot } from '../../src/knowledge/indexing.ts'
import { fakeStore, vector } from './helpers.ts'

it('writes expected IDs, inputs and metadata; repeated snapshots replace records', async () => {
  const chunks = await loadChunks()
  const { store, records } = fakeStore()
  const embed = vi.fn(async (texts: string[]) => texts.map(() => vector))
  await indexSnapshot(chunks, embed, store)
  await indexSnapshot(chunks, embed, store)
  expect(embed).toHaveBeenCalledWith(chunks.map(c => c.embeddingInput))
  expect(records.size).toBe(chunks.length)
  expect([...records.keys()]).toEqual(chunks.map(c => c.id))
  expect(records.get(chunks[0].id)?.metadata).toEqual(chunkMetadata(chunks[0]))
  expect(store.truncateIndex).toHaveBeenCalledTimes(2)
})

it('removes deleted and replaced chunks, including an empty snapshot', async () => {
  const chunks = await loadChunks()
  const { store, records } = fakeStore()
  const embed = async (texts: string[]) => texts.map(() => vector)
  await indexSnapshot(chunks, embed, store)
  const updated = { ...chunks[1], id: 'updated-id', text: 'Updated synthetic fixture.', embeddingInput: 'Updated synthetic fixture.' }
  await indexSnapshot([updated], embed, store)
  expect([...records.keys()]).toEqual(['updated-id'])
  await indexSnapshot([], embed, store)
  expect(records.size).toBe(0)
})

it('keeps existing data when embedding fails or produces malformed vectors', async () => {
  const chunks = await loadChunks()
  const { store, records } = fakeStore()
  await indexSnapshot(chunks, async texts => texts.map(() => vector), store)
  store.truncateIndex.mockClear()
  await expect(indexSnapshot(chunks, async () => { throw new Error('inference failed') }, store)).rejects.toThrow('inference failed')
  await expect(indexSnapshot(chunks, async () => [[1]], store)).rejects.toThrow('Invalid embedding batch')
  expect(store.truncateIndex).not.toHaveBeenCalled()
  expect(records.size).toBe(chunks.length)
})

it('rejects an incompatible existing index before truncation', async () => {
  const { store } = fakeStore()
  await store.createIndex()
  store.describeIndex.mockResolvedValue({ dimension: 12, metric: 'cosine', count: 0 })
  await expect(indexSnapshot(await loadChunks(), async texts => texts.map(() => vector), store)).rejects.toThrow('Incompatible')
  expect(store.truncateIndex).not.toHaveBeenCalled()
})
