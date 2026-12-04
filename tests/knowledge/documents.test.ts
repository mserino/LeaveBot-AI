import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadChunks, parseDocument } from '../../src/knowledge/documents.ts'

export const fixture = '---\ndocumentId: test-policy\ntitle: Test Policy\nversion: "1.0"\n---\n# Test Policy\n## Notice\n- Give notice.\n- Managers may grant exceptions.\n'

describe('documents and heading chunking', () => {
  it('keeps rules and exceptions together with source metadata and context', () => {
    const chunks = parseDocument(fixture, 'test.md')
    expect(chunks).toHaveLength(1)
    expect(chunks[0]).toMatchObject({ documentId: 'test-policy', title: 'Test Policy', version: '1.0', sourceFilename: 'test.md', sectionHeading: 'Test Policy > Notice', text: '## Notice\n- Give notice.\n- Managers may grant exceptions.' })
    expect(chunks[0].embeddingInput).toContain('Document: Test Policy')
    expect(chunks[0].embeddingInput).toContain(chunks[0].text)
  })
  it('splits sections and retains nested heading paths without empty heading chunks', () => {
    const chunks = parseDocument(fixture + '### Detail\nDetails.\n## Other\nOther rules.\n', 'test.md')
    expect(chunks.map(c => c.sectionHeading)).toEqual(['Test Policy > Notice', 'Test Policy > Notice > Detail', 'Test Policy > Other'])
    expect(chunks[1].text).toBe('### Detail\nDetails.')
  })
  it('does not split headings inside fenced code', () => {
    expect(parseDocument(fixture + '```md\n## example\n```\n', 'test.md')).toHaveLength(1)
  })
  it('produces stable IDs and changes them for version, heading and text updates', () => {
    const id = parseDocument(fixture, 'a.md')[0].id
    expect(parseDocument(fixture.replaceAll('\n', '\r\n'), 'b.md')[0].id).toBe(id)
    for (const updated of [fixture.replace('1.0', '1.1'), fixture.replace('## Notice', '## Rules'), fixture.replace('Give notice.', 'Updated notice.')]) {
      expect(parseDocument(updated, 'a.md')[0].id).not.toBe(id)
    }
  })
  it.each([fixture.replace('documentId: test-policy\n', ''), fixture.replace('version: "1.0"', 'version: invalid'), fixture.replace('title: Test Policy', 'title: '), fixture.replace('title: Test Policy', 'title: Test Policy\ntitle: Duplicate'), 'no frontmatter', fixture.replace('# Test Policy\n## Notice\n- Give notice.\n- Managers may grant exceptions.\n', '# Empty')])('rejects invalid metadata or empty content', source => {
    expect(() => parseDocument(source, 'test.md')).toThrow()
  })
  it('loads the five policies with intact exception and approval clauses', async () => {
    const chunks = await loadChunks()
    expect(chunks).toHaveLength(5)
    expect(chunks.find(c => c.documentId === 'nebula-release-and-coverage-policy')?.text).toContain('Exceptions may be granted when adequate coverage has been arranged.')
    expect(chunks.find(c => c.documentId === 'nebula-leave-notice-policy')?.text).toContain('Managers may grant exceptions')
    expect(chunks.find(c => c.documentId === 'nebula-leave-approval-policy')?.text).toContain('all applicable approvals')
  })
  it('rejects duplicate document IDs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'knowledge-docs-'))
    try {
      await writeFile(join(dir, 'a.md'), fixture)
      await writeFile(join(dir, 'b.md'), fixture)
      await expect(loadChunks(dir)).rejects.toThrow('Duplicate documentId')
    } finally { await rm(dir, { recursive: true, force: true }) }
  })
})
