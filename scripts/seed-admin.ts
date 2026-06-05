/**
 * Run once to create your first admin user:
 *   npx tsx scripts/seed-admin.ts
 *
 * Set these env vars first (or pass inline):
 *   ADMIN_EMAIL   ADMIN_PASSWORD
 */

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const email    = process.env.ADMIN_EMAIL    ?? 'admin@youragency.com'
  const password = process.env.ADMIN_PASSWORD ?? 'change-me-now'

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    console.log(`User ${email} already exists`)
    return
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({
    data: { email, passwordHash, role: 'ADMIN' }
  })

  console.log(`✓ Admin user created: ${user.email}`)
  console.log('  Login at /login with your email and password')
  console.log('  Then go to /admin to add clients and configure API credentials')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
