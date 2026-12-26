export type DocumentCategory = string

export interface ArticleImage {
  src: string
  alt: string
  caption?: string
}

export interface ArticleSection {
  heading?: string
  paragraphs: string[]
  image?: ArticleImage
}

export interface PublicDocument {
  id: string
  title: string
  summary: string
  category: DocumentCategory
  kind: '文章' | '笔记'
  date: string
  isoDate: string
  readTime: string
  sourcePath: string
  cover?: string
  locked?: boolean
  fullPage?: boolean
  body?: string[]
  sections?: ArticleSection[]
}

export interface JournalEntry {
  id: string
  title: string
  content: string
  mood: string
  createdAt: string
  format?: 'markdown' | 'text'
}

export interface EncryptedAsset {
  mime: string
  payload: EncryptedPayload
}

export type PrivateImagesState = 'loading' | 'ready' | 'failed'

export interface EncryptedPayload {
  version: 1
  salt?: string
  iv: string
  data: string
}

export interface TimelineEvent {
  id: string
  date: string
  displayDate: string
  title: string
  category: string
  kind: '文章' | '笔记' | '节点'
  documentId?: string
}
