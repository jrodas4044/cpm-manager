import type { Project, TimeUnit } from '~/types'

export function useProjects() {
  const supabase = useSupabaseClient()

  async function fetchProjects(): Promise<Project[]> {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data as Project[]
  }

  async function createProject(
    name: string,
    description?: string,
    time_unit: TimeUnit = 'days',
    start_date?: string,
  ): Promise<Project> {
    const { data, error } = await supabase
      .from('projects')
      .insert({ name, description, time_unit, start_date })
      .select()
      .single()
    if (error) throw error
    return data as Project
  }

  async function fetchProject(id: string): Promise<Project> {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single()
    if (error) throw error
    return data as Project
  }

  async function deleteProject(id: string): Promise<void> {
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) throw error
  }

  return { fetchProjects, createProject, fetchProject, deleteProject }
}
