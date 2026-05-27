export type IconKind = 'letter' | 'lucide' | 'image'

export type WorkspaceIcon = {
  icon_kind?: IconKind
  icon_name?: string | null
  image_url?: string | null
}

export type Workspace = {
  id: string
  name: string
  slug: string
  color: string
  icon: string
  icon_kind: IconKind
  icon_name: string | null
  image_url: string | null
  plan: string
  role: string
  members_count: number
  projects_count: number
  invite_code: string | null
  owner_id: string
  created_at: string
}

export type Project = {
  id: string
  name: string
  color: string
  workspace_id: string
  created_by: string
  created_at: string
}
