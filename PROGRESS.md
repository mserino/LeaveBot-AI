# LeaveBot progress

## Course status

- Lesson 1 — Models, inference and structured outputs: completed (user-reported; historical manual model results not rerun).
- Lesson 2 — Embeddings, chunking and vector stores: implementation complete; independent manual retrieval experiments and learning validation outstanding. **Lesson not yet completed.**
- Lesson 3 — RAG and grounded policy assessment: not started.
- Lesson 4 — Evaluations and failure analysis: not started.
- Lesson 5 — Tools, agents and orchestration: not started.
- Lesson 6 — Workflows, state and human approval: not started.
- Lesson 7 — Observability, security and reliability: not started.

## Stack and architectural decisions

TypeScript, Mastra core 1.87.0, Zod 4.6.7, pnpm 11.25.0, Vitest 5.1.2. Existing Claude Haiku extraction agent and model configuration are unchanged.
Transformers.js 4.3.2 executes onnx-community/all-MiniLM-L6-v2-ONNX using ONNX Runtime CPU, FP32, mean pooling and L2 normalisation, producing 384-dimensional vectors. Mastra LibSQL 1.33.0 persists a cosine index locally.
Five short synthetic policy documents produce five coherent heading chunks. Rules and exceptions remain in the same authored section. Frontmatter is a deliberately narrow scalar format. Chunk IDs hash document ID, version, heading and original text; contextual embedding inputs are separate from stored source text.
Full snapshot rebuilding is simple for this corpus and removes obsolete chunks. All validation and document embeddings finish before truncating the index. The subsequent truncate/upsert sequence is intentionally non-atomic. Retrieval embeds only the query with the same model configuration. No thresholds, answer generation, agent integration or later-lesson features.

## Session evidence — 2026-12-04

At session start: architecture approved, implementation not started. Repository and Notion syllabus inspected; the user's current lesson requirements supersede older syllabus states. AGENTS.md did not exist and was created with handover instructions.
The shell default was Node 20.0.0, while Node 24.17.0 was already installed on macOS ARM64. All implementation checks used Node 24.17.0; .nvmrc was aligned from the previous machine's 24.23.0. Registry checks verified approved versions and LibSQL requirements (Node >=22.13, Mastra core >=1.87 <2).
The two approved direct dependencies were installed; native build scripts for ONNX Runtime and protobufjs were enabled in pnpm-workspace.yaml. An untracked package-lock.json predates this work and was preserved; pnpm-lock.yaml is the maintained lockfile.

## Completed milestones

- Created handover instructions and initial progress record before implementation.
- Added all five policies with exact supplied rules and version 1.0 metadata.
- Implemented validated metadata loading, heading chunks, deterministic IDs and pre-embedding inspection.
- Implemented cached singleton embedding pipeline, token inspection, truncation warnings and finite/dimension/norm validation.
- Implemented persistent LibSQL access, full snapshot indexing, diagnostics and query-only semantic retrieval with configurable topK (default 3).
- Added deterministic and separate real integration tests; README contains module walkthrough, concepts, code excerpts and exact manual experiment commands.
- Downloaded the actual model and populated the local active index with five records.

## Actual validation results

Using Node 24.17.0 and pnpm 11.25.0:

| Command/check | Result |
| --- | --- |
| `pnpm typecheck` | Passed |
| `pnpm test` | 29 deterministic tests passed across 5 files; 444 ms final runner duration |
| `pnpm test:integration` | 2 real integration tests passed; 613 ms final cached runner duration |
| `pnpm knowledge chunks` before model download | Five chunks; null token counts; no downloaded model files |
| `pnpm knowledge chunks` after download | Actual counts: annual 100, approval 90, notice 96, development 90, release 101 |
| `pnpm knowledge index` | Five documents/chunks persisted, dimension 384, cosine |
| `pnpm knowledge index-info` in a separate process | Five records persisted, dimension 384, cosine |
| `git diff --check` | Passed |
| Agent diff and integration comparison against Git HEAD | Exact unchanged agent source |
| `git check-ignore` for model and database | Both ignored |

Initial deterministic milestone was 26 passing tests; three vector-validation/warning tests were added afterward. The first real integration attempt failed during public download with ECONNRESET (1 failed, 1 passed). Retry with `NODE_OPTIONS=--dns-result-order=ipv4first pnpm test:integration` passed in 10.02 s, including download. A later CLI inspection caught cached-tokenizer counts incorrectly reported as unavailable; local configuration/error handling was fixed and regression-tested. Final integration tests passed using the cache, including in the filesystem/network sandbox.
Real integration verifies 384 finite values, unit norms within tolerance, singleton reuse, actual untruncated token counts, enforcement of the 256-token limit, stored passage mapping, one-query-only inference, database close/reopen persistence, repeated snapshot counts and removal of deleted chunks. Fake vectors are used only for deterministic contract tests and are not semantic-quality evidence.

## Measured smoke result and resources

Only the non-reserved smoke query `What is the yearly training budget?` was run for quality inspection. Actual ranking: professional development 0.4536531568; annual leave 0.2972802520; approval 0.1763604879. This is a smoke observation, not an evaluation dataset result. The seven reserved manual experiments have not been run.
Cached CLI observations: index initialization 43.96 ms, five document embeddings 32.83 ms, snapshot function 101.41 ms, full internal CLI timer 388.23 ms; search initialization 51.37 ms, one query embedding 3.66 ms, full internal CLI timer 280.00 ms. Peak whole-process RSS: index 327.28 MiB, search 315.81 MiB. Timings exclude pnpm startup and are single samples.
Model cache: 90,854,365 bytes (90.85 MB / 86.65 MiB). Checkpointed database: 462,848 bytes; final inspection reported WAL 0 and SHM 32,768 bytes. CLI reports each sidecar separately.
First eight actual annual-leave embedding coordinates: [0.0297255982, -0.0121480739, 0.0687505901, -0.0193131901, 0.0112057338, 0.0328472853, 0.0236142017, -0.0682061166]. No paid or generative API calls were made.

## Limitations and next steps

- User must run the seven README experiments independently, inspect scores/passages and explain the concepts before confirming lesson completion. Do not start Lesson 3.
- Snapshot replacement is non-atomic; a failed upsert after truncation can leave partial/empty results. Rebuild from source. Avoid concurrent indexing/searching.
- The parser supports this authored Markdown/frontmatter subset, not arbitrary YAML or semantic grouping across headings.
- Inputs over 256 tokens warn and truncate for embedding; full source text remains stored. Current chunks are below the limit.
- Transformers.js 4.3.2 requires setting tokenizer `_tokenizerConfig.model_max_length`; recheck this version-specific API on upgrades.
- The model repository uses `main`, not a pinned revision; new caches could receive changed artifacts. No stored model fingerprint; rebuild if model/configuration changes.
- Similarity is not probability or answer sufficiency. Unsupported questions still return neighbours. No quality claims beyond the smoke observation.
- Default shell may still use Node 20: run `nvm use` before the documented pnpm commands. Model download requires network once; cache and database are ignored/generated artifacts.
