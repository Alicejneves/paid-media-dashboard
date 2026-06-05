'use client'
import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const res = await signIn('credentials', {
      email, password, redirect: false,
    })
    setLoading(false)
    if (res?.error) {
      setError('Invalid email or password.')
    } else {
      router.push('/dashboard')
    }
  }

  return (
    <div style={{
      display:'flex', alignItems:'center', justifyContent:'center',
      minHeight:'100vh', padding:'2rem', background:'#ece9e1'
    }}>
      <div style={{
        background:'#fff', borderRadius:16, padding:'2rem',
        maxWidth:420, width:'100%', boxShadow:'0 4px 32px rgba(0,0,0,0.09)'
      }}>
        {/* Logo */}
        <div style={{display:'flex', alignItems:'center', gap:10, marginBottom:'1.75rem'}}>
          <div style={{
            width:38, height:38, background:'var(--gold)', borderRadius:8,
            display:'flex', alignItems:'center', justifyContent:'center',
            fontWeight:600, fontSize:13, color:'var(--black)', letterSpacing:'.3px'
          }}>PM</div>
          <div>
            <div style={{fontSize:17, fontWeight:600}}>Paid Media Dashboard</div>
            <div style={{fontSize:11, color:'var(--gray)', textTransform:'uppercase', letterSpacing:'.8px'}}>Client Login</div>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <label style={{display:'block', fontSize:11, fontWeight:500, color:'var(--gray)', textTransform:'uppercase', letterSpacing:'.6px', marginBottom:5}}>
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            style={{
              width:'100%', padding:'9px 12px', border:'1.5px solid var(--mid)',
              borderRadius:8, fontSize:13, fontFamily:'var(--mono)', outline:'none',
              color:'var(--black)', marginBottom:14
            }}
          />

          <label style={{display:'block', fontSize:11, fontWeight:500, color:'var(--gray)', textTransform:'uppercase', letterSpacing:'.6px', marginBottom:5}}>
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            style={{
              width:'100%', padding:'9px 12px', border:'1.5px solid var(--mid)',
              borderRadius:8, fontSize:13, fontFamily:'var(--mono)', outline:'none',
              color:'var(--black)'
            }}
          />

          {error && (
            <div style={{
              background:'var(--red-lt)', border:'1px solid rgba(163,45,45,0.2)',
              borderRadius:8, padding:'10px 14px', fontSize:13, color:'var(--red)', marginTop:10
            }}>{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width:'100%', marginTop:14, padding:12, background:'var(--black)',
              color:'#fff', border:'none', borderRadius:8, fontSize:14, fontWeight:500,
              fontFamily:'var(--font)', cursor:'pointer', opacity: loading ? 0.5 : 1
            }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  )
}
