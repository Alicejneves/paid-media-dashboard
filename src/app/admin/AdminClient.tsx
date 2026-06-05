'use client'
import { useState } from 'react'

interface Client {
  id: string; name: string; slug: string; logoText: string
  googleAdsConfig: any; microsoftAdsConfig: any; users: any[]
}
interface User { id: string; email: string; role: string; clientId: string | null }

export function AdminClient({ clients, users }: { clients: Client[]; users: User[] }) {
  const [activeTab, setActiveTab] = useState<'clients' | 'users'>('clients')
  const [msg, setMsg] = useState('')

  // ── Create client ────────────────────────────────────────────────────────────
  const [newClientName, setNewClientName] = useState('')
  const [newClientSlug, setNewClientSlug] = useState('')
  const [newClientLogo, setNewClientLogo] = useState('')

  async function createClient() {
    const res = await fetch('/api/admin/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newClientName, slug: newClientSlug, logoText: newClientLogo }),
    })
    const data = await res.json()
    setMsg(data.message ?? data.error ?? 'Done')
    setTimeout(() => window.location.reload(), 1000)
  }

  // ── Create user ────────────────────────────────────────────────────────────
  const [newEmail, setNewEmail]       = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole]         = useState('CLIENT')
  const [newUserClient, setNewUserClient] = useState('')

  async function createUser() {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: newEmail, password: newPassword, role: newRole, clientId: newUserClient || null }),
    })
    const data = await res.json()
    setMsg(data.message ?? data.error ?? 'Done')
    setTimeout(() => window.location.reload(), 1000)
  }

  // ── Configure API credentials ─────────────────────────────────────────────
  const [configClientId, setConfigClientId] = useState(clients[0]?.id ?? '')
  const [googleForm, setGoogleForm] = useState({ customerId: '', developerToken: '', oauthClientId: '', oauthClientSecret: '', refreshToken: '' })
  const [msForm, setMsForm]         = useState({ customerId: '', accountId: '', oauthClientId: '', oauthClientSecret: '', refreshToken: '', tenantId: 'common', developerToken: '' })

  async function saveGoogleConfig() {
    const res = await fetch('/api/admin/credentials/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: configClientId, ...googleForm }),
    })
    const data = await res.json()
    setMsg(data.message ?? data.error ?? 'Saved')
  }

  async function saveMsConfig() {
    const res = await fetch('/api/admin/credentials/microsoft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: configClientId, ...msForm }),
    })
    const data = await res.json()
    setMsg(data.message ?? data.error ?? 'Saved')
  }

  const inp = (val: string, set: (v: string) => void, ph: string, type = 'text') => (
    <input type={type} value={val} onChange={e => set(e.target.value)} placeholder={ph} style={{
      width: '100%', padding: '8px 11px', border: '1.5px solid var(--mid)',
      borderRadius: 7, fontSize: 12, fontFamily: 'var(--mono)', outline: 'none',
      marginBottom: 8, color: 'var(--black)'
    }} />
  )

  return (
    <div style={{ minHeight: '100vh', background: '#ece9e1' }}>
      {/* Topbar */}
      <div style={{ background: 'var(--black)', padding: '13px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 32, background: 'var(--gold)', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12, color: 'var(--black)' }}>A</div>
          <div>
            <div style={{ color: '#fff', fontSize: 14, fontWeight: 500 }}>Admin Panel</div>
            <div style={{ color: 'var(--gold)', fontSize: 10, letterSpacing: '.9px', textTransform: 'uppercase' }}>Paid Media Dashboard</div>
          </div>
        </div>
        <a href="/dashboard" style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, textDecoration: 'none' }}>← Back to Dashboard</a>
      </div>

      <div style={{ padding: '24px', maxWidth: 900, margin: '0 auto' }}>
        {msg && <div style={{ background: 'var(--gold-lt)', border: '1px solid var(--gold-bd)', borderRadius: 8, padding: '10px 16px', fontSize: 13, marginBottom: 16 }}>{msg}</div>}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {(['clients', 'users'] as const).map(t => (
            <button key={t} onClick={() => setActiveTab(t)} style={{
              padding: '8px 18px', borderRadius: 8, border: `1.5px solid ${activeTab === t ? 'var(--gold)' : 'var(--mid)'}`,
              background: activeTab === t ? 'var(--gold-lt)' : '#fff',
              fontWeight: activeTab === t ? 600 : 400, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font)', color: 'var(--black)'
            }}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
          ))}
        </div>

        {activeTab === 'clients' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Add Client */}
            <div style={{ background: '#fff', borderRadius: 12, padding: '20px', border: '0.5px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14, color: 'var(--gray)' }}>Add New Client</div>
              {inp(newClientName, setNewClientName, 'Client name (e.g. Dymapak)')}
              {inp(newClientSlug, setNewClientSlug, 'URL slug (e.g. dymapak)')}
              {inp(newClientLogo, setNewClientLogo, 'Logo text (e.g. DY)')}
              <button onClick={createClient} style={{ width: '100%', padding: '10px', background: 'var(--black)', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)' }}>Create Client</button>
            </div>

            {/* Configure API Credentials */}
            <div style={{ background: '#fff', borderRadius: 12, padding: '20px', border: '0.5px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14, color: 'var(--gray)' }}>API Credentials</div>
              <select value={configClientId} onChange={e => setConfigClientId(e.target.value)} style={{ width: '100%', padding: '8px 11px', border: '1.5px solid var(--mid)', borderRadius: 7, fontSize: 12, marginBottom: 14, fontFamily: 'var(--font)', color: 'var(--black)', outline: 'none' }}>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>

              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--g)', marginBottom: 8 }}>Google Ads</div>
              {inp(googleForm.customerId,        v => setGoogleForm(f => ({...f, customerId: v})),        'Customer ID (no dashes)')}
              {inp(googleForm.developerToken,    v => setGoogleForm(f => ({...f, developerToken: v})),    'Developer Token', 'password')}
              {inp(googleForm.oauthClientId,     v => setGoogleForm(f => ({...f, oauthClientId: v})),     'OAuth Client ID')}
              {inp(googleForm.oauthClientSecret, v => setGoogleForm(f => ({...f, oauthClientSecret: v})), 'OAuth Client Secret', 'password')}
              {inp(googleForm.refreshToken,      v => setGoogleForm(f => ({...f, refreshToken: v})),      'Refresh Token', 'password')}
              <button onClick={saveGoogleConfig} style={{ width: '100%', padding: 8, background: 'var(--g)', color: '#fff', border: 'none', borderRadius: 7, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font)', marginBottom: 16 }}>Save Google Config</button>

              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--b)', marginBottom: 8 }}>Microsoft Ads</div>
              {inp(msForm.customerId,        v => setMsForm(f => ({...f, customerId: v})),        'Customer ID')}
              {inp(msForm.accountId,         v => setMsForm(f => ({...f, accountId: v})),         'Account ID')}
              {inp(msForm.developerToken,    v => setMsForm(f => ({...f, developerToken: v})),    'Developer Token', 'password')}
              {inp(msForm.oauthClientId,     v => setMsForm(f => ({...f, oauthClientId: v})),     'OAuth App Client ID')}
              {inp(msForm.oauthClientSecret, v => setMsForm(f => ({...f, oauthClientSecret: v})), 'OAuth App Secret', 'password')}
              {inp(msForm.refreshToken,      v => setMsForm(f => ({...f, refreshToken: v})),      'Refresh Token', 'password')}
              {inp(msForm.tenantId,          v => setMsForm(f => ({...f, tenantId: v})),          'Tenant ID (default: common)')}
              <button onClick={saveMsConfig} style={{ width: '100%', padding: 8, background: 'var(--b)', color: '#fff', border: 'none', borderRadius: 7, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font)' }}>Save Microsoft Config</button>
            </div>

            {/* Existing clients */}
            <div style={{ gridColumn: 'span 2', background: '#fff', borderRadius: 12, padding: '20px', border: '0.5px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14, color: 'var(--gray)' }}>Existing Clients ({clients.length})</div>
              {clients.map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '0.5px solid #f0ede6' }}>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13 }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--gray)', fontFamily: 'var(--mono)' }}>/{c.slug}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, fontSize: 11 }}>
                    <span style={{ background: c.googleAdsConfig ? 'var(--g-lt)' : '#f0ede6', color: c.googleAdsConfig ? 'var(--g-dk)' : '#aaa', padding: '2px 8px', borderRadius: 8 }}>
                      {c.googleAdsConfig ? '✓ Google' : '✗ Google'}
                    </span>
                    <span style={{ background: c.microsoftAdsConfig ? 'var(--b-lt)' : '#f0ede6', color: c.microsoftAdsConfig ? 'var(--b-dk)' : '#aaa', padding: '2px 8px', borderRadius: 8 }}>
                      {c.microsoftAdsConfig ? '✓ Microsoft' : '✗ Microsoft'}
                    </span>
                    <span style={{ background: 'var(--cream)', color: 'var(--gray)', padding: '2px 8px', borderRadius: 8 }}>
                      {c.users.length} user{c.users.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16 }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: '20px', border: '0.5px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14, color: 'var(--gray)' }}>Add User</div>
              {inp(newEmail, setNewEmail, 'Email address', 'email')}
              {inp(newPassword, setNewPassword, 'Password', 'password')}
              <select value={newRole} onChange={e => setNewRole(e.target.value)} style={{ width: '100%', padding: '8px 11px', border: '1.5px solid var(--mid)', borderRadius: 7, fontSize: 12, marginBottom: 8, fontFamily: 'var(--font)', color: 'var(--black)', outline: 'none' }}>
                <option value="CLIENT">Client</option>
                <option value="ADMIN">Admin</option>
              </select>
              <select value={newUserClient} onChange={e => setNewUserClient(e.target.value)} style={{ width: '100%', padding: '8px 11px', border: '1.5px solid var(--mid)', borderRadius: 7, fontSize: 12, marginBottom: 14, fontFamily: 'var(--font)', color: 'var(--black)', outline: 'none' }}>
                <option value="">No client (admin only)</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button onClick={createUser} style={{ width: '100%', padding: '10px', background: 'var(--black)', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)' }}>Create User</button>
            </div>

            <div style={{ background: '#fff', borderRadius: 12, padding: '20px', border: '0.5px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14, color: 'var(--gray)' }}>All Users ({users.length})</div>
              {users.map(u => (
                <div key={u.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderBottom: '0.5px solid #f0ede6' }}>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13, fontFamily: 'var(--mono)' }}>{u.email}</div>
                    <div style={{ fontSize: 11, color: 'var(--gray)' }}>{clients.find(c => c.id === u.clientId)?.name ?? 'No client'}</div>
                  </div>
                  <span style={{
                    fontSize: 10, padding: '2px 8px', borderRadius: 8, fontWeight: 500,
                    background: u.role === 'ADMIN' ? 'rgba(200,168,75,0.15)' : 'var(--g-lt)',
                    color: u.role === 'ADMIN' ? 'var(--gold)' : 'var(--g-dk)'
                  }}>{u.role}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
