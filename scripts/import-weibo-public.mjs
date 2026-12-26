import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 将指定微博提取为公开「空间说说」文档（正文 + 图片）：
// - 明文来源为旧站本地 private-src/weibo-archive.html（可用 WEIBO_ARCHIVE_HTML 覆盖）
// - 公开 Markdown 写入 content/posts/空间说说/，图片解码写入 public/images/weibo/<weiboCode>/
// - 与 import-weibo-journal.mjs 不同：公开内容本来就是明文发布，脚本不涉及主人密码
// 用法：
//   node scripts/import-weibo-public.mjs --dry-run
//   npm run import:weibo:public && npm run generate:content

const appRoot = fileURLToPath(new URL('../', import.meta.url))
const archiveFile = process.env.WEIBO_ARCHIVE_HTML
  ? path.resolve(process.env.WEIBO_ARCHIVE_HTML)
  : path.resolve(appRoot, '../blog/private-src/weibo-archive.html')
const dryRun = process.argv.includes('--dry-run')

const TARGETS = [
  { timestamp: '2026-04-25 16:22', title: '和平精英七周年嘉年华', allowMultiple: true },
  { timestamp: '2022-06-28 19:25', title: '小刀扎恐龙' },
  { timestamp: '2022-04-17 22:18', title: '这才是科学' },
  { timestamp: '2021-04-18 20:04', title: '我回来了，是为了那些回不来的人' },
  { timestamp: '2021-03-08 11:19', title: '分享图片' },
  { timestamp: '2019-07-20 21:39', title: '我心中的2017年世界第一打野' },
]

const IMAGE_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
}

function decodeText(html) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return html
    .replace(/(?:\s*<br\s*\/?>\s*)+/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
      if (code.startsWith('#')) {
        const hex = code[1] === 'x' || code[1] === 'X'
        const num = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10)
        return Number.isFinite(num) ? String.fromCodePoint(num) : match
      }
      return named[code] ?? match
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseBlock(block) {
  const textMatch = block.match(/<div class="text">([\s\S]*?)<\/div>/)
  const text = decodeText(textMatch ? textMatch[1] : '')
  const linkMatch = block.match(/href="(https:\/\/weibo\.com\/[^"]+)"/)
  const code = linkMatch ? linkMatch[1].split('/').filter(Boolean).pop() : ''
  const images = []
  const imgRegex = /<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g
  let match
  while ((match = imgRegex.exec(block))) {
    const dataMatch = match[1].match(/^data:([^;]+);base64,([\s\S]+)$/)
    if (!dataMatch) continue
    const mime = dataMatch[1].toLowerCase()
    images.push({ mime, bytes: Buffer.from(dataMatch[2], 'base64'), ext: IMAGE_EXT[mime] || '.jpg' })
  }
  return { text, code, images }
}

const html = fs.readFileSync(archiveFile, 'utf8')
const blocks = html.match(/<article\b[^>]*class="[^"]*\bpost\b[^"]*"[^>]*>[\s\S]*?<\/article>/g) ?? []
const byTime = new Map()
for (const block of blocks) {
  const timeMatch = block.match(/<time[^>]*>([^<]+)<\/time>/)
  if (!timeMatch) continue
  const ts = timeMatch[1].trim()
  if (!byTime.has(ts)) byTime.set(ts, [])
  byTime.get(ts).push(block)
}

const prepared = TARGETS.map(({ timestamp, title, allowMultiple }) => {
  const matched = byTime.get(timestamp) ?? []
  if (matched.length === 0 || (!allowMultiple && matched.length !== 1)) {
    throw new Error(`时间点 ${timestamp} 匹配到 ${matched.length} 条微博，不符合预期`)
  }
  const parsed = matched.map(parseBlock)
  const texts = [...new Set(parsed.map((item) => item.text).filter(Boolean))]
  const code = parsed[0].code || timestamp.replace(/\D/g, '')
  const images = []
  const seenImageHashes = new Set()
  for (const item of parsed) {
    for (const img of item.images) {
      const signature = img.bytes.toString('base64')
      if (seenImageHashes.has(signature)) continue
      seenImageHashes.add(signature)
      images.push(img)
    }
  }

  const date = timestamp.slice(0, 10)
  const fileName = `${date}-${code}.md`
  const imageDirName = `weibo/${code}`
  const bodyImages = images.map((img, index) => {
    const publicRel = `/images/${imageDirName}/${String(index + 1).padStart(2, '0')}${img.ext}`
    return { publicRel, mime: img.mime, bytes: img.bytes }
  })

  const bodyParts = [...texts]
  if (bodyImages.length) {
    bodyParts.push(bodyImages.map((img) => `![微博配图](${img.publicRel})`).join('\n\n'))
  }

  const frontmatter = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `date: ${JSON.stringify(timestamp)}`,
    'category: "空间说说"',
    'tags: ["空间说说"]',
    '---',
  ].join('\n')

  return {
    timestamp,
    fileName,
    title,
    imagesCount: bodyImages.length,
    textsCount: texts.length,
    body: `${frontmatter}\n\n${bodyParts.join('\n\n')}\n`,
    images: bodyImages,
  }
})

if (dryRun) {
  console.log(JSON.stringify({
    dryRun: true,
    count: prepared.length,
    items: prepared.map(({ timestamp, fileName, title, imagesCount, textsCount }) => ({
      timestamp, fileName, title, imagesCount, textsCount,
    })),
  }, null, 2))
  process.exit(0)
}

const postDir = path.join(appRoot, 'content/posts/空间说说')
fs.mkdirSync(postDir, { recursive: true })
for (const item of prepared) {
  fs.writeFileSync(path.join(postDir, item.fileName), item.body, 'utf8')
  for (const img of item.images) {
    const rel = img.publicRel.replace(/^\/+/, '')
    const out = path.join(appRoot, 'public', rel)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, img.bytes)
  }
}

console.log(JSON.stringify({
  ok: true,
  writtenPosts: prepared.length,
  writtenImages: prepared.reduce((sum, item) => sum + item.images.length, 0),
  files: prepared.map((item) => item.fileName),
}, null, 2))
