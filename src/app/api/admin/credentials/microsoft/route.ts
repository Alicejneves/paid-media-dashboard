import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session || (session.user as any).role !== 'ADMIN')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { clientId, customerId, accountId, oauthClientId, oauthClientSecret, refreshToken, tenantId, developerToken } = await req.json()

  await prisma.microsoftAdsConfig.upsert({
    where:  { clientId },
    create: { clientId, customerId, accountId, oauthClientId, oauthClientSecret, refreshToken, tenantId: tenantId ?? 'common', developerToken },
    update: { customerId, accountId, oauthClientId, oauthClientSecret, refreshToken, tenantId: tenantId ?? 'common', developerToken },
  })

  return NextResponse.json({ message: 'Microsoft Ads config saved' })
}
