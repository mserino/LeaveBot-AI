import { z } from 'zod'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const nullableIsoDateSchema = z
  .string()
  .refine(isValidIsoDate, 'Date must be a real calendar date in YYYY-MM-DD format')
  .nullable()

export const ptoRequestSchema = z
  .object({
    employeeName: z.string().trim().min(1).nullable(),
    startDate: nullableIsoDateSchema,
    endDate: nullableIsoDateSchema,
    ambiguities: z.array(z.string().trim().min(1)),
  })
  .strict()
  .superRefine((request, context) => {
    const hasMissingInformation =
      request.employeeName === null || request.startDate === null || request.endDate === null

    if (hasMissingInformation && request.ambiguities.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['ambiguities'],
        message: 'Missing information must be explained in ambiguities',
      })
    }

    if (
      request.startDate !== null &&
      request.endDate !== null &&
      request.startDate > request.endDate
    ) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'endDate must be on or after startDate',
      })
    }
  })

export type PtoRequest = z.infer<typeof ptoRequestSchema>
