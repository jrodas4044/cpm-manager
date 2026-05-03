import type { Task, TaskDependency } from '~/types'

export function useTasks() {
  const supabase = useSupabaseClient()

  async function fetchTasks(projectId: string): Promise<Task[]> {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return data as Task[]
  }

  async function fetchDependencies(projectId: string): Promise<TaskDependency[]> {
    const tasks = await fetchTasks(projectId)
    const ids = tasks.map(t => t.id)
    if (ids.length === 0) return []
    const { data, error } = await supabase
      .from('task_dependencies')
      .select('*')
      .in('task_id', ids)
    if (error) throw error
    return (data ?? []) as TaskDependency[]
  }

  async function createTask(
    task: Omit<Task, 'id' | 'created_at'>,
    dependsOn: string[] = []
  ): Promise<Task> {
    const { data, error } = await supabase
      .from('tasks')
      .insert(task)
      .select()
      .single()
    if (error) throw error
    const newTask = data as Task

    if (dependsOn.length > 0) {
      const deps = dependsOn.map(id => ({ task_id: newTask.id, depends_on_id: id }))
      const { error: depError } = await supabase.from('task_dependencies').insert(deps)
      if (depError) throw depError
    }

    return newTask
  }

  async function updateTask(
    id: string,
    updates: Partial<Omit<Task, 'id' | 'project_id' | 'created_at'>>,
    dependsOn?: string[]
  ): Promise<Task> {
    const { data, error } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error

    if (dependsOn !== undefined) {
      const { error: delError } = await supabase
        .from('task_dependencies')
        .delete()
        .eq('task_id', id)
      if (delError) throw delError

      if (dependsOn.length > 0) {
        const deps = dependsOn.map(pid => ({ task_id: id, depends_on_id: pid }))
        const { error: insError } = await supabase.from('task_dependencies').insert(deps)
        if (insError) throw insError
      }
    }

    return data as Task
  }

  async function deleteTask(id: string): Promise<void> {
    const { error } = await supabase.from('tasks').delete().eq('id', id)
    if (error) throw error
  }

  return { fetchTasks, fetchDependencies, createTask, updateTask, deleteTask }
}
