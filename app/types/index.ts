export interface Project {
  id: string
  name: string
  description?: string
  created_at: string
}

export interface Task {
  id: string
  project_id: string
  name: string
  duration: number
  assignee?: string
  start_date?: string
  status: 'pending' | 'in_progress' | 'completed'
  created_at: string
}

export interface TaskDependency {
  id: string
  task_id: string
  depends_on_id: string
}

export interface CpmTask extends Task {
  es: number
  ef: number
  ls: number
  lf: number
  slack: number
  isCritical: boolean
}

export interface CpmResult {
  tasks: CpmTask[]
  criticalPath: string[]
  totalDuration: number
}
