import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session || (session.user as any).role !== 'ADMIN')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { name, slug, logoText } = await req.json()
  if (!name || !slug) return NextResponse.json({ error: 'name and slug are required' }, { status: 400 })

  const client = await prisma.client.create({ data: { name, slug: slug.toLowerCase().replace(/\s+/g,'-'), logoText: logoText ?? name.slice(0,2).toUpperCase() } })
  return NextResponse.json({ message: `Client "${client.name}" created`, client })
}
