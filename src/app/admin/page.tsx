import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { AdminClient } from './AdminClient'

export default async function AdminPage() {
  const session = await getServerSession(authOptions)
  if (!session || (session.user as any).role !== 'ADMIN') redirect('/dashboard')

  const [clients, users] = await Promise.all([
    prisma.client.findMany({
      include: { googleAdsConfig: true, microsoftAdsConfig: true, users: true },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({ orderBy: { email: 'asc' } }),
  ])

  return <AdminClient clients={JSON.parse(JSON.stringify(clients))} users={JSON.parse(JSON.stringify(users))} />
}
