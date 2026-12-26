import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import Home from './pages/Home'
import TimelinePage from './pages/TimelinePage'

const DocumentPage = lazy(() => import('./pages/DocumentPage'))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'))
const SyncPage = lazy(() => import('./pages/SyncPage'))

function RouteScrollReset() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <RouteScrollReset />
      <Suspense fallback={<div className="flex min-h-[100dvh] items-center justify-center bg-[#f8faf7] text-[#647068]" role="status">正在打开文档…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/docs/:id" element={<DocumentPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/sync" element={<SyncPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
