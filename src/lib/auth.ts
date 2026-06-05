import { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma'

export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email:    { label: 'Email',    type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
          include: { client: true },
        })
        if (!user) return null
        const valid = await bcrypt.compare(credentials.password, user.passwordHash)
        if (!valid) return null
        return {
          id:       user.id,
          email:    user.email,
          role:     user.role,
          clientId: user.clientId ?? undefined,
          clientSlug: user.client?.slug ?? undefined,
          clientName: user.client?.name ?? undefined,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role      = (user as any).role
        token.clientId  = (user as any).clientId
        token.clientSlug = (user as any).clientSlug
        token.clientName = (user as any).clientName
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id         = token.sub
        ;(session.user as any).role      = token.role
        ;(session.user as any).clientId  = token.clientId
        ;(session.user as any).clientSlug = token.clientSlug
        ;(session.user as any).clientName = token.clientName
      }
      return session
    },
  },
}
