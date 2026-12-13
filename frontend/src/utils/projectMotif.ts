import type { ProjectV2 } from '../api/taskDomain'

export function projectMotif(project: ProjectV2) {
  if (project.kind === 'learning') return 'learning'
  return project.system_role === 'personal' ? 'leaf' : 'arch'
}
