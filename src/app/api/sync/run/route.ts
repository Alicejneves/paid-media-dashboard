import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { syncGoogleAds } from '@/lib/google-ads'
import { syncMicrosoftAds } from '@/lib/microsoft-ads'

// POST /api/sync/run  — trigger a sync for the current user's client (or all clients for admin)
// Also accepts a cron secret header for Railway scheduled syncs
export async function POST(request: Request) {
  // Allow Railway cron calls via secret header
  const cronSecret = request.headers.get('x-cron-secret')
  const isScheduled = cronSecret && cronSecret === process.env.CRON_SECRET

  if (!isScheduled) {
    const session = await getServerSession(authOptions)
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const { clientId: requestedClientId, month } = body as { clientId?: string; month?: string }

  // Determine which clients to sync
  const clientIds: string[] = []

  if (isScheduled || (await getServerSession(authOptions) as any)?.user?.role === 'ADMIN') {
    if (requestedClientId) {
      clientIds.push(requestedClientId)
    } else {
      const allClients = await prisma.client.findMany({ select: { id: true } })
      clientIds.push(...allClients.map(c => c.id))
    }
  } else {
    const session = await getServerSession(authOptions)
    const clientId = (session?.user as any)?.clientId
    if (clientId) clientIds.push(clientId)
  }

  const results: Record<string, any> = {}

  for (const cid of clientIds) {
    results[cid] = { google: null, microsoft: null, errors: [] }

    const [googleConfig, microsoftConfig] = await Promise.all([
      prisma.googleAdsConfig.findUnique({ where: { clientId: cid } }),
      prisma.microsoftAdsConfig.findUnique({ where: { clientId: cid } }),
    ])

    if (googleConfig) {
      try {
        results[cid].google = await syncGoogleAds(cid, month)
      } catch (e: any) {
        results[cid].errors.push(`Google Ads: ${e.message}`)
      }
    }

    if (microsoftConfig) {
      try {
        results[cid].microsoft = await syncMicrosoftAds(cid, month)
      } catch (e: any) {
        results[cid].errors.push(`Microsoft Ads: ${e.message}`)
      }
    }
  }

  const totalErrors = Object.values(results).flatMap((r: any) => r.errors)
  const message = totalErrors.length
    ? `Sync completed with ${totalErrors.length} error(s): ${totalErrors.join('; ')}`
    : `Sync complete for ${clientIds.length} client(s)`

  return NextResponse.json({ message, results })
}
