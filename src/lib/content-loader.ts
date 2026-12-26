import type { PublicDocument } from '@/types/content'

const markdownModules = import.meta.glob('../../content/**/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>

const markdownCache = new Map<string, Promise<string>>()
const searchTextCache = new Map<string, Promise<string>>()

export function markdownToPlainText(markdown: string) {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[#>\s*+\-|]+/gm, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function loadDocumentMarkdown(document: PublicDocument) {
  if (document.locked) return Promise.reject(new Error('加密文档不提供公开正文'))
  const cached = markdownCache.get(document.id)
  if (cached) return cached

  const key = `../../content/${document.sourcePath}`
  const load = markdownModules[key]
  if (!load) return Promise.reject(new Error(`找不到文档：${document.sourcePath}`))

  const request = load().then((raw) => raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ''))
  markdownCache.set(document.id, request)
  return request
}

export function loadDocumentSearchText(document: PublicDocument) {
  const cached = searchTextCache.get(document.id)
  if (cached) return cached
  const request = loadDocumentMarkdown(document).then(markdownToPlainText)
  searchTextCache.set(document.id, request)
  return request
}
