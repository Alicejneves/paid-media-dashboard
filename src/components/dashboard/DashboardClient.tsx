'use client'
import { useState, useEffect, useRef } from 'react'
import { signOut } from 'next-auth/react'
import { Chart, registerables } from 'chart.js'

Chart.register(...registerables)

// ─── Types ────────────────────────────────────────────────────────────────────
type MonthlyMetrics = {
  id: string; clientId: string; month: string; platform: string
  spend: number; impressions: number; clicks: number; ctr: number
  cpc: number; conversions: number; cpa: number; roas: number
  ecommConversions: number; formConversions: number
}
type Campaign = {
  id: string; month: string; platform: string; name: string
  spend: number; clicks: number; impressions: number; conversions: number; cpa: number
}
type Keyword = {
  id: string; month: string; platform: string; keyword: string; matchType: string
  spend: number; clicks: number; impressions: number; conversions: number; cpa: number
}
type Lead = {
  id: string; month: string; platform: string; name: string; company: string
  date: string; campaign: string; type: string; notes: string
}
type Note = {
  id: string; month: string; summary: string; nextSteps: string; highlights: string; concerns: string
}
type Client = { id: string; name: string; slug: string; logoText: string }

interface Props {
  client: Client
  metrics: MonthlyMetrics[]
  campaigns: Campaign[]
  keywords: Keyword[]
  leads: Lead[]
  notes: Note[]
  allClients: Client[]
  isAdmin: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fm = (v: number) => '$' + Math.round(v).toLocaleString()
const fn = (v: number) => v > 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v).toLocaleString()

function getMonths(metrics: MonthlyMetrics[]) {
  const set = new Set(metrics.map(m => m.month))
  return Array.from(set).sort((a, b) => {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    const [am, ay] = a.split(' ')
    const [bm, by] = b.split(' ')
    return +by - +ay || months.indexOf(bm) - months.indexOf(am)
  })
}

export function DashboardClient({ client, metrics, campaigns, keywords, leads, notes, allClients, isAdmin }: Props) {
  const months = getMonths(metrics)
  const [curMonth, setCurMonth] = useState(months[0] ?? '')
  const [platform, setPlatform] = useState<'all' | 'google' | 'microsoft'>('all')
  const [leadTab, setLeadTab] = useState<'ecomm' | 'forms'>('forms')
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const chartRef = useRef<HTMLCanvasElement>(null)
  const chartInst = useRef<Chart | null>(null)

  // Filter metrics by month + platform
  const gMetrics = metrics.find(m => m.month === curMonth && m.platform === 'GOOGLE')
  const bMetrics = metrics.find(m => m.month === curMonth && m.platform === 'MICROSOFT')
  const showG = platform === 'all' || platform === 'google'
  const showB = platform === 'all' || platform === 'microsoft'

  const spend  = (showG ? gMetrics?.spend ?? 0 : 0) + (showB ? bMetrics?.spend ?? 0 : 0)
  const conv   = (showG ? gMetrics?.conversions ?? 0 : 0) + (showB ? bMetrics?.conversions ?? 0 : 0)
  const clicks = (showG ? gMetrics?.clicks ?? 0 : 0) + (showB ? bMetrics?.clicks ?? 0 : 0)
  const impr   = (showG ? gMetrics?.impressions ?? 0 : 0) + (showB ? bMetrics?.impressions ?? 0 : 0)
  const cpa    = conv > 0 ? spend / conv : 0
  const ctrAvg = showG && showB
    ? ((gMetrics?.ctr ?? 0) + (bMetrics?.ctr ?? 0)) / 2
    : showG ? (gMetrics?.ctr ?? 0) : (bMetrics?.ctr ?? 0)

  const filteredCampaigns = campaigns
    .filter(c => c.month === curMonth && (platform === 'all' || c.platform === platform.toUpperCase()))
    .sort((a, b) => b.conversions - a.conversions)
    .slice(0, 8)

  const filteredKeywords = keywords
    .filter(k => k.month === curMonth && (platform === 'all' || k.platform === platform.toUpperCase()))
    .sort((a, b) => b.conversions - a.conversions)
    .slice(0, 12)

  const filteredLeads = leads
    .filter(l => l.month === curMonth && (platform === 'all' || l.platform === platform.toUpperCase()))

  const currentNote = notes.find(n => n.month === curMonth)

  // ─── Spend chart ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!chartRef.current) return
    const chartMonths = [...months].slice(0, 6).reverse()
    const labels = chartMonths.map(m => m.split(' ')[0])
    const ds: any[] = []
    if (showG) ds.push({
      label: 'Google Ads',
      data: chartMonths.map(mo => metrics.find(x => x.month === mo && x.platform === 'GOOGLE')?.spend ?? 0),
      backgroundColor: '#4285F4', borderRadius: 4, borderSkipped: false,
    })
    if (showB) ds.push({
      label: 'Microsoft Ads',
      data: chartMonths.map(mo => metrics.find(x => x.month === mo && x.platform === 'MICROSOFT')?.spend ?? 0),
      backgroundColor: '#00809d', borderRadius: 4, borderSkipped: false,
    })
    if (chartInst.current) chartInst.current.destroy()
    chartInst.current = new Chart(chartRef.current, {
      type: 'bar',
      data: { labels, datasets: ds },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: '#aaa', font: { size: 10 } } },
          y: { stacked: true, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { color: '#aaa', font: { size: 10 }, callback: (v: any) => '$' + (v / 1000).toFixed(0) + 'k' } },
        },
      },
    })
    return () => { chartInst.current?.destroy() }
  }, [curMonth, platform, metrics, months, showG, showB])

  // ─── Sync handler ────────────────────────────────────────────────────────────
  async function handleSync() {
    setSyncing(true)
    setSyncMsg('')
    try {
      const res = await fetch('/api/sync/run', { method: 'POST' })
      const data = await res.json()
      setSyncMsg(data.message ?? 'Sync complete')
    } catch {
      setSyncMsg('Sync failed — check server logs')
    }
    setSyncing(false)
    setTimeout(() => setSyncMsg(''), 5000)
  }

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* ─── Topbar ─────────────────────────────────────────────────────────── */}
      <div style={{
        background: 'var(--black)', padding: '13px 24px', display: 'flex',
        alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
        gap: 10, position: 'sticky', top: 0, zIndex: 100
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 32, height: 32, background: 'var(--gold)', borderRadius: 7,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 600, fontSize: 12, color: 'var(--black)'
          }}>{client.logoText || client.name.slice(0, 2).toUpperCase()}</div>
          <div>
            <div style={{ color: '#fff', fontSize: 14, fontWeight: 500 }}>{client.name}</div>
            <div style={{ color: 'var(--gold)', fontSize: 10, letterSpacing: '.9px', textTransform: 'uppercase' }}>Paid Media Dashboard</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {/* Platform buttons */}
          {(['all', 'google', 'microsoft'] as const).map(p => (
            <button key={p} onClick={() => setPlatform(p)} style={{
              padding: '4px 12px', borderRadius: 20, fontSize: 11, fontWeight: 500,
              cursor: 'pointer', fontFamily: 'var(--font)', transition: 'all .15s',
              background: platform === p
                ? p === 'all' ? 'var(--gold)' : p === 'google' ? 'var(--g)' : 'var(--b)'
                : 'transparent',
              border: `1.5px solid ${platform === p
                ? p === 'all' ? 'var(--gold)' : p === 'google' ? 'var(--g)' : 'var(--b)'
                : 'rgba(255,255,255,0.15)'}`,
              color: platform === p ? (p === 'all' ? 'var(--black)' : '#fff') : 'rgba(255,255,255,0.55)',
            }}>
              {p === 'all' ? 'All Platforms' : p === 'google' ? 'Google Ads' : 'Microsoft Ads'}
            </button>
          ))}

          {/* Month selector */}
          <select
            value={curMonth}
            onChange={e => setCurMonth(e.target.value)}
            style={{
              background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.18)',
              color: '#fff', padding: '4px 10px', borderRadius: 7, fontSize: 11,
              fontFamily: 'var(--font)', cursor: 'pointer', outline: 'none'
            }}
          >
            {months.map(m => <option key={m} value={m} style={{ background: '#222' }}>{m}</option>)}
          </select>

          {/* Sync */}
          <button onClick={handleSync} disabled={syncing} style={{
            background: 'transparent', border: '1.5px solid rgba(255,255,255,0.18)',
            color: syncing ? 'var(--gold)' : 'rgba(255,255,255,0.55)',
            padding: '4px 10px', borderRadius: 7, fontSize: 11,
            fontFamily: 'var(--font)', cursor: 'pointer', transition: 'all .2s'
          }}>
            {syncing ? '↻ Syncing…' : '↻ Sync Now'}
          </button>

          {/* Admin link */}
          {isAdmin && (
            <a href="/admin" style={{
              background: 'transparent', border: '1.5px solid rgba(255,255,255,0.18)',
              color: 'rgba(255,255,255,0.55)', padding: '4px 10px', borderRadius: 7, fontSize: 11,
              textDecoration: 'none', fontFamily: 'var(--font)'
            }}>⚙ Admin</a>
          )}

          {/* Sign out */}
          <button onClick={() => signOut({ callbackUrl: '/login' })} style={{
            background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.3)',
            fontSize: 13, cursor: 'pointer', padding: '3px 5px'
          }} title="Sign out">⏻</button>
        </div>
      </div>

      {syncMsg && (
        <div style={{
          background: 'var(--gold-lt)', borderBottom: '1px solid var(--gold-bd)',
          padding: '8px 24px', fontSize: 12, color: 'var(--black)', textAlign: 'center'
        }}>{syncMsg}</div>
      )}

      <div style={{ padding: '18px 22px', maxWidth: 1280, margin: '0 auto' }}>
        {months.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--gray)', fontSize: 14 }}>
            No data yet. Click <strong>Sync Now</strong> to pull data from Google & Microsoft Ads,<br />
            or go to <a href="/admin" style={{ color: 'var(--gold)' }}>Admin</a> to configure your API credentials.
          </div>
        ) : (
          <>
            {/* ─── KPIs ──────────────────────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 10, marginBottom: 14 }}>
              {[
                { l: 'Total Spend',   v: fm(spend),                       d: 'This month',          c: 'kgold' },
                { l: 'Conversions',   v: fn(conv),                        d: 'All platforms',       c: 'kgr' },
                { l: 'Blended CPA',   v: cpa > 0 ? fm(cpa) : '—',        d: 'Spend ÷ conversions', c: 'kgold' },
                { l: 'Clicks',        v: fn(clicks),                      d: 'Paid clicks',         c: showG ? 'kg' : 'kb' },
                { l: 'Impressions',   v: fn(impr),                        d: 'Ad impressions',      c: showG ? 'kg' : 'kb' },
                { l: 'Avg CTR',       v: ctrAvg > 0 ? ctrAvg.toFixed(2) + '%' : '—', d: 'Click-through rate', c: 'kb' },
              ].map((k, i) => (
                <div key={i} style={{
                  background: '#fff', borderRadius: 12, padding: '14px 16px',
                  border: '0.5px solid var(--border)', position: 'relative', overflow: 'hidden'
                }}>
                  <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, height: 3,
                    background: k.c === 'kgold' ? 'var(--gold)' : k.c === 'kgr' ? 'var(--green)' : k.c === 'kg' ? 'var(--g)' : 'var(--b)'
                  }} />
                  <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.8px', color: 'var(--gray)', marginBottom: 7 }}>{k.l}</div>
                  <div style={{ fontSize: 24, fontWeight: 500, lineHeight: 1, marginBottom: 3 }}>{k.v}</div>
                  <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--gray)' }}>{k.d}</div>
                </div>
              ))}
            </div>

            {/* ─── Spend chart + Leads ─────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div style={{ background: '#fff', borderRadius: 12, padding: '16px 18px', border: '0.5px solid var(--border)' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.9px', color: 'var(--gray)', marginBottom: 8 }}>Monthly Spend</div>
                <div style={{ display: 'flex', gap: 14, marginBottom: 8, fontSize: 11, color: 'var(--gray)' }}>
                  {showG && <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--g)', marginRight: 4 }} />Google Ads</span>}
                  {showB && <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--b)', marginRight: 4 }} />Microsoft Ads</span>}
                </div>
                <div style={{ position: 'relative', height: 155 }}>
                  <canvas ref={chartRef} />
                </div>
              </div>

              <div style={{ background: '#fff', borderRadius: 12, padding: '16px 18px', border: '0.5px solid var(--border)' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.9px', color: 'var(--gray)', marginBottom: 13 }}>Leads Breakdown</div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 13 }}>
                  {(['forms', 'ecomm'] as const).map(t => (
                    <button key={t} onClick={() => setLeadTab(t)} style={{
                      flex: 1, padding: '9px 8px', borderRadius: 9, cursor: 'pointer',
                      textAlign: 'center', fontSize: 11, fontFamily: 'var(--font)', lineHeight: 1.4,
                      border: `1.5px solid ${leadTab === t ? 'var(--gold)' : 'var(--mid)'}`,
                      background: leadTab === t ? 'var(--gold-lt)' : 'transparent',
                      color: leadTab === t ? 'var(--black)' : 'var(--gray)',
                    }}>
                      <span style={{ fontSize: 20, fontWeight: 500, display: 'block', color: 'var(--black)' }}>
                        {t === 'forms'
                          ? filteredLeads.length
                          : (showG ? gMetrics?.ecommConversions ?? 0 : 0) + (showB ? bMetrics?.ecommConversions ?? 0 : 0)}
                      </span>
                      {t === 'forms' ? 'Form Submissions' : 'E-comm Purchases'}
                    </button>
                  ))}
                </div>
                {leadTab === 'forms' ? (
                  filteredLeads.length === 0
                    ? <div style={{ textAlign: 'center', padding: 22, color: '#ccc', fontSize: 12 }}>No form submissions this month.</div>
                    : filteredLeads.map(l => (
                      <div key={l.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 0', borderBottom: '0.5px solid #f0ede6', gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 500, fontSize: 12 }}>{l.name}{l.company && <span style={{ fontWeight: 400, color: 'var(--gray)' }}> · {l.company}</span>}</div>
                          <div style={{ fontSize: 11, color: 'var(--gray)', marginTop: 1 }}>{l.date}{l.campaign && ` · ${l.campaign}`}{l.type && ` · ${l.type}`}</div>
                          {l.notes && <div style={{ fontSize: 11, color: '#aaa', fontStyle: 'italic' }}>{l.notes}</div>}
                        </div>
                        <span style={{
                          fontSize: 10, padding: '2px 8px', borderRadius: 10, fontWeight: 500, flexShrink: 0,
                          background: l.platform === 'GOOGLE' ? 'var(--g-lt)' : 'var(--b-lt)',
                          color: l.platform === 'GOOGLE' ? 'var(--g-dk)' : 'var(--b-dk)',
                        }}>{l.platform === 'GOOGLE' ? 'Google' : 'Microsoft'}</span>
                      </div>
                    ))
                ) : (
                  <div style={{ textAlign: 'center', padding: 18, fontSize: 12, color: 'var(--gray)' }}>
                    {((showG ? gMetrics?.ecommConversions ?? 0 : 0) + (showB ? bMetrics?.ecommConversions ?? 0 : 0)).toFixed(0)} e-commerce purchases recorded.
                  </div>
                )}
              </div>
            </div>

            {/* ─── Campaigns + Keywords ────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div style={{ background: '#fff', borderRadius: 12, padding: '16px 18px', border: '0.5px solid var(--border)' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.9px', color: 'var(--gray)', marginBottom: 13 }}>Top Converting Campaigns</div>
                {filteredCampaigns.length === 0
                  ? <div style={{ textAlign: 'center', padding: 22, color: '#ccc', fontSize: 12 }}>No campaign data for this period.</div>
                  : (() => {
                    const maxC = Math.max(...filteredCampaigns.map(c => c.conversions), 1)
                    return filteredCampaigns.map((c, i) => (
                      <div key={c.id} style={{ display: 'flex', alignItems: 'center', padding: '8px 0', borderBottom: '0.5px solid #f0ede6', gap: 8 }}>
                        <span style={{ fontSize: 11, color: '#ccc', width: 15, fontFamily: 'var(--mono)', flexShrink: 0 }}>{i + 1}</span>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: c.platform === 'GOOGLE' ? 'var(--g)' : 'var(--b)' }} />
                        <span style={{ fontSize: 12, fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={c.name}>{c.name}</span>
                        <div style={{ flex: 1, background: '#f0ede6', borderRadius: 3, height: 5, overflow: 'hidden', minWidth: 40 }}>
                          <div style={{ height: '100%', borderRadius: 3, width: `${Math.round(c.conversions / maxC * 100)}%`, background: c.platform === 'GOOGLE' ? 'var(--g)' : 'var(--b)' }} />
                        </div>
                        <span style={{ fontSize: 12, fontFamily: 'var(--mono)', width: 26, textAlign: 'right', flexShrink: 0 }}>{c.conversions}</span>
                        <span style={{ fontSize: 11, color: 'var(--gray)', fontFamily: 'var(--mono)', width: 60, textAlign: 'right', flexShrink: 0 }}>{fm(c.spend)}</span>
                      </div>
                    ))
                  })()
                }
              </div>

              <div style={{ background: '#fff', borderRadius: 12, padding: '16px 18px', border: '0.5px solid var(--border)' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.9px', color: 'var(--gray)', marginBottom: 13 }}>Top Converting Keywords</div>
                {filteredKeywords.length === 0
                  ? <div style={{ textAlign: 'center', padding: 22, color: '#ccc', fontSize: 12 }}>No keyword data for this period.</div>
                  : (() => {
                    const maxK = Math.max(...filteredKeywords.map(k => k.conversions), 1)
                    return (
                      <div style={{ lineHeight: 2.3 }}>
                        {filteredKeywords.map(k => {
                          const sz = 10 + Math.round(k.conversions / maxK * 5)
                          return (
                            <span key={k.id} style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              padding: '4px 10px', borderRadius: 20, fontSize: sz,
                              margin: 2, border: '0.5px solid #e0ddd5', background: 'var(--cream)', color: 'var(--black)'
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: k.platform === 'GOOGLE' ? 'var(--g)' : 'var(--b)', flexShrink: 0 }} />
                              {k.keyword}
                              <span style={{ background: 'var(--gold)', color: 'var(--black)', fontSize: 9, fontWeight: 600, padding: '1px 5px', borderRadius: 8 }}>{k.conversions}</span>
                            </span>
                          )
                        })}
                      </div>
                    )
                  })()
                }
              </div>
            </div>

            {/* ─── Notes ───────────────────────────────────────────────────── */}
            <div style={{ background: '#fff', borderRadius: 12, padding: '16px 18px', border: '0.5px solid var(--border)', marginBottom: 14 }}>
              <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.9px', color: 'var(--gray)', marginBottom: 13 }}>Monthly Notes & Next Steps</div>
              {currentNote ? (
                <>
                  {currentNote.summary && <>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.8px', color: 'var(--gray)', marginBottom: 5 }}>Performance Summary</div>
                    <div style={{ borderLeft: '3px solid var(--gold)', borderRadius: '0 8px 8px 0', padding: '12px 14px', fontSize: 13, lineHeight: 1.8, color: '#333', whiteSpace: 'pre-wrap', marginBottom: 10, background: 'var(--gold-lt)' }}>{currentNote.summary}</div>
                  </>}
                  {currentNote.nextSteps && <>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.8px', color: 'var(--gray)', marginBottom: 5, marginTop: 12 }}>Next Steps</div>
                    <div style={{ borderLeft: '3px solid var(--green)', borderRadius: '0 8px 8px 0', padding: '12px 14px', fontSize: 13, lineHeight: 1.8, color: '#333', whiteSpace: 'pre-wrap', background: 'var(--green-lt)' }}>{currentNote.nextSteps}</div>
                  </>}
                  {currentNote.highlights && <>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.8px', color: 'var(--gray)', marginBottom: 5, marginTop: 12 }}>Highlights</div>
                    <div style={{ borderLeft: '3px solid #888', borderRadius: '0 8px 8px 0', padding: '10px 14px', fontSize: 12, lineHeight: 1.8, color: '#555', whiteSpace: 'pre-wrap', background: '#f5f5f3' }}>{currentNote.highlights}</div>
                  </>}
                  {currentNote.concerns && <>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '.8px', color: 'var(--gray)', marginBottom: 5, marginTop: 12 }}>Concerns / Watch List</div>
                    <div style={{ borderLeft: '3px solid var(--red)', borderRadius: '0 8px 8px 0', padding: '10px 14px', fontSize: 12, lineHeight: 1.8, color: '#555', whiteSpace: 'pre-wrap', background: 'var(--red-lt)' }}>{currentNote.concerns}</div>
                  </>}
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: 22, color: '#ccc', fontSize: 12 }}>No notes added for this month yet.</div>
              )}
            </div>

            <div style={{ fontSize: 10, color: '#aaa', textAlign: 'right', padding: '0 2px 18px', fontFamily: 'var(--mono)' }}>
              <span style={{ color: 'var(--green)' }}>●</span> Live · {client.name} Paid Media Dashboard
            </div>
          </>
        )}
      </div>
    </div>
  )
}
