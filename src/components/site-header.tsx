import { useState, type MouseEvent } from 'react'
import { KeyRound, Search, Smartphone } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArticleSearch } from '@/components/article-search'

interface SiteHeaderProps {
  isOwner?: boolean
  onOwnerEntry: () => void
  onOpenPrivate?: () => void
}

export function SiteHeader({ isOwner = false, onOwnerEntry, onOpenPrivate }: SiteHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  function goHome() {
    if (location.pathname !== '/' || location.search) navigate('/')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  function handleSurfaceClick(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest('a,button')) return
    goHome()
  }

  return (
    <>
      <header
        className="sticky top-0 z-30 cursor-pointer border-b border-[#17211c]/8 bg-[#f8faf7]/92 backdrop-blur-xl"
        onClick={handleSurfaceClick}
        title="返回首页顶部"
      >
        <div className="site-container flex h-[72px] items-center justify-between gap-4">
          <Link to="/" className="brand-link" aria-label="MORI 首页" onClick={(event) => { event.preventDefault(); goHome() }}>
            MORI<span className="text-[#77933f]">.</span>
          </Link>
          <div className="flex items-center gap-2" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="icon-button" onClick={() => setSearchOpen(true)} aria-label="搜索文章" title="搜索文章">
              <Search size={17} aria-hidden="true" />
            </button>
            <Link
              to="/sync"
              className="icon-button"
              aria-label="手机同步"
              title="手机同步"
            >
              <Smartphone size={17} aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="icon-button relative"
              onClick={isOwner && onOpenPrivate ? onOpenPrivate : onOwnerEntry}
              aria-label={isOwner ? '进入私人随笔' : '主人入口'}
              title={isOwner ? '进入私人随笔' : '主人入口'}
            >
              <KeyRound size={17} aria-hidden="true" />
              {isOwner && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#71952f]" aria-label="主人已验证" />}
            </button>
          </div>
        </div>
      </header>
      <ArticleSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
