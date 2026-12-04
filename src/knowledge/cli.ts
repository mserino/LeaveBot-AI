import { parseArgs } from 'node:util'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { cacheDirectory, databasePath, dimensions, maxTokens, modelId } from './config.ts'
import { loadChunks } from './documents.ts'

async function bytes(path: string): Promise<number> {
  try {
    const info = await stat(path)
    if (!info.isDirectory()) return info.size
    return (await Promise.all((await readdir(path)).map(name => bytes(join(path, name))))).reduce((a, b) => a + b, 0)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
    throw error
  }
}

async function main() {
  const start = performance.now()
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { 'top-k': { type: 'string' } } })
  const [command, query] = positionals
  if (!['chunks', 'index', 'index-info', 'search'].includes(command) || positionals.length !== (command === 'search' ? 2 : 1) || (values['top-k'] !== undefined && command !== 'search')) {
    throw new Error('Usage: pnpm knowledge chunks | index | index-info | search "query" [--top-k 3]')
  }
  if (command === 'chunks') {
    const chunks = await loadChunks()
    const { tokenCounts, warnTruncation } = await import('./embedder.ts')
    const counts = await tokenCounts(chunks.map(c => c.embeddingInput), true)
    if (counts) warnTruncation(counts, chunks.map(c => c.id))
    console.log(JSON.stringify({ chunks: chunks.map((c, i) => ({ ...c, tokenCount: counts?.[i] ?? null })), maxTokens,
      note: counts ? 'Counts include context and special tokens, before truncation.' : 'Tokenizer is not cached; no downloads performed. Index once to enable counts.' }, null, 2))
  } else {
    const { openStore, verifyIndex } = await import('./vector-store.ts')
    const store = await openStore()
    try {
      if (command === 'index-info') console.log(JSON.stringify(await verifyIndex(store), null, 2))
      else {
        const { embed, modelDiagnostics } = await import('./embedder.ts')
        if (command === 'index') {
          const { indexSnapshot } = await import('./indexing.ts')
          console.log(JSON.stringify(await indexSnapshot(await loadChunks(), embed, store), null, 2))
        } else {
          const { search } = await import('./retrieval.ts')
          console.log(JSON.stringify(await search(query, embed, store, values['top-k'] === undefined ? 3 : Number(values['top-k'])), null, 2))
        }
        console.log(JSON.stringify({ modelId, dimensions, ...modelDiagnostics }, null, 2))
      }
    } finally { await store.close() }
  }
  console.log(JSON.stringify({ elapsedMs: performance.now() - start, databasePath, databaseBytes: await bytes(databasePath),
    databaseWalBytes: await bytes(`${databasePath}-wal`), databaseShmBytes: await bytes(`${databasePath}-shm`),
    cacheDirectory, cacheBytes: await bytes(cacheDirectory), peakRssMiB: process.resourceUsage().maxRSS / 1024 }, null, 2))
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 })
