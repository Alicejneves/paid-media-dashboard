/**
 * Google Ads API integration
 * Uses the google-ads-api npm package (wrapper around REST API v17)
 *
 * Required env vars (per client, stored in DB):
 *   GOOGLE_ADS_DEVELOPER_TOKEN  (your MCC developer token)
 * Per-client DB fields:
 *   customerId, developerToken, oauthClientId, oauthClientSecret, refreshToken
 */

import { GoogleAdsApi } from 'google-ads-api'
import { prisma } from './prisma'

function monthLabel(date: Date) {
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

function monthRange(monthStr: string): { start: string; end: string } {
  // "May 2025" → { start: "2025-05-01", end: "2025-05-31" }
  const d = new Date(monthStr + ' 1')
  const start = new Date(d.getFullYear(), d.getMonth(), 1)
  const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  const fmt = (dt: Date) => dt.toISOString().split('T')[0]
  return { start: fmt(start), end: fmt(end) }
}

export async function syncGoogleAds(clientId: string, month?: string) {
  const config = await prisma.googleAdsConfig.findUnique({ where: { clientId } })
  if (!config) throw new Error('Google Ads not configured for this client')

  const api = new GoogleAdsApi({
    client_id:     config.oauthClientId,
    client_secret: config.oauthClientSecret,
    developer_token: config.developerToken,
  })

  const customer = api.Customer({
    customer_id:   config.customerId,
    refresh_token: config.refreshToken,
  })

  const targetMonth = month ?? monthLabel(new Date())
  const { start, end } = monthRange(targetMonth)

  // ── Monthly summary ──────────────────────────────────────────────────────────
  const [summaryRows] = await customer.query(`
    SELECT
      metrics.cost_micros,
      metrics.impressions,
      metrics.clicks,
      metrics.ctr,
      metrics.average_cpc,
      metrics.conversions,
      metrics.cost_per_conversion,
      metrics.conversions_value
    FROM customer
    WHERE segments.date BETWEEN '${start}' AND '${end}'
  `)

  const spend  = Number(summaryRows?.metrics?.cost_micros ?? 0) / 1_000_000
  const impr   = Number(summaryRows?.metrics?.impressions ?? 0)
  const clicks = Number(summaryRows?.metrics?.clicks ?? 0)
  const ctr    = Number(summaryRows?.metrics?.ctr ?? 0) * 100
  const cpc    = Number(summaryRows?.metrics?.average_cpc ?? 0) / 1_000_000
  const conv   = Number(summaryRows?.metrics?.conversions ?? 0)
  const cpa    = conv > 0 ? spend / conv : 0

  await prisma.monthlyMetrics.upsert({
    where:  { clientId_platform_month: { clientId, platform: 'GOOGLE', month: targetMonth } },
    create: { clientId, platform: 'GOOGLE', month: targetMonth, spend, impressions: impr, clicks, ctr, cpc, conversions: conv, cpa },
    update: { spend, impressions: impr, clicks, ctr, cpc, conversions: conv, cpa },
  })

  // ── Campaigns ────────────────────────────────────────────────────────────────
  const campaignRows = await customer.query(`
    SELECT
      campaign.name,
      metrics.cost_micros,
      metrics.impressions,
      metrics.clicks,
      metrics.conversions,
      metrics.cost_per_conversion
    FROM campaign
    WHERE segments.date BETWEEN '${start}' AND '${end}'
      AND campaign.status = 'ENABLED'
    ORDER BY metrics.conversions DESC
    LIMIT 20
  `)

  for (const row of campaignRows) {
    const name  = row.campaign?.name ?? 'Unknown'
    const cSpend = Number(row.metrics?.cost_micros ?? 0) / 1_000_000
    const cConv  = Number(row.metrics?.conversions ?? 0)
    const cCpa   = cConv > 0 ? cSpend / cConv : 0

    await prisma.campaign.upsert({
      where:  { clientId_platform_month_name: { clientId, platform: 'GOOGLE', month: targetMonth, name } },
      create: { clientId, platform: 'GOOGLE', month: targetMonth, name, spend: cSpend, clicks: Number(row.metrics?.clicks ?? 0), impressions: Number(row.metrics?.impressions ?? 0), conversions: cConv, cpa: cCpa },
      update: { spend: cSpend, clicks: Number(row.metrics?.clicks ?? 0), impressions: Number(row.metrics?.impressions ?? 0), conversions: cConv, cpa: cCpa },
    })
  }

  // ── Keywords ──────────────────────────────────────────────────────────────────
  const kwRows = await customer.query(`
    SELECT
      ad_group_criterion.keyword.text,
      ad_group_criterion.keyword.match_type,
      metrics.cost_micros,
      metrics.impressions,
      metrics.clicks,
      metrics.conversions
    FROM keyword_view
    WHERE segments.date BETWEEN '${start}' AND '${end}'
      AND ad_group_criterion.status = 'ENABLED'
    ORDER BY metrics.conversions DESC
    LIMIT 30
  `)

  for (const row of kwRows) {
    const kw        = row.ad_group_criterion?.keyword?.text ?? ''
    const matchType = String(row.ad_group_criterion?.keyword?.match_type ?? '')
    const kSpend    = Number(row.metrics?.cost_micros ?? 0) / 1_000_000
    const kConv     = Number(row.metrics?.conversions ?? 0)
    const kCpa      = kConv > 0 ? kSpend / kConv : 0

    if (!kw) continue
    await prisma.keyword.upsert({
      where:  { clientId_platform_month_keyword_matchType: { clientId, platform: 'GOOGLE', month: targetMonth, keyword: kw, matchType } },
      create: { clientId, platform: 'GOOGLE', month: targetMonth, keyword: kw, matchType, spend: kSpend, clicks: Number(row.metrics?.clicks ?? 0), impressions: Number(row.metrics?.impressions ?? 0), conversions: kConv, cpa: kCpa },
      update: { spend: kSpend, clicks: Number(row.metrics?.clicks ?? 0), impressions: Number(row.metrics?.impressions ?? 0), conversions: kConv, cpa: kCpa },
    })
  }

  await prisma.googleAdsConfig.update({
    where: { clientId },
    data:  { lastSyncedAt: new Date() },
  })

  return { month: targetMonth, spend, conversions: conv, campaignsUpserted: campaignRows.length, keywordsUpserted: kwRows.length }
}
