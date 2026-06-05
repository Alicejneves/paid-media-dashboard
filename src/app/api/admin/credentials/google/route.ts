import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session || (session.user as any).role !== 'ADMIN')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { clientId, customerId, developerToken, oauthClientId, oauthClientSecret, refreshToken } = await req.json()

  await prisma.googleAdsConfig.upsert({
    where:  { clientId },
    create: { clientId, customerId, developerToken, oauthClientId, oauthClientSecret, refreshToken },
    update: { customerId, developerToken, oauthClientId, oauthClientSecret, refreshToken },
  })

  return NextResponse.json({ message: 'Google Ads config saved' })
}
