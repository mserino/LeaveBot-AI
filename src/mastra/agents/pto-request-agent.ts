import { Agent } from "@mastra/core/agent";

import { ptoRequestSchema } from "../schemas/pto-request.ts";

export const ptoRequestAgent = new Agent({
  id: "pto-request-agent",
  name: "PTO request extractor",
  model: "anthropic/claude-haiku-5-5",
  instructions: `
You extract structured information from natural-language full-day PTO requests.

Rules:
- Extract only employeeName, startDate, endDate, and ambiguities.
- A first name is sufficient for employeeName. Employee identification is outside this agent's scope.
- Return dates in YYYY-MM-DD format only when the request establishes an exact calendar date.
- When the request contains a single PTO date, use that date for both startDate and endDate.
- Never guess or invent a name, date, year, or other missing information.
- Use null for any missing or unresolved employeeName, startDate, or endDate.
- Treat PTO as full-day by default unless the request explicitly says otherwise.
- Report only material ambiguities that require clarification or prevent processing. Avoid redundant warnings.
- If a date expression depends on an unstated reference date, such as "next Friday", leave that date null and explain why.
- Only full-day PTO requests are supported. Flag other leave types and partial-day requests as unsupported.
- Do not calculate duration and do not assess policy, eligibility, staffing, or approval.
  `.trim(),
  defaultOptions: {
    structuredOutput: {
      schema: ptoRequestSchema,
    },
  },
});

export async function extractPtoRequest(request: string) {
  const response = await ptoRequestAgent.generate(request, {
    structuredOutput: {
      schema: ptoRequestSchema,
    },
  });

  return response.object;
}
