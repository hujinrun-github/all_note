import { projectMotif } from '../../utils/projectMotif'
import { useEffect, useRef } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  CircleAlert,
  FileText,
  Layers3,
  Inbox,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  NotebookPen,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { createWorkspaceQueryParams } from '../../api/workspace'
import {
  useWorkspaceOverview,
  useProjectSummaries,
  useTaskWorkbenchFacets,
} from '../../hooks/useWorkspace'
import type {
  ProjectWithSummary,
  WorkspaceNotesSection,
} from '../../api/workspace'
import { Alert, AlertTitle } from '../ui/alert'
import { Button } from '../ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '../ui/empty'
import { PlanningLoading } from '../planning/PlanningWorkspace'

const shortcuts = [
  {
    to: '/tasks',
    title: '任务工作台',
    icon: CheckSquare,
  },
  {
    to: '/projects',
    title: '项目中心',
    icon: Layers3,
  },
  {
    to: '/notes',
    title: '笔记库',
    icon: NotebookPen,
  },
  {
    to: '/calendar',
    title: '日历安排',
    icon: CalendarDays,
  },
] as const

export function WorkspaceShortcuts() {
  return (
    <nav className="workspace-shortcuts" aria-label="工作台快捷入口">
      <div className="workspace-shortcuts-links">
        {shortcuts.map(({ to, title, icon: Icon }) => (
          <Link to={to} key={to} aria-label={title}>
            <Icon aria-hidden="true" />
            <strong>{title}</strong>
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function ProjectImage({ project }: { project: ProjectWithSummary }) {
  return (
    <span
      aria-hidden="true"
      className="project-image"
      data-motif={projectMotif(project)}
    />
  )
}

export function ProjectDirectory({
  activeID,
  collapsed,
  toggle,
}: {
  activeID?: string
  collapsed: boolean
  toggle: () => void
}) {
  const params = createWorkspaceQueryParams()
  const home = useWorkspaceOverview(params, { enabled: !activeID })
  const summaries = useProjectSummaries(params, { enabled: !!activeID })
  const counts = useTaskWorkbenchFacets(params, { enabled: !!activeID })
  const projects = activeID ? summaries : home
  const source = activeID ? counts : home
  const facets = source.isError ? undefined : source.data?.facets
  const toggleLabel = collapsed ? '展开侧边栏' : '收起侧边栏'
  return (
    <aside className="project-directory" aria-label="项目导航">
      <button
        type="button"
        className="directory-toggle"
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={toggle}
      >
        {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
      </button>
      <WorkspaceProjects
        activeID={activeID}
        projects={projects.data?.projects ?? []}
        loading={projects.isLoading}
        error={projects.isError}
      />
      <div className="directory-links">
        <Link to="/?view=today">
          <CalendarDays />
          今天 <span>{facets?.today ?? '—'}</span>
        </Link>
        <Link to="/inbox">
          <Inbox />
          收件箱 <span>{facets?.inbox ?? '—'}</span>
        </Link>
      </div>
    </aside>
  )
}

export function WorkspaceProjects({
  projects,
  loading,
  error,
  activeID,
}: {
  projects: ProjectWithSummary[]
  loading: boolean
  error: boolean
  activeID?: string
}) {
  const currentLink = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    currentLink.current?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    })
  }, [activeID, loading])
  return (
    <section className="directory-projects" aria-label="我的项目">
      <header>
        <h2 aria-label="我的项目">
          <Link to="/projects" aria-label="查看全部项目">
            我的项目
          </Link>
        </h2>
        <Link to="/projects?create=1" aria-label="新建项目" title="新建项目">
          <Plus />
        </Link>
      </header>
      {error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>项目暂时不可用，请稍后重试。</AlertTitle>
        </Alert>
      ) : loading ? (
        <PlanningLoading label="正在加载项目" />
      ) : projects.length ? (
        <ul className="workspace-project-list">
          {projects.map((project) => {
            const summary = project.summary
            const percent = summary.completion_percent
            return (
              <li key={project.id}>
                <Link
                  ref={project.id === activeID ? currentLink : null}
                  className="workspace-project-link"
                  aria-current={activeID === project.id ? 'page' : undefined}
                  to={`/projects/${encodeURIComponent(project.id)}`}
                >
                  <ProjectImage project={project} />
                  <span className="workspace-project-copy">
                    <strong>{project.name}</strong>
                    {percent !== null ? (
                      <small aria-hidden="true">
                        <CheckSquare />
                        {summary.completed_task_count} /{' '}
                        {summary.total_actionable_task_count}
                      </small>
                    ) : null}
                    <small className="sr-only">
                      {summary.total_actionable_task_count
                        ? `${summary.completed_task_count} / ${summary.total_actionable_task_count} 个任务已完成`
                        : '暂无可计入进度的任务'}
                    </small>
                    <span
                      className={
                        percent === null
                          ? 'workspace-project-progress'
                          : 'sr-only'
                      }
                    >
                      {percent !== null ? (
                        <progress
                          aria-label={`${project.name}完成进度`}
                          max={100}
                          value={percent}
                        />
                      ) : null}
                      <small>
                        {percent !== null ? (
                          `${percent}%`
                        ) : summary.has_open_ended_recurrence ? (
                          <>
                            <RefreshCw />
                            持续进行
                          </>
                        ) : summary.total_actionable_task_count === 0 ? (
                          '未开始'
                        ) : (
                          '—'
                        )}
                      </small>
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty className="workspace-overview-empty">
          <EmptyHeader>
            <EmptyTitle>让目标有个归属</EmptyTitle>
            <EmptyDescription>用项目组织工作、学习与生活。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline" size="sm">
              <Link to="/projects">创建一个项目</Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </section>
  )
}

export function RecentNotes({
  section,
  loading,
  error,
}: {
  section?: WorkspaceNotesSection
  loading: boolean
  error: boolean
}) {
  const notes = section?.items ?? []

  return (
    <Card
      className="workspace-overview-panel"
      role="region"
      aria-label="最近笔记"
    >
      <CardHeader className="workspace-panel-header">
        <CardTitle>
          <h2>
            <NotebookPen aria-hidden="true" />
            最近笔记
          </h2>
        </CardTitle>
        <Button asChild variant="ghost" size="sm">
          <Link to="/notes" aria-label="查看全部笔记">
            查看全部
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="workspace-panel-content">
        {error || section?.state === 'unavailable' ? (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>最近笔记暂时不可用，请稍后重试。</AlertTitle>
          </Alert>
        ) : loading ? (
          <PlanningLoading label="正在加载最近笔记" />
        ) : notes.length ? (
          <ul className="workspace-note-list">
            {notes.map((note) => (
              <li key={note.id}>
                <Link
                  to={`/editor/${encodeURIComponent(note.id)}`}
                  aria-label={`打开笔记${note.title || '未命名笔记'}`}
                >
                  <FileText aria-hidden="true" />
                  <span>
                    <strong>{note.title || '未命名笔记'}</strong>
                    <small>
                      <time
                        dateTime={new Date(
                          note.updated_at * 1000
                        ).toISOString()}
                      >
                        {formatNoteDate(note.updated_at)}
                      </time>
                      · 个人笔记
                    </small>
                  </span>
                  <ChevronRight aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty className="workspace-overview-empty">
            <EmptyHeader>
              <EmptyTitle>还没有笔记</EmptyTitle>
              <EmptyDescription>留住灵感，让思考继续生长。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild variant="outline" size="sm">
                <Link to="/notes">创建第一篇笔记</Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </CardContent>
    </Card>
  )
}

function formatNoteDate(timestamp: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp * 1000))
}
