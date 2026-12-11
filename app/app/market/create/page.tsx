import { getCurrentUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { fetchMarketCategories } from '@/lib/actions/marketplace'
import CreateListingForm from '@/components/app/market/CreateListingForm'

export const dynamic = 'force-dynamic'

export default async function CreateListingPage({ searchParams }: { searchParams: Promise<{ type?: string }> })
{
    const { authUser } = await getCurrentUser()
    if (!authUser) redirect('/auth/login')

    const [categories, { type }] = await Promise.all([fetchMarketCategories(), searchParams])

    return <CreateListingForm categories={categories} initialType={type === 'service' ? 'service' : undefined} />
}
