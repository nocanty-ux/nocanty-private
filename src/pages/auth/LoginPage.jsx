import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const { user, signIn, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const [nuovo, setNuovo] = useState(false)   // primo accesso: chi è stato invitato nel team crea qui il suo account
  const [fatto, setFatto] = useState('')
  if (!loading && user) return <Navigate to="/dashboard/admin" replace />
  async function entra(e) {
    e.preventDefault()
    setErrore(''); setInvio(true)
    try {
      if (nuovo) {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) throw error
        if (!data.session) setFatto('Ti abbiamo mandato un’email: conferma l’indirizzo e poi entra.')
      } else await signIn(email.trim(), password)
    } catch (e) { setErrore(nuovo ? (e?.message || 'Registrazione non riuscita.') : 'Accesso non riuscito. Controlla email e password.') } finally { setInvio(false) }
  }
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={entra} className="card w-full max-w-sm p-8 space-y-4">
        <div className="text-center">
          <span className="inline-flex rounded-xl bg-[#14100e] px-3 py-2"><img src="/logo.png" alt="Nocanty" className="h-10" /></span>
          <h1 className="mt-4 text-xl font-semibold">Marketing Nocanty</h1>
          <p className="text-sm text-gray-500 mt-1">{nuovo ? 'Primo accesso: crea il tuo account con l’email con cui sei stato invitato.' : 'Accedi con il tuo account autorizzato.'}</p>
        </div>
        <label className="block text-sm font-medium">Email<input className="input mt-1" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label className="block text-sm font-medium">Password<input className="input mt-1" type="password" autoComplete={nuovo ? 'new-password' : 'current-password'} minLength={nuovo ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {errore && <p className="text-sm text-red-600">{errore}</p>}
        {fatto && <p className="text-sm text-emerald-700">{fatto}</p>}
        <button className="btn-primary w-full" disabled={invio}>{invio ? 'Un momento…' : nuovo ? 'Crea l’account' : 'Entra'}</button>
        <button type="button" onClick={() => { setNuovo(!nuovo); setErrore(''); setFatto('') }} className="w-full text-center text-sm text-gray-500 hover:underline">{nuovo ? 'Ho già un account' : 'Primo accesso? Crea l’account'}</button>
      </form>
    </div>
  )
}
