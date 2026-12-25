export type CreativeProject = {
  id: string
  user_id: string
  title: string
  description: string | null
  project_type: string
  status: string
  settings: unknown
  created_at: string
  updated_at: string
}

export const projectFields =
  'id, user_id, title, description, project_type, status, settings, created_at, updated_at'
