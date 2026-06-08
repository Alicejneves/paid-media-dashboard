/**
 * Next.js Instrumentation — runs once when the server starts.
 * Sets up the daily ad-data sync using a pure setTimeout loop (no external deps).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  const cronSecret = process.env.CRON_SECRET ?? ''
  const appUrl = process.env.NEXTAUTH_URL ?? 'http://localhost:3000'

  function msUntilNextRun(hour: number, minute = 0): number {
    const now = new Date()
    const next = new Date(now)
    next.setUTCHours(hour, minute, 0, 0)
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1)
    return next.getTime() - now.getTime()
  }

  async function runSync() {
    console.log('[sync] Starting daily ad sync:', new Date().toISOString())
    try {
      const res = await fetch(`${appUrl}/api/sync/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cron-secret': cronSecret,
        },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      console.log('[sync] Complete:', data.message)
    } catch (err) {
      console.error('[sync] Failed:', err)
    }
    // Schedule the next run in ~24h
    setTimeout(runSync, msUntilNextRun(6))
  }

  // Schedule first run at 06:00 UTC
  const delay = msUntilNextRun(6)
  setTimeout(runSync, delay)
  console.log(`[sync] Daily sync scheduled — next run in ${Math.round(delay / 3600000)}h at 06:00 UTC`)
}
