import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { policyDirectory } from './config.ts'

export const metadataSchema = z.object({
  documentId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1),
  version: z.string().regex(/^\d+\.\d+(?:\.\d+)?$/),
}).strict()
export const storedMetadataSchema = metadataSchema.extend({
  sourceFilename: z.string().min(1),
  sectionHeading: z.string().min(1),
  text: z.string().min(1),
})
export type ChunkMetadata = z.infer<typeof storedMetadataSchema>
export type Chunk = ChunkMetadata & { id: string; embeddingInput: string }

// Deliberately a narrow parser for our three scalar frontmatter fields, not general YAML.
export function parseDocument(source: string, sourceFilename: string): Chunk[] {
  const normalized = source.replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(normalized)
  if (!match) throw new Error(`${sourceFilename}: missing frontmatter`)
  const fields: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const field = /^(\w+):\s*(.*?)\s*$/.exec(line)
    if (!field || Object.hasOwn(fields, field[1])) throw new Error(`${sourceFilename}: invalid or duplicate metadata`)
    let value = field[2]
    if (value.startsWith('"') || value.startsWith("'")) {
      if (value.at(-1) !== value[0] || value.length < 2) throw new Error('Unclosed metadata quote')
      value = value.slice(1, -1)
    }
    fields[field[1]] = value
  }
  const metadata = metadataSchema.parse(fields)
  const chunks: Chunk[] = []
  let headings: { level: number; title: string }[] = []
  let lines: string[] = []
  let hasContent = false
  let fenced = false
  const flush = () => {
    if (!hasContent) return
    const text = lines.join('\n').trim()
    const sectionHeading = headings.map(h => h.title).join(' > ') || metadata.title
    const id = createHash('sha256').update(JSON.stringify([metadata.documentId, metadata.version, sectionHeading, text])).digest('hex')
    chunks.push({ ...metadata, sourceFilename, sectionHeading, text, id,
      embeddingInput: `Nebula Games (fictional studio)\nAnnual leave and PTO are synonymous.\nDocument: ${metadata.title}\nSection: ${sectionHeading}\n\n${text}` })
  }
  for (const line of match[2].split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    const heading = !fenced && /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) {
      flush()
      const level = heading[1].length
      headings = headings.filter(h => h.level < level)
      headings.push({ level, title: heading[2] })
      lines = [line]
      hasContent = false
    } else {
      lines.push(line)
      if (line.trim()) hasContent = true
    }
  }
  flush()
  if (!chunks.length) throw new Error(`${sourceFilename}: no policy content`)
  if (new Set(chunks.map(c => c.id)).size !== chunks.length) throw new Error(`${sourceFilename}: duplicate identical sections`)
  return chunks
}

export async function loadChunks(directory = policyDirectory): Promise<Chunk[]> {
  const names = (await readdir(directory)).filter(n => n.endsWith('.md')).sort()
  const seen = new Set<string>()
  const chunks: Chunk[] = []
  for (const name of names) {
    const parsed = parseDocument(await readFile(join(directory, name), 'utf8'), name)
    if (seen.has(parsed[0].documentId)) throw new Error(`Duplicate documentId: ${parsed[0].documentId}`)
    seen.add(parsed[0].documentId)
    chunks.push(...parsed)
  }
  return chunks
}

export function chunkMetadata({ id: _id, embeddingInput: _input, ...metadata }: Chunk): ChunkMetadata {
  return metadata
}
