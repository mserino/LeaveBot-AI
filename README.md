# LeaveBot

LeaveBot is a guided applied AI engineering project for exploring how to build a production-minded PTO assistant with TypeScript and Mastra.

The current milestone is intentionally small: a single AI agent extracts structured information from a natural-language, full-day PTO request. It does not assess policy, calculate duration, identify employees, or submit leave requests.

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

- Node.js 24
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

## Current scope

This milestone supports full-day PTO extraction only. It deliberately excludes:

- duration and working-day calculations
- other leave types and partial days
- employee identification or lookup
- policy assessment, RAG, embeddings, or vector databases
- tools, memory, or workflows
- staffing and approval integrations
- persistence and a custom frontend

Those concerns belong to later course milestones and should only be introduced after the current behavior has been reviewed and understood.
