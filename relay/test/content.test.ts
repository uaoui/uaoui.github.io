import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderNote, updateDocumentTags, writeImages, writeNote } from '../src/content'
import type { SyncItem } from '../../src/lib/sync-protocol'

const item = (overrides: Partial<SyncItem> = {}): SyncItem => ({
  id: 'item-1',
  title: '雨天的测试笔记',
  content: '## 小标题\n\n这是正文。',
  tags: ['test', 'mobile'],
  target: 'note',
  createdAt: '2026-11-23T10:00:00.000Z',
  updatedAt: '2026-11-23T10:00:00.000Z',
  ...overrides,
})

let root = ''
let contentRoot = ''
let privateRoot = ''
let publicRoot = ''

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'mori-relay-content-'))
  contentRoot = path.join(root, 'content')
  privateRoot = path.join(root, 'private-sync')
  publicRoot = path.join(root, 'public')
  fs.mkdirSync(contentRoot, { recursive: true })
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

describe('renderNote', () => {
  it('builds valid frontmatter and keeps the body', () => {
    const markdown = renderNote(item())
    expect(markdown.startsWith('---\n')).toBe(true)
    expect(markdown).toContain('documentId: "item-1"')
    expect(markdown).toContain('title: "雨天的测试笔记"')
    expect(markdown).toContain('category: "移动端"')
    expect(markdown).toContain('tags: ["test","mobile"]')
    expect(markdown).toContain('这是正文。')
  })

  it('strips a frontmatter block sent by the client', () => {
    const markdown = renderNote(item({ content: '---\ntitle: x\n---\n\n正文' }))
    expect(markdown.match(/^---$/gm)?.length).toBe(2)
    expect(markdown).toContain('正文')
  })
})

describe('writeNote', () => {
  it('creates a public note under the configured target', () => {
    const outcome = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    expect(outcome.status).toBe('created')
    expect(outcome.isPublic).toBe(true)
    expect(outcome.absPath).toContain(path.join('notes', '移动端'))
    expect(fs.existsSync(outcome.absPath)).toBe(true)
  })

  it('keeps essay notes in the local-only private inbox', () => {
    const outcome = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item({ target: 'essay' }) })
    expect(outcome.isPublic).toBe(false)
    expect(outcome.absPath.startsWith(privateRoot)).toBe(true)
    expect(outcome.absPath.startsWith(contentRoot)).toBe(false)
  })

  it('returns unchanged when the same content is synced again', () => {
    const first = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    const second = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item(), previous: first.record })
    expect(second.status).toBe('unchanged')
    expect(second.absPath).toBe(first.absPath)
  })

  it('updates the file when the phone edits its own note', () => {
    const first = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    const second = writeNote({
      contentRoot,
      privateRoot,
      repoRoot: root,
      item: item({ content: '新的内容', updatedAt: '2026-11-24T10:00:00.000Z' }),
      previous: first.record,
    })
    expect(second.status).toBe('updated')
    expect(fs.readFileSync(first.absPath, 'utf8')).toContain('新的内容')
  })

  it('preserves Web-managed tags when the phone syncs body edits', () => {
    const first = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    updateDocumentTags({ documentId: 'item-1', tags: ['Web 标签', '灵感'], previous: first.record, contentRoot, repoRoot: root })
    const second = writeNote({
      contentRoot,
      privateRoot,
      repoRoot: root,
      item: item({ content: '手机修改后的正文', updatedAt: '2026-11-24T10:00:00.000Z' }),
      previous: first.record,
    })
    expect(second.status).toBe('updated')
    const markdown = fs.readFileSync(first.absPath, 'utf8')
    expect(markdown).toContain('手机修改后的正文')
    expect(markdown).toContain('tags: ["Web 标签","灵感"]')
  })

  it('does not treat a Web-only tag edit as a content conflict', () => {
    const first = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    updateDocumentTags({ documentId: 'item-1', tags: ['只在电脑修改'], previous: first.record, contentRoot, repoRoot: root })
    const second = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item(), previous: first.record })
    expect(second.status).toBe('unchanged')
    expect(fs.readFileSync(first.absPath, 'utf8')).toContain('tags: ["只在电脑修改"]')
  })

  it('never overwrites a PC edit; writes a conflict copy instead', () => {
    const first = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item() })
    fs.writeFileSync(first.absPath, `${fs.readFileSync(first.absPath, 'utf8')}\n电脑上补充的内容\n`)
    const second = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item({ content: '手机版本' }), previous: first.record })
    expect(second.status).toBe('conflict')
    expect(second.absPath).toContain('.conflict-')
    expect(fs.readFileSync(first.absPath, 'utf8')).toContain('电脑上补充的内容')
  })

  it('keeps both files when a same-named note already exists', () => {
    writeNote({ contentRoot, privateRoot, repoRoot: root, item: item({ id: 'a' }) })
    const second = writeNote({ contentRoot, privateRoot, repoRoot: root, item: item({ id: 'b', content: '不同内容' }) })
    expect(second.status).toBe('created')
    expect(second.absPath).toContain('-2.md')
  })
})

describe('writeImages', () => {
  it('writes public images under public/images/mobile', () => {
    const data = Buffer.from('fake-image-bytes').toString('base64')
    const result = writeImages({ publicRoot, repoRoot: root, item: item({ images: [{ name: '20261124-test.jpg', data }] }) })
    expect(result.files).toHaveLength(1)
    expect(result.files[0]).toBe('public/images/mobile/20261124-test.jpg')
    expect(fs.existsSync(path.join(publicRoot, 'images', 'mobile', '20261124-test.jpg'))).toBe(true)
  })

  it('rejects path traversal in image names', () => {
    expect(() => writeImages({ publicRoot, repoRoot: root, item: item({ images: [{ name: '../evil.jpg', data: 'aGVsbG8=' }] }) })).toThrow(/文件名/)
  })

  it('stores private essay images locally in private-sync/images and never publishes them', () => {
    const data = Buffer.from('private').toString('base64')
    const privateItem = item({
      target: 'essay',
      content: '正文\n\n![图片](/images/mobile/private.jpg)',
      images: [{ name: 'private.jpg', data }],
    })
    const result = writeImages({ publicRoot, privateRoot, repoRoot: root, item: privateItem })
    expect(result.files).toHaveLength(1)
    expect(fs.existsSync(path.join(privateRoot, 'images', 'private.jpg'))).toBe(true)
    expect(fs.existsSync(path.join(publicRoot, 'images', 'mobile', 'private.jpg'))).toBe(false)

    const outcome = writeNote({ contentRoot, privateRoot, repoRoot: root, item: privateItem })
    expect(outcome.isPublic).toBe(false)
    const markdown = fs.readFileSync(outcome.absPath, 'utf8')
    expect(markdown).toContain('](../../images/private.jpg)')
    expect(markdown).not.toContain('/images/mobile/')
    expect(fs.existsSync(path.resolve(path.dirname(outcome.absPath), '../../images/private.jpg'))).toBe(true)
  })

  it('keeps public image refs unchanged for public notes', () => {
    const markdown = renderNote(item({ target: 'note', content: '![图](/images/mobile/a.jpg)' }))
    expect(markdown).toContain('![图](/images/mobile/a.jpg)')
  })
})
