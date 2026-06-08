/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'prisma', 'node-cron'],
    instrumentationHook: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // node-cron is server-only — don't bundle it for the browser
      config.resolve.fallback = {
        ...config.resolve.fallback,
        path: false,
        child_process: false,
        fs: false,
        os: false,
      }
    }
    return config
  },
}

export default nextConfig
