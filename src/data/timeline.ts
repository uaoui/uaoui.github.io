import { publicDocuments } from '@/data/public-documents'
import type { TimelineEvent } from '@/types/content'

export const timelineEvents: TimelineEvent[] = publicDocuments.map((document) => ({
  id: document.id,
  date: document.isoDate,
  displayDate: document.date,
  title: document.title,
  category: document.category,
  kind: document.kind,
  documentId: document.id,
}))
