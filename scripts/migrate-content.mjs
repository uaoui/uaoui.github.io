import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const sourceRoot = path.resolve(appRoot, '../reference-blog/apps/web/src')
const contentRoot = path.join(appRoot, 'content')
const files = []
let privateJournalCount = 0
const privateImagePaths = new Set()
const publicImagePaths = new Set()

function findImagePaths(raw) {
  return raw.match(/\/images\/[^\s"')]+/g) ?? []
}

function walk(dir, kind) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, kind)
    else if (entry.name.endsWith('.md') && !(kind === '文章' && entry.name === 'index.md' && dir.endsWith('posts'))) {
      files.push({ full, kind })
    }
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

walk(path.join(sourceRoot, 'posts'), '文章')
walk(path.join(sourceRoot, 'notes'), '笔记')

const noteGroups = { '': '开始', git: 'Git', vue: 'VuePress', '移动端': '移动端' }
const documents = files.map(({ full, kind }) => {
  const raw = fs.readFileSync(full, 'utf8')
  const frontmatter = raw.startsWith('---') ? raw.split('---')[1] : ''
  const data = frontmatter ? YAML.parse(frontmatter) : {}
  const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  const sourcePath = path.relative(sourceRoot, full).split(path.sep).join('/')
  const isoDate = toISODate(data.date)
  if (!isoDate) return null
  const parent = path.basename(path.dirname(full))
  const category = kind === '文章'
    ? String(data.category || parent)
    : (noteGroups[parent] || '参考')
  const target = path.join(contentRoot, sourcePath)
  if (kind === '文章' && category === '随笔') {
    privateJournalCount += 1
    findImagePaths(raw).forEach((imagePath) => privateImagePaths.add(imagePath))
    if (fs.existsSync(target)) {
      const privateArchive = path.join(appRoot, '../local-private/content', sourcePath)
      fs.mkdirSync(path.dirname(privateArchive), { recursive: true })
      fs.renameSync(target, privateArchive)
    }
    return null
  }
  findImagePaths(raw).forEach((imagePath) => publicImagePaths.add(imagePath))
  const title = String(data.title || path.basename(full, '.md'))
  const text = plainText(body)
  const description = typeof data.description === 'string' ? data.description.trim() : ''
  const summarySource = description || text.replace(title, '').trim() || text
  const summary = summarySource.slice(0, 112) + (summarySource.length > 112 ? '…' : '')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(full, target)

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
}).filter((document) => document !== null).sort((a, b) => b.isoDate.localeCompare(a.isoDate) || a.title.localeCompare(b.title, 'zh-CN'))

if (documents.length !== 25) throw new Error(`预期保留 25 篇公开文档，实际为 ${documents.length} 篇`)
if (privateJournalCount !== 12) throw new Error(`预期迁移 12 篇私人随笔，实际为 ${privateJournalCount} 篇`)

const imagesSource = path.join(sourceRoot, 'public/images')
const imagesTarget = path.join(appRoot, 'public/images')
fs.mkdirSync(imagesTarget, { recursive: true })
fs.cpSync(imagesSource, imagesTarget, { recursive: true })

const exclusivePrivateImages = [...privateImagePaths].filter((imagePath) => !publicImagePaths.has(imagePath))
for (const imagePath of exclusivePrivateImages) {
  const relativePath = imagePath.replace(/^\/images\//, '')
  const publicFile = path.join(imagesTarget, relativePath)
  if (!fs.existsSync(publicFile)) continue
  const privateFile = path.join(appRoot, '../local-private/images', relativePath)
  fs.mkdirSync(path.dirname(privateFile), { recursive: true })
  fs.renameSync(publicFile, privateFile)
}

const output = `import type { PublicDocument } from '@/types/content'\n\n// 由 scripts/migrate-content.mjs 从旧站公开 Markdown 生成，不包含私人目录。\nexport const publicDocuments: PublicDocument[] = ${JSON.stringify(documents, null, 2)}\n`
fs.writeFileSync(path.join(appRoot, 'src/data/public-documents.ts'), output)

const imageCount = fs.readdirSync(imagesTarget, { recursive: true }).filter((entry) => /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(String(entry))).length
console.log(JSON.stringify({ documents: documents.length, articles: documents.filter((item) => item.kind === '文章').length, notes: documents.filter((item) => item.kind === '笔记').length, privateJournals: privateJournalCount, privateImages: exclusivePrivateImages.length, skippedWithoutDate: files.length - documents.length - privateJournalCount, imageFiles: imageCount }, null, 2))
