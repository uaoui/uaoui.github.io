import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import { useMediaQuery } from '@/hooks/use-media-query'

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'small'],
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), 'className'],
    img: [...(defaultSchema.attributes?.img ?? []), 'src', 'alt', 'title', 'width', 'height'],
  },
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src ?? []), 'blob'],
  },
}

function resolveHref(href = '') {
  const path = href.split(/[?#]/)[0]
  if (/^\/(posts|notes)\//.test(path)) {
    const id = path.slice(1).replace(/\.(html?|md)$/i, '').replaceAll('/', '--')
    return `#/docs/${id}`
  }
  return href
}

export function MarkdownContent({ markdown, images = true }: { markdown: string; images?: boolean }) {
  const isDesktop = useMediaQuery('(min-width: 768px)')

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        urlTransform={(url) => url.startsWith('blob:') ? url : defaultUrlTransform(url)}
        components={{
          h1: 'h2',
          a: ({ href, children }) => {
            const external = /^(https?:)?\/\//.test(href ?? '')
            return <a href={resolveHref(href)} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>{children}</a>
          },
          img: ({ src, alt = '', title, width, height }) => {
            // 私人空间传入 images={false}：只渲染已解密替换好的 blob: URL，
            // 未就绪的原路径既不生成 <img>，也不会向服务器发起图片请求。
            const srcValue = typeof src === 'string' ? src : ''
            const canRender = isDesktop && (images || srcValue.startsWith('blob:'))
            return canRender ? (
              <span className="markdown-image">
                <img src={src} alt={alt} title={title} width={width} height={height} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
              </span>
            ) : null
          },
          table: ({ children }) => <div className="markdown-table"><table>{children}</table></div>,
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}
