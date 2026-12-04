# LeaveBot

LeaveBot is a guided applied AI engineering project for exploring how to build a production-minded PTO assistant with TypeScript and Mastra.

Lesson 1 provides a PTO extraction agent. Lesson 2 adds an independent local policy ingestion and semantic search CLI. Retrieval is not connected to the agent; neither path assesses policy or submits leave requests.

## Current capabilities

Given a request such as:

```text
Simon wants to take PTO from January 4th to January 5th, 2027.
```

the agent returns a schema-validated object:

```json
{
  "employeeName": "Simon",
  "startDate": "2027-01-04",
  "endDate": "2027-01-05",
  "ambiguities": []
}
```

The extraction contract supports exactly four fields:

- `employeeName`: a name from the request, or `null` when missing
- `startDate`: an ISO `YYYY-MM-DD` date, or `null` when unresolved
- `endDate`: an ISO `YYYY-MM-DD` date, or `null` when unresolved
- `ambiguities`: material issues that require clarification or prevent processing

Dates are validated deterministically after generation. Invalid calendar dates and ranges where the end precedes the start are rejected. Schema validity guarantees the shape of the result, but it does not guarantee that the model interpreted the request correctly.

## Technology

- TypeScript
- [Mastra](https://mastra.ai/) for the agent runtime and local Studio
- Anthropic Claude Haiku 5.5 as the initial model
- Zod for the structured output schema and runtime validation
- Vitest for deterministic schema tests

## Project structure

```text
src/mastra/
├── agents/
│   └── pto-request-agent.ts  # Agent, model, instructions, and extraction entry point
├── schemas/
│   └── pto-request.ts        # Zod contract and deterministic date validation
└── index.ts                  # Mastra registration

tests/
└── pto-request-schema.test.ts
```

## Local setup

Requirements:

- Node.js 24 (verified with 24.17.0, pinned in `.nvmrc`)
- pnpm 11

Install the project:

```bash
nvm use
pnpm install
```

Create a local environment file:

```bash
cp .env.example .env
```

Add an Anthropic API key to `.env`:

```dotenv
ANTHROPIC_API_KEY=your-key-here
```

The `.env` file is ignored by Git. Never commit API credentials. Anthropic API calls may incur usage charges and are separate from ordinary deterministic tests.

## Experiment in Mastra Studio

Start the local development server:

```bash
pnpm dev
```

Open [http://localhost:4111](http://localhost:4111), select **PTO request extractor**, and enter a natural-language PTO request.

## Validation and tests

Run static type-checking and the deterministic test suite:

```bash
pnpm typecheck
pnpm test
```

These commands do not call the model or incur API usage charges.

## Lesson 1 scope

This milestone supports full-day PTO extraction only. It deliberately excludes:

- duration and working-day calculations
- other leave types and partial days
- employee identification or lookup
- policy assessment and RAG (Lesson 2 embeddings and vector storage are a separate pipeline)
- tools, memory, or workflows
- staffing and approval integrations
- persistence and a custom frontend

Further features require explicit lesson approval.

## Lesson 2 — Local knowledge retrieval

All five Nebula Games policies are fictional. Annual leave and PTO are synonymous. Policy rules are source text, not executable business logic. No API key, paid inference, GPU, Docker, hosted database or Python service is needed for this lesson. The existing Anthropic agent is unchanged and is never imported by the knowledge CLI.

```bash
nvm use
pnpm install --frozen-lockfile
pnpm knowledge chunks
pnpm knowledge index
pnpm knowledge index-info
pnpm knowledge search "What is the yearly training budget?" --top-k 3
pnpm typecheck
pnpm test
pnpm test:integration
```

`chunks` never downloads or loads model weights. Before the tokenizer is cached, it reports `tokenCount: null`; after indexing, it reports actual counts including document context and special tokens. Read original files directly, for example `cat knowledge/policies/annual-leave-policy.md`. Chunk output includes parsed metadata, stable IDs, heading paths, original section text and the contextualised embedding input.

The first `index` or integration run downloads approximately 100 MB of public model files. Actual cache size in this session was 90,854,365 bytes (90.85 MB / 86.65 MiB). Files are cached in `.cache/transformers/`; subsequent runs reuse them. `.data/knowledge.db` stores the persistent vector index; SQLite may also have `-wal` and `-shm` sidecars. Both directories are ignored by Git. Deleting the cache requires downloading again; deleting the database requires reindexing. Keep Markdown as the source of truth.

A download initially failed with `ECONNRESET` on this machine. A retry with `NODE_OPTIONS=--dns-result-order=ipv4first pnpm test:integration` succeeded. This was a transport issue, not a model change. Node 24.17.0 was already installed and meets the verified dependency requirements, so `.nvmrc` now reflects that tested runtime instead of the previous machine's 24.23.0.

## Module walkthrough

| Path | Responsibility |
| --- | --- |
| `knowledge/policies/*.md` | Five versioned synthetic source documents |
| `src/knowledge/config.ts` | Repository-relative paths, model ID, 384 dimensions, 256-token limit, index name |
| `src/knowledge/documents.ts` | Narrow scalar frontmatter validation, heading-based chunking, metadata and SHA-256 IDs |
| `src/knowledge/embedder.ts` | Shared lazy model promise, tokenizer counts, CPU inference, vector validation and diagnostics |
| `src/knowledge/vector-store.ts` | Open/close persistent Mastra LibSQL store; verify cosine metric and dimensions |
| `src/knowledge/indexing.ts` | Prepare embeddings, then replace the complete snapshot |
| `src/knowledge/retrieval.ts` | Embed only the query; retrieve and validate ranked source passages |
| `src/knowledge/cli.ts` | Commands, timings, storage and memory diagnostics |
| `tests/knowledge/` | Deterministic parser and contract checks using fake vectors/stores |
| `tests/integration/` | Actual ONNX model, real LibSQL persistence, snapshot and search checks |
| `PROGRESS.md`, `AGENTS.md` | Evidence, course handover and future-session instructions |

Indexing transforms documents into a searchable representation:

```text
Markdown → validate metadata → heading chunks → local document embeddings
         → verify/create index → truncate → upsert complete snapshot
```

Retrieval reads that already-built representation:

```text
query → local query embedding → cosine search → ranked stored passages + metadata
```

Search does not read policy files or regenerate their embeddings. Consequently, editing a Markdown file does not change results until you run `pnpm knowledge index` again.

The parser starts a chunk at a heading with body content, retains the heading path, and leaves bullet lists intact. Empty title headings create context rather than empty chunks. Our short policies each have one substantive section: five documents produce five chunks. The notice exceptions and release exceptions stay with their respective rules because they are in the same section. If you author a new heading, you deliberately introduce a boundary: the parser does not infer that an exception in a different section belongs to an earlier rule.

Stable IDs hash `[documentId, version, sectionHeading, text]`. The text field preserves the original section; the embedding input adds the fictional studio, document title, heading path and PTO/annual-leave terminology. Frontmatter supports only three scalar fields, not arbitrary YAML. Source filenames and versions travel with every stored vector and retrieved result.

## What the local model does

Transformers.js tokenizes text, runs the downloaded ONNX computation graph, and postprocesses the output in the Node process. ONNX is the portable model format; ONNX Runtime executes its tensor operations using the CPU. FP32 uses 32-bit floating-point model values, giving us a baseline without quantisation as another experimental variable. See the [Transformers.js Node tutorial](https://huggingface.co/docs/transformers.js/main/tutorials/node) and [selected model repository](https://huggingface.co/onnx-community/all-MiniLM-L6-v2-ONNX).

The important configuration is shared by indexing and retrieval:

```ts
pipeline('feature-extraction', modelId, { dtype: 'fp32', device: 'cpu' })
// One lazily initialized promise is reused within the current process.
await model(text, { pooling: 'mean', normalize: true })
```

The model initially produces a vector for each token. Mean pooling averages those vectors with the attention mask excluding padding, producing one 384-number vector per passage. L2 normalisation divides by the vector's length so its norm is approximately one. We validate finite values, dimensions and norm on actual model output.

Documents and queries must use the same model and preprocessing settings: their vectors need a shared coordinate system. Equal dimensions alone do not make two models compatible. If the embedding configuration changes, rebuild the entire index; this prototype does not persist a model fingerprint to detect that change automatically. Model downloads use the repository’s `main` revision; a future upstream change can affect a fresh cache, so this is not a permanently pinned model artifact.

The 256-word-piece limit applies to the complete embedding input, including contextual headings and special tokens, not 256 English words. The CLI counts tokens before truncation and warns about overlong input. Transformers.js 4.3.2 feature extraction takes its truncation limit from the tokenizer configuration; we explicitly set `_tokenizerConfig.model_max_length` to 256 because the pipeline does not expose a per-call `max_length` option. This version-specific integration point is covered by the real integration test and should be rechecked when upgrading Transformers.js. Warnings do not prevent indexing: oversized inputs are truncated for embedding while the complete original passage remains stored. Current chunks contain 90–101 tokens, comfortably below the limit.

Local inference performs the computation on this machine; policy text and queries are not sent to an inference API. Network access is needed to acquire public model files initially. Cloud inference would send inputs to a provider, use its hardware, and incur its latency, availability and billing constraints. Local inference has no per-request API charge, but consumes local CPU, RAM, storage and electricity. Each CLI command is a separate process, so each search initializes a model from cache once; repeated calls in one process reuse the same model instance.

## Storage, scores and snapshot trade-offs

Mastra's [LibSQL vector adapter](https://mastra.ai/integrations/vectors/libsql) stores each vector under its stable ID with document ID, title, version, source filename, section heading and original text. The index is configured for 384 dimensions and cosine similarity. We check existing index dimensions and metric before use.

Cosine similarity compares vector directions: `dot(a,b) / (norm(a) * norm(b))`. For unit vectors this simplifies to their dot product. The adapter returns similarity scores with higher values ranked first. A score of 0.45 is not a 45% probability of relevance, correctness or sufficient evidence. Semantically related text can still fail to answer a question.

`topK` is a positive integer, defaulting to 3. Increasing it returns more candidate passages, potentially increasing coverage and also including more irrelevant text. With only five stored chunks, a request for more than five cannot return more than five. There is no similarity threshold, reranking or answer generation. Unsupported questions still return nearest neighbours; inspect them rather than interpreting their existence as an answer.

The core refresh operation is intentionally simple:

```ts
const vectors = await embed(chunks.map(c => c.embeddingInput))
// Validate the full vector batch and index configuration first.
await store.truncateIndex({ indexName })
await store.upsert({ indexName, ids, vectors, metadata })
```

The implementation skips `upsert` for an empty snapshot. Repeated rebuilds replace records, so updates and deleted documents cannot leave obsolete chunks after a successful refresh. All validation and embedding work finishes before truncation. However, truncate plus upsert is not atomic: an upsert failure can leave an empty or partial index. Re-run indexing from the unchanged Markdown sources to recover. Avoid simultaneous indexing and searching in this learning prototype. Full rebuilding is appropriate for five chunks; it repeats all embedding work and is not an efficient large-corpus strategy.

## Validation and measured baseline

`pnpm test` uses fake vectors and stores where appropriate and never downloads weights. It checks metadata, chunk boundaries, deterministic IDs, rule/exception preservation, snapshot replacement/deletion, failure-before-truncation, default/custom topK, result metadata and query-only embedding, plus the existing PTO schema tests. `pnpm test:integration` is separate and may download model files; it exercises real embeddings, unit norms, tokenizer counts, persistent LibSQL reopening, repeated/reduced snapshots and ranked stored passages. It also checks that the PTO agent matches its tracked Git version.

The single smoke query run by Codex was `What is the yearly training budget?`. It returned professional development first (0.453653), annual leave second (0.297280), and leave approval third (0.176360). These are actual scores, not mock outputs or a broad quality evaluation. The integration suite checks structural retrieval correctness, not a hardcoded ranking for the reserved experiment questions.

One cached-model CLI run on this macOS ARM64 machine measured:

| Measurement | Observed value |
| --- | --- |
| Index records / dimensions | 5 / 384, cosine |
| Index model initialization | 44.0 ms |
| Five document embeddings | 32.8 ms |
| Snapshot indexing function | 101.4 ms |
| Whole index command (internal timer) | 388.2 ms |
| Query model initialization | 51.4 ms |
| One query embedding | 3.7 ms |
| Whole search command (internal timer) | 280.0 ms |
| Peak process RSS: index / search | 327.3 / 315.8 MiB |
| Database after checkpoint | 462,848 bytes |
| Model cache | 90,854,365 bytes |

These are single observations, not performance guarantees. Internal timers exclude pnpm startup, and whole-command timers include module imports/model initialization. RSS is whole-process peak resident memory, not model-only memory. The CLI also reports live database/WAL/SHM sizes; the main file can temporarily be small while writes remain in WAL.

For example, the first eight actual annual-leave embedding coordinates were `[0.029726, -0.012148, 0.068751, -0.019313, 0.011206, 0.032847, 0.023614, -0.068206]`. Individual coordinates have no directly readable policy meaning; the whole vector supports geometric comparison.

## Your reserved manual experiments

Run these independently after indexing. Codex has not run this dataset or tuned the implementation against it. Expected source labels are hypotheses to compare with actual ranking, not enforced outputs.

```bash
pnpm knowledge search "Can I save unused holidays for next year?" --top-k 3
pnpm knowledge search "How far in advance should I book a week off?" --top-k 3
pnpm knowledge search "Can I go on holiday just before a game launches?" --top-k 3
pnpm knowledge search "Who signs off on a three-week holiday?" --top-k 3
pnpm knowledge search "Does attending a conference reduce my holiday allowance?" --top-k 3
pnpm knowledge search "Can I take three weeks off at short notice?" --top-k 3
pnpm knowledge search "How much maternity leave am I entitled to?" --top-k 3
```

Expected relevant sources, in order: annual leave; notice; release/coverage; approval; professional development; both notice and approval; no sufficient source. For each query record ranked documents, passages, scores and whether the relevant source appears. Repeat selected queries with `--top-k 1` or `--top-k 5` and compare coverage and distractions. For maternity leave, observe the actual returned neighbours; no insufficient-evidence detector is implemented.

Lesson 2 remains awaiting your manual experiments and confirmation of understanding. Lesson 3 has not started.
