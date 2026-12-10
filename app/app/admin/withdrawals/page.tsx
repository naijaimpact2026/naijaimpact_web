import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/supabase/auth'
import { normalizeRole } from '@/lib/modushive/config'
import { fetchWithdrawalQueue } from '@/lib/actions/admin-withdrawals'
import WithdrawalsQueueClient from '@/components/app/admin/WithdrawalsQueueClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Withdrawals | Hubnovo Admin' }

export default async function AdminWithdrawalsPage() {
  const { authUser, profile } = await getCurrentUser()
  if (!authUser) redirect('/auth/login?next=/app/admin/withdrawals')
  if (!profile || normalizeRole(profile.role) !== 'admin') redirect('/app')

  const queue = await fetchWithdrawalQueue()
  return <WithdrawalsQueueClient queue={queue} />
}
