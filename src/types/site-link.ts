export interface SiteLink {
  title: string
  description: string
  href: string
  group: '浏览' | '主题' | '关于'
  order: number
  external?: boolean
  hidden?: boolean
}
