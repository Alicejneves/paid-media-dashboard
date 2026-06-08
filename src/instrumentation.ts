/**
 * Next.js Instrumentation — runs once when the server starts.
 * Sets up the daily ad-data sync cron job.
 */
export async function register() {
  // Only run in Node.js (not Edge runtime) and only on the server
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  const { default: cron } = await import('node-cron')
  const cronSecret = process.env.CRON_SECRET
  const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'

  // Run every day at 06:00 UTC
  cron.schedule('0 6 * * *', async () => {
    console.log('[cron] Starting daily ad sync:', new Date().toISOString())
    try {
      const res = await fetch(`${appUrl}/api/sync/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cron-secret': cronSecret ?? '',
        },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      console.log('[cron] Sync complete:', data.message)
    } catch (err) {
      console.error('[cron] Sync failed:', err)
    }
  }, { timezone: 'UTC' })

  console.log('[cron] Daily sync scheduled at 06:00 UTC')
}
