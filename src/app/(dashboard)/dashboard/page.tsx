import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { DashboardClient } from '@/components/dashboard/DashboardClient'

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')

  const user = session.user as any
  const clientId = user.clientId

  if (!clientId && user.role !== 'ADMIN') redirect('/login')

  // For ADMIN: show first client. For CLIENT: show their client.
  const client = clientId
    ? await prisma.client.findUnique({ where: { id: clientId } })
    : await prisma.client.findFirst({ orderBy: { createdAt: 'asc' } })

  if (!client) {
    return (
      <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh' }}>
        <div style={{ textAlign:'center', color:'#888', fontSize:14 }}>
          No client configured yet.<br/>
          <a href="/admin" style={{ color:'var(--gold)' }}>Set up a client →</a>
        </div>
      </div>
    )
  }

  // Fetch all months for this client
  const [metrics, campaigns, keywords, leads, notes, allClients] = await Promise.all([
    prisma.monthlyMetrics.findMany({
      where: { clientId: client.id },
      orderBy: { month: 'desc' },
    }),
    prisma.campaign.findMany({
      where: { clientId: client.id },
      orderBy: { month: 'desc' },
    }),
    prisma.keyword.findMany({
      where: { clientId: client.id },
      orderBy: { month: 'desc' },
    }),
    prisma.lead.findMany({
      where: { clientId: client.id },
      orderBy: { month: 'desc' },
    }),
    prisma.note.findMany({
      where: { clientId: client.id },
    }),
    user.role === 'ADMIN'
      ? prisma.client.findMany({ orderBy: { name: 'asc' } })
      : Promise.resolve([]),
  ])

  return (
    <DashboardClient
      client={client}
      metrics={JSON.parse(JSON.stringify(metrics))}
      campaigns={JSON.parse(JSON.stringify(campaigns))}
      keywords={JSON.parse(JSON.stringify(keywords))}
      leads={JSON.parse(JSON.stringify(leads))}
      notes={JSON.parse(JSON.stringify(notes))}
      allClients={JSON.parse(JSON.stringify(allClients))}
      isAdmin={user.role === 'ADMIN'}
    />
  )
}
