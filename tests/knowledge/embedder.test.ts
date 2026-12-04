import { expect, it, vi } from 'vitest'
import { validateVector, warnTruncation } from '../../src/knowledge/embedder.ts'
import { vector } from './helpers.ts'

it('accepts a finite normalised 384-dimensional vector', () => {
  expect(() => validateVector(vector)).not.toThrow()
})
it('rejects invalid dimensions, nonfinite coordinates and unnormalised output', () => {
  for (const invalid of [[1], vector.map(() => NaN), vector.map(() => 0), vector.map(v => v * 2)]) {
    expect(() => validateVector(invalid)).toThrow()
  }
})
it('warns only when token counts exceed the supported input length', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    warnTruncation([255, 256, 257], ['short', 'boundary', 'oversized'])
    expect(warn).toHaveBeenCalledExactlyOnceWith('Truncation warning: oversized has 257 tokens; limit is 256.')
  } finally { warn.mockRestore() }
})
