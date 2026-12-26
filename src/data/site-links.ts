import type { SiteLink } from '@/types/site-link'

const modules = import.meta.glob('../content/links/*.ts', {
  eager: true,
  import: 'default',
}) as Record<string, SiteLink>

export const siteLinks = Object.entries(modules)
  .map(([path, link]) => ({ ...link, id: path }))
  .filter((link) => !link.hidden)
  .sort((a, b) => a.group.localeCompare(b.group, 'zh-CN') || a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))

export const linkGroups = (['浏览', '主题', '关于'] as const).map((group) => ({
  title: group,
  links: siteLinks.filter((link) => link.group === group),
})).filter((group) => group.links.length > 0)
