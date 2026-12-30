import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import YAML from 'yaml'
import { LIMITS, SYNC_TARGETS, slugify, type ManagedDocument, type SyncFileStatus, type SyncItem } from '../../src/lib/sync-protocol'
import type { NoteRecord } from './store'

export interface WriteOutcome {
  absPath: string
  relPath: string
  status: SyncFileStatus
  message?: string
  record: NoteRecord
  isPublic: boolean
}

const IMAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(jpg|jpeg|png|webp)$/i
const FRONTMATTER = /^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---\r?\n?/
const hash = (value: string) => crypto.createHash('sha256').update(value).digest('hex')

export function writeImages(options: {
  publicRoot: string
  privateRoot?: string
  repoRoot: string
  item: SyncItem
}): { files: string[] } {
  const { publicRoot, privateRoot, repoRoot, item } = options
  const images = item.images ?? []
  if (!images.length) return { files: [] }
  const isPrivate = SYNC_TARGETS[item.target].private
  if (images.length > LIMITS.maxImagesPerItem) throw new Error(`一条笔记最多 ${LIMITS.maxImagesPerItem} 张图片`)

  // 私密随笔的图片只落本地 private-sync/images/，绝不写进 public/，避免随构建或 Git 公开。
  const root = path.resolve(isPrivate ? (privateRoot ?? path.join(repoRoot, 'private-sync')) : publicRoot)
  const dir = isPrivate ? path.resolve(root, 'images') : path.resolve(root, 'images', 'mobile')
  if (!dir.startsWith(root + path.sep)) throw new Error('图片目录越界')
  fs.mkdirSync(dir, { recursive: true })

  const files: string[] = []
  let total = 0
  for (const image of images) {
    if (!IMAGE_NAME.test(image.name)) throw new Error(`图片文件名不合法: ${image.name}`)
    const data = image.data.replace(/\s+/g, '')
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) throw new Error('图片数据不合法')
    const buffer = Buffer.from(data, 'base64')
    if (!buffer.length) throw new Error('图片内容为空')
    if (buffer.length > LIMITS.maxImageBytes) throw new Error(`图片 ${image.name} 超过 ${LIMITS.maxImageBytes / 1_000_000}MB`)
    total += buffer.length
    if (total > LIMITS.maxTotalImageBytes) throw new Error('图片总量过大')

    const abs = path.join(dir, image.name)
    if (!abs.startsWith(dir + path.sep)) throw new Error('图片路径越界')
    fs.writeFileSync(abs, buffer)
    files.push(path.relative(repoRoot, abs).split(path.sep).join('/'))
  }
  return { files }
}

function documentDate(item: SyncItem): string {
  const parsed = new Date(item.createdAt)
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function yaml(value: string): string {
  return JSON.stringify(String(value))
}

function stripFrontmatter(content: string): string {
  return content
    .replace(/^\uFEFF/, '')
    .replace(FRONTMATTER, '')
    .replace(/\r\n/g, '\n')
    .replace(/\0/g, '')
    .trim()
}

function cleanTags(tags: string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().replace(/^#+/, '')).filter(Boolean))]
    .slice(0, LIMITS.maxTagsPerItem)
}

/** 私密随笔落在 private-sync/posts/随笔/，图片在 private-sync/images/，用相对路径保证本地 Markdown 可直接看图。 */
function rewritePrivateImageRefs(content: string): string {
  return content.replace(
    /(\]\(\s*|src=["'])\/images\/mobile\/([A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(?:jpe?g|png|webp))/gi,
    '$1../../images/$2',
  )
}

export function renderNote(item: SyncItem, preservedTags?: string[]): string {
  const date = documentDate(item)
  const category = item.target === 'essay' ? '随笔' : item.target === 'tech' ? '技术栈' : '移动端'
  const tags = cleanTags(preservedTags ?? item.tags)
  const rawBody = stripFrontmatter(item.content)
  const body = (SYNC_TARGETS[item.target].private ? rewritePrivateImageRefs(rawBody) : rawBody) || '（待补充）'
  return [
    '---',
    `documentId: ${yaml(item.id)}`,
    `title: ${yaml(item.title || '手机笔记')}`,
    `date: ${date}`,
    `category: ${yaml(category)}`,
    `tags: ${JSON.stringify(tags)}`,
    'source: "mobile"',
    `updated: ${yaml(item.updatedAt)}`,
    '---',
    '',
    body,
    '',
  ].join('\n')
}

/** Web tag edits are deliberately excluded from phone/PC content conflict detection. */
export function syncContentHash(markdown: string): string {
  const match = markdown.match(FRONTMATTER)
  let data: Record<string, unknown> = {}
  if (match) {
    const parsed = YAML.parse(match[1]) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>
  }
  delete data.tags
  return hash(JSON.stringify({ data, body: stripFrontmatter(markdown) }))
}

function frontmatterData(markdown: string): Record<string, unknown> {
  const match = markdown.match(FRONTMATTER)
  if (!match) return {}
  const parsed = YAML.parse(match[1]) as unknown
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
}

function uniquePath(dir: string, base: string): string {
  let candidate = path.join(dir, `${base}.md`)
  let index = 2
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base}-${index}.md`)
    index += 1
    if (index > 50) throw new Error('无法生成唯一文件名')
  }
  return candidate
}

export interface WriteNoteOptions {
  contentRoot: string
  privateRoot: string
  repoRoot: string
  item: SyncItem
  previous?: NoteRecord
}

function noteRecord(absPath: string, markdown: string): NoteRecord {
  return { path: absPath, hash: hash(markdown), contentHash: syncContentHash(markdown), updatedAt: new Date().toISOString() }
}

export function writeNote({ contentRoot, privateRoot, repoRoot, item, previous }: WriteNoteOptions): WriteOutcome {
  const target = SYNC_TARGETS[item.target]
  if (!target) throw new Error(`未知的同步目标: ${item.target}`)

  const root = path.resolve(target.private ? privateRoot : contentRoot)
  const dir = path.resolve(root, target.dir)
  if (!dir.startsWith(root + path.sep)) throw new Error('目标目录越界')

  const rel = (abs: string) => path.relative(repoRoot, abs).split(path.sep).join('/')
  const date = documentDate(item)
  const base = `${date}-${slugify(item.title || '手机笔记')}`
  const candidate = previous ? path.resolve(previous.path) : ''
  const inside = (value: string) => value.startsWith(root + path.sep)
  const outcome = (absPath: string, status: SyncFileStatus, record: NoteRecord, message?: string): WriteOutcome => ({
    absPath,
    relPath: rel(absPath),
    status,
    message,
    record,
    isPublic: !target.private,
  })

  if (previous && inside(candidate)) {
    const current = fs.existsSync(candidate) ? fs.readFileSync(candidate, 'utf8') : ''
    const currentContentHash = current ? syncContentHash(current) : ''
    const previousContentHash = previous.contentHash ?? ''
    const pcChangedContent = current && (previousContentHash
      ? currentContentHash !== previousContentHash
      : hash(current) !== previous.hash)
    if (pcChangedContent) {
      const markdown = renderNote(item)
      const conflict = path.join(path.dirname(candidate), `${path.basename(candidate, '.md')}.conflict-${Date.now()}.md`)
      fs.mkdirSync(path.dirname(conflict), { recursive: true })
      fs.writeFileSync(conflict, markdown, 'utf8')
      return outcome(conflict, 'conflict', noteRecord(conflict, markdown), '电脑上的正文或元数据已被修改，已保留两个版本（冲突副本）')
    }

    const currentTags = current ? frontmatterData(current).tags : undefined
    const preservedTags = Array.isArray(currentTags) ? currentTags.map(String) : item.tags
    const markdown = renderNote(item, preservedTags)
    if (current && hash(current) === hash(markdown)) return outcome(candidate, 'unchanged', noteRecord(candidate, current))
    fs.mkdirSync(path.dirname(candidate), { recursive: true })
    fs.writeFileSync(candidate, markdown, 'utf8')
    return outcome(candidate, 'updated', noteRecord(candidate, markdown), current ? '正文已同步，电脑端标签保持不变' : undefined)
  }

  const markdown = renderNote(item)
  const exact = path.join(dir, `${base}.md`)
  if (fs.existsSync(exact)) {
    const existing = fs.readFileSync(exact, 'utf8')
    if (hash(existing) === hash(markdown)) return outcome(exact, 'unchanged', noteRecord(exact, existing))
    const abs = uniquePath(dir, base)
    fs.writeFileSync(abs, markdown, 'utf8')
    return outcome(abs, 'created', noteRecord(abs, markdown), '同名文件已存在，已自动改名')
  }

  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(exact, markdown, 'utf8')
  return outcome(exact, 'created', noteRecord(exact, markdown))
}

function managedDocument(documentId: string, absPath: string, repoRoot: string, markdown: string): ManagedDocument {
  const data = frontmatterData(markdown)
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : []
  return {
    documentId,
    title: String(data.title || path.basename(absPath, '.md')),
    tags: cleanTags(tags),
    path: path.relative(repoRoot, absPath).split(path.sep).join('/'),
    updatedAt: String(data.updated || data.date || ''),
  }
}

export function readManagedDocument(options: {
  documentId: string
  previous: NoteRecord
  contentRoot: string
  repoRoot: string
}): ManagedDocument | undefined {
  const root = path.resolve(options.contentRoot)
  const abs = path.resolve(options.previous.path)
  if (!abs.startsWith(root + path.sep) || !fs.existsSync(abs)) return undefined
  const markdown = fs.readFileSync(abs, 'utf8')
  const actualId = frontmatterData(markdown).documentId
  if (actualId !== options.documentId) return undefined
  return managedDocument(options.documentId, abs, options.repoRoot, markdown)
}

export function updateDocumentTags(options: {
  documentId: string
  tags: string[]
  previous: NoteRecord
  contentRoot: string
  repoRoot: string
}): ManagedDocument {
  const current = readManagedDocument(options)
  if (!current) throw new Error('文档不存在或已不是电脑端同步文档')
  const abs = path.resolve(options.previous.path)
  const markdown = fs.readFileSync(abs, 'utf8')
  const match = markdown.match(FRONTMATTER)
  if (!match) throw new Error('文档缺少 frontmatter')
  const tagsLine = `tags: ${JSON.stringify(cleanTags(options.tags))}`
  const header = /^tags:.*$/m.test(match[1])
    ? match[1].replace(/^tags:.*$/m, tagsLine)
    : `${match[1]}\n${tagsLine}`
  const next = markdown.replace(FRONTMATTER, `---\n${header}\n---\n`)
  fs.writeFileSync(abs, next, 'utf8')
  return managedDocument(options.documentId, abs, options.repoRoot, next)
}
