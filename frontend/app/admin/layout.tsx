import { redirect } from 'next/navigation'
import { getMe } from '@/lib/api/auth'
import { AdminShell } from '@/components/admin/AdminShell'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getMe()
  if (!user) redirect('/login')
  // Only platform superadmins may enter; everyone else lands back in the app.
  if (!user.is_superadmin) redirect('/')

  return <AdminShell user={user}>{children}</AdminShell>
}
