import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { dimensions, indexName, root } from '../../src/knowledge/config.ts'
import { loadChunks, chunkMetadata } from '../../src/knowledge/documents.ts'
import { embed, getPipeline, modelDiagnostics, tokenCounts } from '../../src/knowledge/embedder.ts'
import { indexSnapshot } from '../../src/knowledge/indexing.ts'
import { search } from '../../src/knowledge/retrieval.ts'
import { openStore } from '../../src/knowledge/vector-store.ts'

it('runs real local embeddings and persists searchable snapshots across reopening', async () => {
  const start = performance.now()
  const dir = await mkdtemp(join(tmpdir(), 'leavebot-integration-'))
  let store = await openStore(join(dir, 'knowledge.db'))
  try {
    const chunks = await loadChunks()
    const vectors = await embed(chunks.map(c => c.embeddingInput))
    for (const v of vectors) {
      expect(v).toHaveLength(dimensions)
      expect(v.every(Number.isFinite)).toBe(true)
      expect(Math.hypot(...v)).toBeCloseTo(1, 4)
    }
    expect(await getPipeline()).toBe(await getPipeline())
    expect((await getPipeline()).tokenizer.model_max_length).toBe(256)
    const counts = await tokenCounts(chunks.map(c => c.embeddingInput))
    expect(counts!.every(c => c > 0 && c <= 256)).toBe(true)
    expect(await tokenCounts(chunks.map(c => c.embeddingInput), true)).toEqual(counts)
    expect((await tokenCounts(['word '.repeat(400)]))![0]).toBeGreaterThan(256)
    expect((await getPipeline()).tokenizer('word '.repeat(400), { truncation: true }).input_ids.size).toBe(256)
    const first = await indexSnapshot(chunks, embed, store)
    expect(first.count).toBe(chunks.length)
    await store.close()
    store = await openStore(join(dir, 'knowledge.db'))
    expect((await store.describeIndex({ indexName })).count).toBe(chunks.length)
    const before = modelDiagnostics.embeddedInputs
    const results = await search('What is the yearly training budget?', embed, store)
    expect(modelDiagnostics.embeddedInputs - before).toBe(1)
    expect(results).toHaveLength(3)
    for (const [i, result] of results.entries()) {
      const original = chunks.find(c => c.id === result.id)
      expect(original).toBeDefined()
      expect(result).toMatchObject(chunkMetadata(original!))
      expect(Number.isFinite(result.score)).toBe(true)
      if (i) expect(results[i - 1].score).toBeGreaterThanOrEqual(result.score)
    }
    // Real-store replacement, with existing real vectors reused to keep this check focused.
    await indexSnapshot(chunks, async () => vectors, store)
    expect((await store.describeIndex({ indexName })).count).toBe(chunks.length)
    await indexSnapshot(chunks.slice(1), async () => vectors.slice(1), store)
    expect((await store.describeIndex({ indexName })).count).toBe(chunks.length - 1)
    const remaining = await search('policy', embed, store, 10)
    expect(remaining.some(r => r.id === chunks[0].id)).toBe(false)
    console.log(JSON.stringify({ realIntegration: { counts, dimensions, vectorSample: vectors[0].slice(0, 8), firstIndex: first,
      smokeResults: results.map(r => ({ documentId: r.documentId, score: r.score })), ...modelDiagnostics,
      elapsedMs: performance.now() - start, peakRssMiB: process.resourceUsage().maxRSS / 1024 } }, null, 2))
  } finally {
    await store.close()
    await rm(dir, { recursive: true, force: true })
  }
}, 240_000)

it('preserves the tracked PTO agent and model configuration exactly', async () => {
  const path = 'src/mastra/agents/pto-request-agent.ts'
  const original = execFileSync('git', ['show', `HEAD:${path}`], { cwd: root, encoding: 'utf8' })
  expect(await readFile(join(root, path), 'utf8')).toBe(original)
})
