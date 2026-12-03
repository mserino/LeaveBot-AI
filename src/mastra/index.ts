import { Mastra } from '@mastra/core'

import { ptoRequestAgent } from './agents/pto-request-agent.ts'

export const mastra = new Mastra({
  agents: { ptoRequestAgent },
})
