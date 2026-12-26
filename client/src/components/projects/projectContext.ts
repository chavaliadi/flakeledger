import { useOutletContext } from 'react-router'
import type { Project } from '../../api/projects'

export interface ProjectOutletContext {
  project: Project
}

export function useCurrentProject(): Project {
  return useOutletContext<ProjectOutletContext>().project
}
