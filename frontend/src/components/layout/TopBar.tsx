import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { getCurrentUser, logout } from '../../api/auth'
import { useUIStore } from '../../stores/ui'
import { ChevronDown, Sparkles, Search, Zap } from 'lucide-react'

function getAccountInitial(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return '用'
  const ascii = trimmed.match(/[A-Za-z0-9]/)?.[0]
  return (ascii ?? Array.from(trimmed)[0]).toUpperCase()
}

export function TopBar({
  projectsEnabled = false,
}: {
  projectsEnabled?: boolean
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchValue, setSearchValue] = useState('')
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const setCaptureOpen = useUIStore((s) => s.setCaptureOpen)

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault()
        if (searchInputRef.current?.getClientRects().length)
          searchInputRef.current.focus()
        else navigate('/search')
      }
    }
    document.addEventListener('keydown', handleSearchShortcut)
    return () => document.removeEventListener('keydown', handleSearchShortcut)
  }, [navigate])

  const { data: currentUser } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 5 * 60_000,
  })
  const accountName =
    currentUser?.user.display_name?.trim() ||
    currentUser?.user.email ||
    '当前账号'
  const accountEmail = currentUser?.user.email
  const accountInitial = getAccountInitial(accountName)

  function openSearch() {
    const keyword = searchValue.trim()
    navigate(keyword ? `/search?q=${encodeURIComponent(keyword)}` : '/search')
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    openSearch()
  }

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    setLogoutError('')

    try {
      await logout()
      queryClient.clear()
      setAccountMenuOpen(false)
      navigate('/login', { replace: true })
    } catch {
      setLogoutError('退出失败，请稍后重试')
      setLoggingOut(false)
    }
  }

  useEffect(() => {
    if (!accountMenuOpen && !moreOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (!accountMenuRef.current?.contains(event.target as Node))
        setAccountMenuOpen(false)
      if (!moreRef.current?.contains(event.target as Node)) setMoreOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (moreOpen) moreRef.current?.querySelector('button')?.focus()
        setMoreOpen(false)
        setAccountMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [accountMenuOpen, moreOpen])

  const primary = [
    ['/', '工作台'],
    ['/tasks', '任务'],
    ...(projectsEnabled ? [['/projects', '项目']] : []),
    ['/calendar', '日历'],
    ['/notes', '笔记'],
  ]
  const secondary = [
    ['/inbox', '收件箱'],
    ['/search', '搜索'],
    ['/summary', '每日总结'],
    ...(currentUser?.user.role === 'admin'
      ? [['/admin/users', '账号管理']]
      : []),
  ]
  function navigationLink([to, title]: string[]) {
    return (
      <NavLink
        key={to}
        to={to}
        end={to === '/'}
        onClick={() => {
          if (pathname === to) void queryClient.invalidateQueries()
          setMoreOpen(false)
        }}
      >
        {title}
      </NavLink>
    )
  }
  return (
    <header className="folio-bar">
      <Link to="/" aria-label="FlowSpace 首页" className="folio-brand">
        <Sparkles aria-hidden="true" />
        FlowSpace
      </Link>
      <nav aria-label="主导航">
        {primary.map(navigationLink)}
        <div
          ref={moreRef}
          className="folio-more"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setMoreOpen(false)
          }}
        >
          <button
            type="button"
            className={
              secondary.some(([path]) => path === pathname) ? 'active' : ''
            }
            aria-controls="more-links"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            更多 <ChevronDown size={17} />
          </button>
          {moreOpen && (
            <div id="more-links">{secondary.map(navigationLink)}</div>
          )}
        </div>
      </nav>
      <div className="folio-actions">
        <form
          className="folio-search"
          role="search"
          onSubmit={handleSearchSubmit}
        >
          <Search aria-hidden="true" />
          <input
            ref={searchInputRef}
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                openSearch()
              }
            }}
            placeholder="搜索笔记、任务、日程..."
            aria-label="搜索笔记、任务、日程"
          />
          <kbd>⌘K</kbd>
        </form>
        <button
          type="button"
          className="mobile-search-button"
          aria-label="打开搜索"
          onClick={() => navigate('/search')}
        >
          <Search aria-hidden="true" />
        </button>
        <button
          onClick={() => setCaptureOpen(true)}
          className="folio-capture"
          aria-label="快速捕获"
          title="快速捕获"
        >
          <Zap aria-hidden="true" />
        </button>
        <div className="account-menu-wrap" ref={accountMenuRef}>
          <button
            className="avatar-button"
            type="button"
            aria-label="打开账号菜单"
            aria-haspopup="menu"
            aria-expanded={accountMenuOpen}
            aria-controls="account-menu"
            onClick={() => {
              setLogoutError('')
              setAccountMenuOpen((open) => !open)
            }}
          >
            {currentUser?.avatar_url ? (
              <img src={currentUser.avatar_url} alt="" />
            ) : (
              accountInitial
            )}
          </button>
          {accountMenuOpen && (
            <div
              className="account-menu"
              id="account-menu"
              role="menu"
              aria-label="账号菜单"
            >
              <div className="account-menu-header">
                <span>当前账号</span>
                <strong>{accountName}</strong>
                {accountEmail && accountEmail !== accountName && (
                  <em>{accountEmail}</em>
                )}
                {currentUser?.must_change_password && (
                  <small>需要修改密码</small>
                )}
              </div>
              <button
                className="account-menu-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountMenuOpen(false)
                  navigate('/settings')
                }}
              >
                用户设置
              </button>
              <button
                className="account-menu-item is-danger"
                type="button"
                role="menuitem"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                {loggingOut ? '退出中...' : '退出登录'}
              </button>
              {logoutError && (
                <p className="account-menu-error" role="alert">
                  {logoutError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
