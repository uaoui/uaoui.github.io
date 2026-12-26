import fs from 'node:fs'
import path from 'node:path'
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
  return {
    id: sourcePath.replace(/\.md$/i, '').replaceAll('/', '--'),
    title,
    summary: summary || '这篇文档暂时只有标题与少量记录。',
    category,
    kind,
    date: isoDate.replaceAll('-', '.'),
    isoDate,
    readTime: `${Math.max(1, Math.round(text.replace(/\s+/g, '').length / 380))} 分钟`,
    fullPage: true,
    sourcePath,
    ...(typeof data.cover === 'string' && data.cover ? { cover: data.cover } : {}),
  }
}).filter((document) => document !== null)
  .sort((a, b) => b.isoDate.localeCompare(a.isoDate) || a.title.localeCompare(b.title, 'zh-CN'))

const output = `import type { PublicDocument } from '@/types/content'\n\n// 由 scripts/generate-content.mjs 从公开 content/ 生成；私密随笔不在此目录。\nexport const publicDocuments: PublicDocument[] = ${JSON.stringify(documents, null, 2)}\n`
fs.writeFileSync(path.join(appRoot, 'src/data/public-documents.ts'), output)
console.log(JSON.stringify({ documents: documents.length, skippedPrivate, skippedWithoutDate }, null, 2))
