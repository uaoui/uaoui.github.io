import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const contentRoot = path.join(appRoot, 'content')
const files = []

function walk(dir, kind) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, kind)
    else if (
      entry.name.endsWith('.md')
      && !entry.name.includes('.conflict-')
      && !(kind === '文章' && entry.name === 'index.md' && dir.endsWith('posts'))
    ) files.push({ full, kind })
  }
}

function toISODate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  return String(value ?? '').match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? ''
}

function plainText(markdown) {
  return markdown
    .replace(/^\s*(?:=+|-{3,})\s*$/gm, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[#>\s*+\-|\d.]+/gm, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatDisplayDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}.${m}.${d}`
}

function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const raw = String(value).trim()
  const date = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw)
  return Number.isNaN(date.getTime()) ? null : date
}

// 编辑时间优先取 frontmatter 的 updated/lastUpdated；未提交改动取文件 mtime；已提交文件取 Git 最后提交时间。
let repoRoot = null
let dirtyPaths = new Set()
try {
  repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: appRoot, encoding: 'utf8' }).trim()
  const dirtyOutput = execFileSync('git', ['ls-files', '--modified', '--others', '--exclude-standard', '-z', '--', 'content'], {
    cwd: appRoot,
    encoding: 'utf8',
  })
  dirtyPaths = new Set(dirtyOutput.split('\0').filter(Boolean))
} catch {
  // 非 Git 环境退化为文件修改时间
}

function getEditDate(full, data) {
  const explicit = parseDate(data.updated || data.lastUpdated)
  if (explicit) return explicit
  const mtime = fs.statSync(full).mtime
  if (!repoRoot) return mtime
  const repoRel = path.relative(repoRoot, full).split(path.sep).join('/')
  if (dirtyPaths.has(repoRel)) return mtime
  try {
    const committed = execFileSync('git', ['log', '-1', '--format=%cI', '--', repoRel], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return parseDate(committed) || mtime
  } catch {
    return mtime
  }
}

function isPortraitImage(imagePath) {
  try {
    if (!imagePath.startsWith('/')) return false
    const file = path.join(appRoot, 'public', imagePath.replace(/^\/+/, ''))
    if (!fs.existsSync(file)) return false
    const buffer = fs.readFileSync(file)
    if (buffer.length > 24 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return buffer.readUInt32BE(20) > buffer.readUInt32BE(16)
    }
    if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) { offset += 1; continue }
        const marker = buffer[offset + 1]
        if (marker === 0xff) { offset += 1; continue }
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
          return buffer.readUInt16BE(offset + 5) > buffer.readUInt16BE(offset + 7)
        }
        offset += 2 + buffer.readUInt16BE(offset + 2)
      }
    }
  } catch {
    // 无法读取尺寸时按横图处理
  }
  return false
}

walk(path.join(contentRoot, 'posts'), '文章')
walk(path.join(contentRoot, 'notes'), '笔记')

const noteGroups = { '': '开始', git: 'Git', vue: 'VuePress', '移动端': '移动端' }
let skippedPrivate = 0
let skippedWithoutDate = 0
const documents = files.map(({ full, kind }) => {
  const raw = fs.readFileSync(full, 'utf8')
  const frontmatter = raw.startsWith('---') ? raw.split('---')[1] : ''
  const data = frontmatter ? YAML.parse(frontmatter) : {}
  const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  const sourcePath = path.relative(contentRoot, full).split(path.sep).join('/')
  const isoDate = toISODate(data.date)
  const editDate = getEditDate(full, data)
  if (!isoDate) {
    skippedWithoutDate += 1
    return null
  }
  const parent = path.basename(path.dirname(full))
  const category = kind === '文章' ? String(data.category || parent) : String(data.category || noteGroups[parent] || '参考')
  if (kind === '文章' && category === '随笔') {
    skippedPrivate += 1
    return null
  }

  const title = String(data.title || path.basename(full, '.md'))
  const text = plainText(body)
  const description = typeof data.description === 'string' ? data.description.trim() : ''
  const summarySource = description || text.replace(title, '').trim() || text
  const summary = summarySource.slice(0, 112) + (summarySource.length > 112 ? '…' : '')
  const firstBodyImage = body.match(/!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/)?.[1] || ''
  const previewImage = firstBodyImage || (typeof data.cover === 'string' ? data.cover : '')
  return {
    id: sourcePath.replace(/\.md$/i, '').replaceAll('/', '--'),
    title,
    summary: summary || '这篇文档暂时只有标题与少量记录。',
    category,
    kind,
    date: isoDate.replaceAll('-', '.'),
    isoDate,
    updatedAt: editDate.toISOString(),
    updatedDate: formatDisplayDate(editDate),
    readTime: `${Math.max(1, Math.round(text.replace(/\s+/g, '').length / 380))} 分钟`,
    fullPage: true,
    sourcePath,
    ...(typeof data.documentId === 'string' && data.documentId ? { documentId: data.documentId } : {}),
    ...(Array.isArray(data.tags) ? { tags: data.tags.map(String) } : {}),
    ...(typeof data.cover === 'string' && data.cover ? { cover: data.cover } : {}),
    ...(previewImage ? { previewImage } : {}),
    ...(previewImage && isPortraitImage(previewImage) ? { previewImagePortrait: true } : {}),
  }
}).filter((document) => document !== null)
  .sort((a, b) => b.isoDate.localeCompare(a.isoDate) || a.title.localeCompare(b.title, 'zh-CN'))

const output = `import type { PublicDocument } from '@/types/content'\n\n// 由 scripts/generate-content.mjs 从公开 content/ 生成；私密随笔不在此目录。\nexport const publicDocuments: PublicDocument[] = ${JSON.stringify(documents, null, 2)}\n`
fs.writeFileSync(path.join(appRoot, 'src/data/public-documents.ts'), output)
console.log(JSON.stringify({ documents: documents.length, skippedPrivate, skippedWithoutDate }, null, 2))
