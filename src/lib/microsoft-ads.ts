/**
 * Microsoft Advertising (Bing Ads) API integration
 * Uses the Bing Ads REST API (v13) with OAuth2
 *
 * Per-client DB fields:
 *   customerId, accountId, oauthClientId, oauthClientSecret, refreshToken,
 *   tenantId, developerToken
 *
 * Docs: https://learn.microsoft.com/en-us/advertising/guides/
 */

import { prisma } from './prisma'

const TOKEN_URL = (tenantId: string) =>
  `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`

const REPORTING_URL = 'https://reporting.api.bingads.microsoft.com/Api/Advertiser/Reporting/V13/ReportingService.svc/json'

// ─── Token refresh ────────────────────────────────────────────────────────────
async function getAccessToken(config: {
  oauthClientId: string; oauthClientSecret: string
  refreshToken: string; tenantId: string
}): Promise<string> {
  const body = new URLSearchParams({
    client_id:     config.oauthClientId,
    client_secret: config.oauthClientSecret,
    refresh_token: config.refreshToken,
    grant_type:    'refresh_token',
    scope:         'https://ads.microsoft.com/msads.manage offline_access',
  })

  const res = await fetch(TOKEN_URL(config.tenantId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Microsoft Ads token refresh failed: ${text}`)
  }

  const data = await res.json()
  return data.access_token
}

// ─── Helper: call Reporting API ───────────────────────────────────────────────
async function reportingRequest(
  accessToken: string,
  developerToken: string,
  customerId: string,
  accountId: string,
  body: object
) {
  const res = await fetch(REPORTING_URL, {
    method: 'POST',
    headers: {
      'Content-Type':    'application/json',
      'Authorization':   `Bearer ${accessToken}`,
      'DeveloperToken':  developerToken,
      'CustomerId':      customerId,
      'CustomerAccountId': accountId,
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Microsoft Ads API error: ${text}`)
  }

  return res.json()
}

function monthLabel(date: Date) {
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

function monthRange(monthStr: string) {
  const d = new Date(monthStr + ' 1')
  const start = new Date(d.getFullYear(), d.getMonth(), 1)
  const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  const fmt = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end) }
}

// ─── Main sync ────────────────────────────────────────────────────────────────
export async function syncMicrosoftAds(clientId: string, month?: string) {
  const config = await prisma.microsoftAdsConfig.findUnique({ where: { clientId } })
  if (!config) throw new Error('Microsoft Ads not configured for this client')

  const accessToken = await getAccessToken(config)
  const targetMonth = month ?? monthLabel(new Date())
  const { start, end } = monthRange(targetMonth)

  const dateRange = {
    CustomDateRangeStart: { Day: start.split('-')[2], Month: start.split('-')[1], Year: start.split('-')[0] },
    CustomDateRangeEnd:   { Day: end.split('-')[2],   Month: end.split('-')[1],   Year: end.split('-')[0] },
  }

  // ── Account-level summary ────────────────────────────────────────────────────
  const summaryPayload = {
    ReportRequest: {
      '__type': 'AccountPerformanceReportRequest!https://reporting.api.bingads.microsoft.com/Api/Advertiser/Reporting/V13',
      ReportName: 'Monthly Summary',
      Format: 'Tsv',
      ReturnOnlyCompleteData: false,
      Aggregation: 'Summary',
      Time: { CustomDateRangeStart: dateRange.CustomDateRangeStart, CustomDateRangeEnd: dateRange.CustomDateRangeEnd, PredefinedTime: null },
      Filter: null,
      Columns: ['AccountId', 'Spend', 'Impressions', 'Clicks', 'Ctr', 'AverageCpc', 'Conversions', 'CostPerConversion'],
      Scope: { AccountIds: [config.accountId] },
    }
  }

  // Microsoft's reporting is async (submit → poll → download). For simplicity,
  // we use the synchronous inline report endpoint available for smaller date ranges.
  // For large accounts, you'd poll ReportRequestId; the pattern is identical.
  const summaryResp = await reportingRequest(
    accessToken, config.developerToken, config.customerId, config.accountId, summaryPayload
  )

  // Parse TSV response lines (skip header rows starting with "Report Name" / "Version" etc.)
  function parseTsv(tsv: string) {
    const lines = tsv.split('\n').filter(Boolean)
    const headerIdx = lines.findIndex(l => !l.startsWith('"Report') && !l.startsWith('"Version') && !l.startsWith('"Format'))
    if (headerIdx < 0) return { headers: [], rows: [] }
    const headers = lines[headerIdx].split('\t').map(h => h.replace(/"/g, '').trim())
    const rows = lines.slice(headerIdx + 1)
      .filter(l => !l.startsWith('"©') && !l.startsWith('"Total'))
      .map(l => {
        const cols = l.split('\t').map(c => c.replace(/"/g, '').trim())
        return Object.fromEntries(headers.map((h, i) => [h, cols[i] ?? '']))
      })
    return { headers, rows }
  }

  const summaryData = summaryResp.ReportDownloadUrl
    ? parseTsv(await (await fetch(summaryResp.ReportDownloadUrl)).text())
    : { rows: [] }

  let spend = 0, impr = 0, clicks = 0, ctr = 0, cpc = 0, conv = 0
  for (const row of summaryData.rows) {
    spend  += parseFloat(row['Spend'] ?? '0') || 0
    impr   += parseFloat(row['Impressions'] ?? '0') || 0
    clicks += parseFloat(row['Clicks'] ?? '0') || 0
    conv   += parseFloat(row['Conversions'] ?? '0') || 0
  }
  ctr = clicks > 0 && impr > 0 ? (clicks / impr) * 100 : 0
  cpc = clicks > 0 ? spend / clicks : 0
  const cpa = conv > 0 ? spend / conv : 0

  await prisma.monthlyMetrics.upsert({
    where:  { clientId_platform_month: { clientId, platform: 'MICROSOFT', month: targetMonth } },
    create: { clientId, platform: 'MICROSOFT', month: targetMonth, spend, impressions: impr, clicks, ctr, cpc, conversions: conv, cpa },
    update: { spend, impressions: impr, clicks, ctr, cpc, conversions: conv, cpa },
  })

  // ── Campaign report ───────────────────────────────────────────────────────────
  const campPayload = {
    ReportRequest: {
      '__type': 'CampaignPerformanceReportRequest!https://reporting.api.bingads.microsoft.com/Api/Advertiser/Reporting/V13',
      ReportName: 'Campaign Report',
      Format: 'Tsv',
      ReturnOnlyCompleteData: false,
      Aggregation: 'Summary',
      Time: { CustomDateRangeStart: dateRange.CustomDateRangeStart, CustomDateRangeEnd: dateRange.CustomDateRangeEnd, PredefinedTime: null },
      Filter: { Status: 'Active' },
      Columns: ['CampaignName', 'Spend', 'Impressions', 'Clicks', 'Conversions', 'CostPerConversion'],
      Scope: { AccountIds: [config.accountId] },
    }
  }
  const campResp = await reportingRequest(accessToken, config.developerToken, config.customerId, config.accountId, campPayload)
  const campData = campResp.ReportDownloadUrl
    ? parseTsv(await (await fetch(campResp.ReportDownloadUrl)).text())
    : { rows: [] }

  for (const row of campData.rows) {
    const name   = row['CampaignName'] ?? 'Unknown'
    const cSpend = parseFloat(row['Spend'] ?? '0') || 0
    const cConv  = parseFloat(row['Conversions'] ?? '0') || 0
    const cCpa   = cConv > 0 ? cSpend / cConv : 0

    await prisma.campaign.upsert({
      where:  { clientId_platform_month_name: { clientId, platform: 'MICROSOFT', month: targetMonth, name } },
      create: { clientId, platform: 'MICROSOFT', month: targetMonth, name, spend: cSpend, clicks: parseFloat(row['Clicks'] ?? '0') || 0, impressions: parseFloat(row['Impressions'] ?? '0') || 0, conversions: cConv, cpa: cCpa },
      update: { spend: cSpend, clicks: parseFloat(row['Clicks'] ?? '0') || 0, impressions: parseFloat(row['Impressions'] ?? '0') || 0, conversions: cConv, cpa: cCpa },
    })
  }

  // ── Keyword report ────────────────────────────────────────────────────────────
  const kwPayload = {
    ReportRequest: {
      '__type': 'KeywordPerformanceReportRequest!https://reporting.api.bingads.microsoft.com/Api/Advertiser/Reporting/V13',
      ReportName: 'Keyword Report',
      Format: 'Tsv',
      ReturnOnlyCompleteData: false,
      Aggregation: 'Summary',
      Time: { CustomDateRangeStart: dateRange.CustomDateRangeStart, CustomDateRangeEnd: dateRange.CustomDateRangeEnd, PredefinedTime: null },
      Filter: { Status: 'Active' },
      Columns: ['Keyword', 'MatchType', 'Spend', 'Impressions', 'Clicks', 'Conversions'],
      Scope: { AccountIds: [config.accountId] },
      Sort: [{ SortColumn: 'Conversions', SortOrder: 'Descending' }],
      MaxRows: 30,
    }
  }
  const kwResp = await reportingRequest(accessToken, config.developerToken, config.customerId, config.accountId, kwPayload)
  const kwData = kwResp.ReportDownloadUrl
    ? parseTsv(await (await fetch(kwResp.ReportDownloadUrl)).text())
    : { rows: [] }

  for (const row of kwData.rows) {
    const kw        = row['Keyword'] ?? ''
    const matchType = row['MatchType'] ?? ''
    const kSpend    = parseFloat(row['Spend'] ?? '0') || 0
    const kConv     = parseFloat(row['Conversions'] ?? '0') || 0
    const kCpa      = kConv > 0 ? kSpend / kConv : 0

    if (!kw) continue
    await prisma.keyword.upsert({
      where:  { clientId_platform_month_keyword_matchType: { clientId, platform: 'MICROSOFT', month: targetMonth, keyword: kw, matchType } },
      create: { clientId, platform: 'MICROSOFT', month: targetMonth, keyword: kw, matchType, spend: kSpend, clicks: parseFloat(row['Clicks'] ?? '0') || 0, impressions: parseFloat(row['Impressions'] ?? '0') || 0, conversions: kConv, cpa: kCpa },
      update: { spend: kSpend, clicks: parseFloat(row['Clicks'] ?? '0') || 0, impressions: parseFloat(row['Impressions'] ?? '0') || 0, conversions: kConv, cpa: kCpa },
    })
  }

  await prisma.microsoftAdsConfig.update({
    where: { clientId },
    data:  { lastSyncedAt: new Date() },
  })

  return { month: targetMonth, spend, conversions: conv, campaignsUpserted: campData.rows.length, keywordsUpserted: kwData.rows.length }
}
