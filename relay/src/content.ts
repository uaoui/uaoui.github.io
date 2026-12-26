import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { LIMITS, SYNC_TARGETS, slugify, type SyncFileStatus, type SyncItem } from '../../src/lib/sync-protocol'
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
const hash = (value: string) => crypto.createHash('sha256').update(value).digest('hex')

export function writeImages(options: {
  publicRoot: string
  repoRoot: string
  item: SyncItem
}): { files: string[] } {
  const { publicRoot, repoRoot, item } = options
  const images = item.images ?? []
  if (!images.length) return { files: [] }
  if (SYNC_TARGETS[item.target].private) throw new Error('私密随笔暂不支持图片，请改用技术或笔记分类')
  if (images.length > LIMITS.maxImagesPerItem) throw new Error(`一条笔记最多 ${LIMITS.maxImagesPerItem} 张图片`)

  const root = path.resolve(publicRoot)
  const dir = path.resolve(root, 'images', 'mobile')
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

function today(item: SyncItem): string {
  const parsed = new Date(item.updatedAt)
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
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\0/g, '')
    .trim()
}

export function renderNote(item: SyncItem): string {
  const date = today(item)
  const category = item.target === 'essay' ? '随笔' : item.target === 'tech' ? '技术栈' : '移动端'
  const tags = item.tags.filter(Boolean).slice(0, 12)
  const body = stripFrontmatter(item.content) || '（待补充）'
  return [
    '---',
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

export function writeNote({ contentRoot, privateRoot, repoRoot, item, previous }: WriteNoteOptions): WriteOutcome {
  const target = SYNC_TARGETS[item.target]
  if (!target) throw new Error(`未知的同步目标: ${item.target}`)

  const root = path.resolve(target.private ? privateRoot : contentRoot)
  const dir = path.resolve(root, target.dir)
  if (!dir.startsWith(root + path.sep)) throw new Error('目标目录越界')

  const markdown = renderNote(item)
  const nextHash = hash(markdown)
  const rel = (abs: string) => path.relative(repoRoot, abs).split(path.sep).join('/')
  const date = today(item)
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
    if (previous.hash === nextHash && fs.existsSync(candidate)) return outcome(candidate, 'unchanged', previous)
    const current = fs.existsSync(candidate) ? fs.readFileSync(candidate, 'utf8') : ''
    const currentHash = current ? hash(current) : ''
    if (current && currentHash !== previous.hash) {
      const conflict = path.join(path.dirname(candidate), `${path.basename(candidate, '.md')}.conflict-${Date.now()}.md`)
      fs.mkdirSync(path.dirname(conflict), { recursive: true })
      fs.writeFileSync(conflict, markdown, 'utf8')
      return outcome(conflict, 'conflict', { path: conflict, hash: nextHash, updatedAt: new Date().toISOString() }, '电脑上的原文已被修改，已保留两个版本（冲突副本）')
    }
    if (current && currentHash === nextHash) {
      return outcome(candidate, 'unchanged', { path: candidate, hash: nextHash, updatedAt: new Date().toISOString() })
    }
    fs.mkdirSync(path.dirname(candidate), { recursive: true })
    fs.writeFileSync(candidate, markdown, 'utf8')
    return outcome(candidate, 'updated', { path: candidate, hash: nextHash, updatedAt: new Date().toISOString() })
  }

  const exact = path.join(dir, `${base}.md`)
  if (fs.existsSync(exact)) {
    const existing = fs.readFileSync(exact, 'utf8')
    if (hash(existing) === nextHash) {
      return outcome(exact, 'unchanged', { path: exact, hash: nextHash, updatedAt: new Date().toISOString() })
    }
    const abs = uniquePath(dir, base)
    fs.writeFileSync(abs, markdown, 'utf8')
    return outcome(abs, 'created', { path: abs, hash: nextHash, updatedAt: new Date().toISOString() }, '同名文件已存在，已自动改名')
  }

  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(exact, markdown, 'utf8')
  return outcome(exact, 'created', { path: exact, hash: nextHash, updatedAt: new Date().toISOString() })
}
