import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { linkGroups } from '@/data/site-links'

export function SiteFooter() {
  return (
    <footer className="bg-[#19241e] text-[#aab7aa]">
      <div className="site-container grid gap-10 border-t border-[#354239] py-12 md:grid-cols-[1.2fr_2fr] md:py-16">
        <div>
          <Link to="/" className="inline-flex min-h-11 items-center text-xl font-extrabold tracking-[-0.055em] text-[#f2f5f1] no-underline">
            MORI<span className="text-[#b6d477]">.</span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-7 text-[#a9b6aa]">记录产品、技术与生活。<br />让公开分享和私人思考，各有边界。</p>
        </div>
        <nav className="grid grid-cols-2 gap-8 sm:grid-cols-3" aria-label="页脚相关链接">
          {linkGroups.map((group) => (
            <section key={group.title}>
              <h2 className="text-xs font-semibold tracking-[0.1em] text-[#e1e8df]">{group.title}</h2>
              <ul className="mt-4 space-y-1">
                {group.links.map((link) => (
                  <li key={link.id}>
                    {link.external ? (
                      <a className="footer-link" href={link.href} target="_blank" rel="noreferrer" title={link.description}>
                        {link.title}<ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <Link className="footer-link" to={link.href} title={link.description}>{link.title}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>
      <div className="site-container flex flex-col gap-2 border-t border-[#354239] py-6 text-xs sm:flex-row sm:items-center sm:justify-between">
        <span>© 2026 MORI. 公开分享，私人留存。</span>
        <span>缓慢记录，长期生长。</span>
      </div>
    </footer>
  )
}
