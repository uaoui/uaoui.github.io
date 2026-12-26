import { writePrivateAssets } from './lib/private-assets-store.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto'
import YAML from 'yaml'

const ownerPassword = process.env.OWNER_PASSWORD
if (!ownerPassword) throw new Error('请仅在本机通过 OWNER_PASSWORD 环境变量提供主人密码；不要写入源码。')

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const sourceRoot = path.resolve(appRoot, '../reference-blog/apps/web/src')
const encryptedFile = path.join(appRoot, 'src/data/encrypted.ts')
const previousPayload = fs.existsSync(encryptedFile) ? fs.readFileSync(encryptedFile, 'utf8') : ''
const previousSalt = previousPayload.match(/"salt"\s*:\s*"([^"]+)"/)?.[1]
const salt = previousSalt ? Buffer.from(previousSalt, 'base64') : randomBytes(16)
const key = pbkdf2Sync(ownerPassword, salt, 210_000, 32, 'sha256')
const files = []
const privateImagePaths = new Set()
const publicImagePaths = new Set()

function walk(dir, kind) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, kind)
    else if (entry.name.endsWith('.md')) files.push({ full, kind })
  }
}

function findImagePaths(raw) {
  return raw.match(/\/images\/[^\s"')]+/g) ?? []
}

function toISODate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  return String(value ?? '').match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? ''
}

function encrypt(value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(value), cipher.final(), cipher.getAuthTag()])
  return { version: 1, iv: iv.toString('base64'), data: data.toString('base64') }
}

function mimeFor(filePath) {
  const extension = path.extname(filePath).toLowerCase()
  return ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' })[extension] || 'application/octet-stream'
}

walk(path.join(sourceRoot, 'posts'), '文章')
walk(path.join(sourceRoot, 'notes'), '笔记')

const noteGroups = { '': '开始', git: 'Git', vue: 'VuePress', '移动端': '移动端' }
const journal = files.flatMap(({ full, kind }) => {
  const raw = fs.readFileSync(full, 'utf8')
  const frontmatter = raw.startsWith('---') ? raw.split('---')[1] : ''
  const data = frontmatter ? YAML.parse(frontmatter) : {}
  const parent = path.basename(path.dirname(full))
  const category = kind === '文章' ? String(data.category || parent) : (noteGroups[parent] || '参考')
  if (kind !== '文章' || category !== '随笔') {
    findImagePaths(raw).forEach((imagePath) => publicImagePaths.add(imagePath))
    return []
  }
  findImagePaths(raw).forEach((imagePath) => privateImagePaths.add(imagePath))
  const isoDate = toISODate(data.date)
  if (!isoDate) return []
  const sourcePath = path.relative(sourceRoot, full).split(path.sep).join('/')
  const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
  return [{
    id: `journal-${sourcePath.replace(/\.md$/i, '').replaceAll('/', '--')}`,
    title: String(data.title || path.basename(full, '.md')),
    content: body,
    mood: '随笔',
    createdAt: isoDate.replaceAll('-', '.'),
    format: 'markdown',
    isoDate,
  }]
}).sort((a, b) => b.isoDate.localeCompare(a.isoDate)).map(({ isoDate, ...entry }) => entry)

if (journal.length !== 12) throw new Error(`预期加密 12 篇私人随笔，实际为 ${journal.length} 篇`)

const exclusivePrivateImages = [...privateImagePaths].filter((imagePath) => !publicImagePaths.has(imagePath))
const privateAssets = Object.fromEntries(exclusivePrivateImages.map((imagePath) => {
  const imageFile = path.join(sourceRoot, 'public', imagePath.replace(/^\/+/, ''))
  return [imagePath, { mime: mimeFor(imageFile), payload: encrypt(fs.readFileSync(imageFile)) }]
}))
if (exclusivePrivateImages.length !== 13) throw new Error(`预期加密 13 个私人图片文件，实际为 ${exclusivePrivateImages.length} 个`)

const ownerPayload = { version: 1, salt: salt.toString('base64'), ...encrypt(JSON.stringify(journal)) }
const ownerOutput = `import type { EncryptedPayload } from '@/types/content'\n\n// 仅含密文。主人密码由本机环境变量临时提供，不进入源码。\nexport const OWNER_JOURNAL_PAYLOAD: EncryptedPayload = ${JSON.stringify(ownerPayload, null, 2)}\n`
fs.mkdirSync(path.join(appRoot, 'public/private-assets'), { recursive: true })
fs.writeFileSync(encryptedFile, ownerOutput)
writePrivateAssets(path.join(appRoot, 'public/private-assets'), privateAssets)
console.log(JSON.stringify({ encryptedJournals: journal.length, encryptedImages: exclusivePrivateImages.length, passwordStored: false }, null, 2))
