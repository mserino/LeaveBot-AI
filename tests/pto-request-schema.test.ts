import { describe, expect, it } from 'vitest'

import { ptoRequestSchema } from '../src/mastra/schemas/pto-request.ts'

describe('ptoRequestSchema', () => {
  it('accepts a complete full-day PTO extraction', () => {
    const result = ptoRequestSchema.parse({
      employeeName: 'Simon',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      ambiguities: [],
    })

    expect(result).toEqual({
      employeeName: 'Simon',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      ambiguities: [],
    })
  })

  it('accepts null values when missing information is explained', () => {
    expect(
      ptoRequestSchema.parse({
        employeeName: null,
        startDate: '2027-01-04',
        endDate: null,
        ambiguities: ['The employee name and end date are missing.'],
      }),
    ).toEqual({
      employeeName: null,
      startDate: '2027-01-04',
      endDate: null,
      ambiguities: ['The employee name and end date are missing.'],
    })
  })

  it.each(['2027-02-29', '2027-13-01', '01-04-2027'])('rejects invalid date %s', date => {
    const result = ptoRequestSchema.safeParse({
      employeeName: 'Simon',
      startDate: date,
      endDate: '2027-03-01',
      ambiguities: [],
    })

    expect(result.success).toBe(false)
  })

  it('rejects an end date before the start date', () => {
    const result = ptoRequestSchema.safeParse({
      employeeName: 'Simon',
      startDate: '2027-01-05',
      endDate: '2027-01-04',
      ambiguities: [],
    })

    expect(result.success).toBe(false)
  })

  it('rejects unexplained missing information', () => {
    const result = ptoRequestSchema.safeParse({
      employeeName: null,
      startDate: null,
      endDate: null,
      ambiguities: [],
    })

    expect(result.success).toBe(false)
  })

  it('rejects fields outside the milestone contract', () => {
    const result = ptoRequestSchema.safeParse({
      employeeName: 'Simon',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      ambiguities: [],
      durationDays: 2,
    })

    expect(result.success).toBe(false)
  })
})
