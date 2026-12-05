import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const isManager = profile?.role === 'manager'

  async function loadProfile(userId) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      if (['admin', 'manager'].includes(data?.role)) return data
      // Collaboratori invitati dal Team di SteadyPost: stanno in mkt_staff, con il loro ruolo e le sezioni scelte
      const { data: staff } = await supabase
        .from('mkt_staff')
        .select('utente_id, email, nome, cognome, ruolo, permessi')
        .eq('utente_id', userId)
        .maybeSingle()
      if (staff) return { ...(data || {}), ...staff, id: userId, role: staff.ruolo, permessi: staff.ruolo === 'admin' ? null : (staff.permessi || []) }
      return data
    } catch (err) {
      console.error('loadProfile error:', err.message)
      return null
    }
  }

  function updateLastAccess(userId) {
    // Fire and forget - non blocca nulla
    supabase
      .from('profiles')
      .update({ ultimo_accesso: new Date().toISOString() })
      .eq('id', userId)
      .then(() => { })
      .catch(() => { })
  }

  useEffect(() => {
    // Unico listener per tutti gli eventi auth
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {

        if (session?.user) {
          setUser(session.user)
          // setTimeout stacca la query dal lock di Supabase Auth
          setTimeout(async () => {
            let prof = await loadProfile(session.user.id)
            setProfile(prof)
            setLoading(false)
            if (event === 'SIGNED_IN') updateLastAccess(session.user.id)
            // Registro accessi: chi rientra con la sessione già aperta (senza password) viene segnato una volta ogni 6 ore per dispositivo
            if (event === 'INITIAL_SESSION') {
              try {
                const ultimo = Number(localStorage.getItem('nc-rientro') || 0)
                if (Date.now() - ultimo > 6 * 3600e3) {
                  localStorage.setItem('nc-rientro', String(Date.now()))
                  supabase.rpc('registra_accesso', { p_evento: 'rientro', p_email: null, p_dispositivo: navigator.userAgent }).then(() => {}, () => {})
                  updateLastAccess(session.user.id)
                }
              } catch { /* facoltativo */ }
            }
          }, 0)
        } else {
          setUser(null)
          setProfile(null)
          setLoading(false)
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    // Registro accessi (anche i tentativi falliti): non deve mai bloccare il login
    supabase.rpc('registra_accesso', { p_evento: error ? 'login_fallito' : 'login', p_email: email, p_dispositivo: navigator.userAgent }).then(() => {}, () => {})
    if (!error) try { localStorage.setItem('nc-rientro', String(Date.now())) } catch { /* facoltativo */ }
    if (error) throw error
    return data
  }

  async function signOut() {
    await supabase.rpc('registra_accesso', { p_evento: 'logout', p_email: null, p_dispositivo: navigator.userAgent }).then(() => {}, () => {})
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  async function resetPassword(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }

  async function refreshProfile() {
    if (!user) return
    const prof = await loadProfile(user.id)
    setProfile(prof)
  }

  return (
    <AuthContext.Provider value={{
      user, profile, loading,
      role: profile?.role || null,
      isAdmin: profile?.role === 'admin',
      isManager: profile?.role === 'manager',
      isAdminOrManager: ['admin', 'manager'].includes(profile?.role),
      isProfessionista: profile?.role === 'professionista',
      isCliente: profile?.role === 'cliente',
      isUtente: profile?.role === 'utente',
      signIn, signOut, resetPassword, refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve essere usato dentro AuthProvider')
  return context
}