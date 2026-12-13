import { Suspense, useState } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router-dom'
import { useUIStore } from './stores/ui'
import { ProjectDirectory } from './components/personalWorkspace/WorkspaceOverview'
import { TopBar } from './components/layout/TopBar'
import { MobileNavigation } from './components/layout/MobileNavigation'
import { WorkspaceNotice } from './components/layout/WorkspaceNotice'
import { QuickCapture } from './components/QuickCapture'
import { useTaskDomainCapabilities } from './hooks/useTaskDomain'

const accountHeadings: Record<string, string> = {
  '/settings': '用户设置',
  '/change-password': '修改密码',
  '/admin/users': '账号管理',
}

export function App() {
  const captureOpen = useUIStore((s) => s.captureOpen)
  const location = useLocation()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const taskDomainCapability = useTaskDomainCapabilities()
  const isTaskRoute =
    location.pathname === '/' ||
    location.pathname.startsWith('/tasks') ||
    location.pathname.startsWith('/projects') ||
    location.pathname.startsWith('/calendar')
  const isV2TaskRoute =
    isTaskRoute && taskDomainCapability.data?.model_version === 'v2'
  const isRoadmapCanvasRoute =
    location.pathname.includes('/roadmap/nodes/') &&
    location.pathname.endsWith('/mind-map')

  const pageHeading = accountHeadings[location.pathname.replace(/\/$/, '')]
  const project = useMatch('/projects/:projectID')
  const withDirectory =
    isV2TaskRoute &&
    taskDomainCapability.data?.available &&
    (location.pathname === '/' || !!project)

  return (
    <div
      className={`workspace-shell planning-theme${withDirectory ? ' with-directory' : ''}${sidebarCollapsed && withDirectory ? ' directory-collapsed' : ''}`}
    >
      {!isRoadmapCanvasRoute && (
        <TopBar
          projectsEnabled={taskDomainCapability.data?.model_version === 'v2'}
        />
      )}
      {withDirectory && (
        <ProjectDirectory
          activeID={project?.params.projectID}
          collapsed={sidebarCollapsed}
          toggle={() => setSidebarCollapsed((value) => !value)}
        />
      )}
      <main
        key={location.pathname}
        className={`workspace-main ${isTaskRoute ? 'is-task-route' : ''}${isRoadmapCanvasRoute ? ' is-roadmap-canvas-route' : ''}`}
      >
        {pageHeading && <h1 className="account-heading">{pageHeading}</h1>}
        <Suspense
          fallback={
            <div className="workspace-loading" role="status">
              正在加载页面…
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <MobileNavigation />
      <WorkspaceNotice />
      {captureOpen && <QuickCapture />}
    </div>
  )
}
