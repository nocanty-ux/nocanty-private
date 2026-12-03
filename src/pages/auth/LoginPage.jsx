import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'

export default function LoginPage() {
  const { user, signIn, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  if (!loading && user) return <Navigate to="/dashboard/admin" replace />
  async function entra(e) {
    e.preventDefault()
    setErrore(''); setInvio(true)
    try { await signIn(email.trim(), password) } catch { setErrore('Accesso non riuscito. Controlla email e password.') } finally { setInvio(false) }
  }
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={entra} className="card w-full max-w-sm p-8 space-y-4">
        <div className="text-center">
          <span className="inline-flex rounded-xl bg-[#14100e] px-3 py-2"><img src="/logo-an.png" alt="Nocanty" className="h-10" /></span>
          <h1 className="mt-4 text-xl font-semibold">Area privata Nocanty</h1>
          <p className="text-sm text-gray-500 mt-1">Accedi con il tuo account autorizzato.</p>
        </div>
        <label className="block text-sm font-medium">Email<input className="input mt-1" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label className="block text-sm font-medium">Password<input className="input mt-1" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {errore && <p className="text-sm text-red-600">{errore}</p>}
        <button className="btn-primary w-full" disabled={invio}>{invio ? 'Accesso…' : 'Entra'}</button>
      </form>
    </div>
  )
}
