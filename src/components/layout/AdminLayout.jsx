import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import BarraDashboard from '@/components/layout/BarraDashboard'
import TraduciArea from '@/i18n/TraduciArea'
import { useLingua } from '@/i18n'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, Siren, Calendar, Users, Briefcase, HeadphonesIcon,
  ShoppingBag, LogOut, Menu, X, ChevronDown, Wallet,
  Bell, Settings, User, Receipt, TrendingUp, MessageSquare, BookOpen, Megaphone, Share2, BarChart3, Plug, SlidersHorizontal, Hourglass, Search, Zap, Library } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { toast } from 'sonner'
import { getInitials, fullName } from '@/lib/utils'
import { UserCog, ShieldOff, Mail, Sparkles, FileText, MonitorDot, Lightbulb, GraduationCap, Bot, Video, FolderOpen } from 'lucide-react'
import { puo } from '@/lib/permessi'
import { useAggiunte } from '@/lib/aggiunte'
import { useLingueAttive } from '@/lib/lingue'
import InterruttoreSteadyPost, { StatoSteadyPost } from '@/components/admin/InterruttoreSteadyPost'
import { Target, CalendarDays, CheckCheck } from 'lucide-react'

function NavItem({ to, icon: Icon, label, end = false, anche, n = 0, giallo = 0, spia = false }) {
  const { pathname } = useLocation()
  const base = to.replace(/\/(marketing.*|blog.*|team|allarmi)$/, '')
  // «…$» = solo quella pagina esatta (es. /marketing/secondo, non le sue sottopagine)
  const extra = (anche || []).some(p => p.endsWith('$') ? pathname === base + p.slice(0, -1) : pathname === base + p || pathname.startsWith(base + p + '/'))
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        isActive || extra ? 'sidebar-link-active' : 'sidebar-link'
      }
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="flex-1">{label}</span>
      {giallo > 0 && <span className="ml-auto min-w-[1.25rem] rounded-full bg-amber-400 px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-amber-950">{giallo}</span>}
      {n > 0 && <span className={`${giallo > 0 ? 'ml-1' : 'ml-auto'} min-w-[1.25rem] rounded-full ${to.endsWith('/allarmi') ? 'bg-red-600' : 'bg-bordeaux-700'} px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-white`}>{n > 99 ? '99+' : n}</span>}
      {/* Spia degli Allarmi: pallino verde quando è tutto a posto; se c'è qualcosa parlano i numerini (giallo da controllare, rosso guasto) */}
      {spia && n === 0 && giallo === 0 && <span title="Tutto a posto" className="ml-auto h-2 w-2 shrink-0 rounded-full bg-emerald-500" />}
    </NavLink>
  )
}

// Icona di ogni sezione del menu
const ICONE_SEZIONI = { persone: Users, amministrazione: Wallet, marketing: Megaphone, ia: Bot, prodotti: BookOpen, lavoro: Briefcase }

export default function AdminLayout({ isManager = false }) {
  const { lingua } = useLingua()
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  const base = isManager ? '/dashboard/manager' : '/dashboard/admin'
  const aggiunte = useAggiunte() || []
  useLingueAttive()
  const impostazioniPer = puo(profile, 'impostazioni') ? 'impostazioni' : puo(profile, 'team') ? 'team' : 'marketing'

  // Menu diviso in sezioni apribili: la sezione della pagina aperta resta sempre aperta
  const gruppi = [
    { voci: [{ to: base, icon: LayoutDashboard, label: 'Panoramica', end: true }] },
    { id: 'persone', titolo: 'Persone', voci: [
      { to: `${base}/idee`, icon: Lightbulb, label: 'Coaching', permesso: 'clienti', conta: 'idee' },
      { to: `${base}/academy`, icon: GraduationCap, label: 'Academy', permesso: 'clienti' },
    ] },
    { id: 'amministrazione', titolo: 'Amministrazione', voci: [
      { to: `${base}/contabilita`, icon: Wallet, label: 'Incassi e pagamenti', permesso: 'contabilita' },
    ] },
    { id: 'marketing', titolo: 'Marketing SteadyPost', logo: '/steadypost-icona.png', interruttore: true, voci: [
      { to: `${base}/marketing/console`, icon: MonitorDot, label: 'Console', permesso: 'marketing', conta: 'console', anche: ['/panoramica', '/marketing/percorso', '/marketing/flusso'] },
      { to: `${base}/marketing/obiettivi`, icon: Target, label: 'Obiettivi e risultati', permesso: 'marketing', anche: ['/marketing$', '/marketing/statistiche', '/marketing/orari', '/marketing/google', '/marketing/chi-paga', '/marketing/secondo$', '/marketing/secondo/contatti'] },
      { to: `${base}/marketing/calendario`, icon: CalendarDays, label: 'Calendario', permesso: 'marketing' },
      { to: `${base}/marketing/in-attesa`, icon: CheckCheck, label: 'Da approvare', permesso: 'marketing', conta: 'contenuti', anche: ['/marketing/secondo/in-attesa'] },
      { to: `${base}/marketing/social`, icon: FileText, label: 'Contenuti', permesso: 'marketing', conta: 'gruppi', anche: ['/blog', '/newsletter', '/frasi', '/marketing/email', '/marketing/risorse', '/marketing/recensioni', '/marketing/gruppi', '/marketing/pubblicita', '/marketing/secondo/blog', '/marketing/secondo/social', '/marketing/secondo/newsletter', '/marketing/secondo/benvenuto', '/marketing/secondo/gruppi'] },
      { to: `${base}/marketing/ia`, icon: Bot, label: 'Direttore IA', permesso: 'marketing', conta: 'direttore' },
      { to: `${base}/allarmi`, icon: Siren, label: 'Allarmi', conta: 'allarmi', spia: true },
      { to: impostazioniPer === 'impostazioni' ? `${base}/marketing/impostazioni` : impostazioniPer === 'team' ? `${base}/team` : `${base}/marketing/email-automatiche`,
        icon: SlidersHorizontal, label: 'Impostazioni', permesso: impostazioniPer, conta: 'impostazioni',
        anche: ['/marketing/impostazioni', '/marketing/dna', '/marketing/crm', '/marketing/canali', '/marketing/collegamenti', '/marketing/passaparola', '/marketing/formati', '/marketing/intelligenza-artificiale', '/marketing/email-automatiche', '/team', '/marketing/secondo/regole', '/marketing/secondo/formati'] },
      { to: `${base}/marketing/guida`, icon: BookOpen, label: 'Guida', permesso: 'marketing' },
    ] },
    { id: 'ia', titolo: 'IA', voci: [
      { to: `${base}/ia`, icon: Bot, label: 'IA e crediti', permesso: 'impostazioni' },
      { to: `${base}/knowledge-base`, icon: Library, label: 'Knowledge Base', permesso: 'impostazioni' },
    ] },
    { id: 'prodotti', titolo: 'Prodotti', voci: [
      { to: `${base}/corsi`, icon: BookOpen, label: 'Corsi', permesso: 'vendite' },
      { to: `${base}/videoconferenze`, icon: Video, label: 'Videoconferenze', permesso: 'calendario' },
    ] },
    { id: 'lavoro', titolo: 'Sito e lavoro', voci: [
      { to: `${base}/agenda`, icon: Calendar, label: 'Agenda e prenotazioni', permesso: 'calendario' },
      { to: `${base}/documenti`, icon: FolderOpen, label: 'Documenti', permesso: 'impostazioni' },
      { to: `${base}/messaggi`, icon: MessageSquare, label: 'Messaggi dal sito', permesso: 'clienti', conta: 'messaggi' },
    ] },
  ]
  // Numerini del menu: cose da fare o da vedere (si aggiornano ogni minuto)
  const { data: contatori = {} } = useQuery({
    queryKey: ['admin-contatori'],
    queryFn: async () => {
      const [a, m] = await Promise.all([supabase.rpc('admin_contatori'), supabase.rpc('mkt_contatori')])
      return { ...(a.data || {}), ...(m.data || {}) }
    },
    refetchInterval: 60000,
  })
  // Ogni persona vede solo le sezioni per cui ha il permesso
  const gruppiVisibili = gruppi.map(g => ({ ...g, voci: g.voci.filter(v => (!v.permesso || puo(profile, v.permesso)) && (!v.aggiunta || aggiunte.includes(v.aggiunta))) })).filter(g => g.voci.length)
  const { pathname } = useLocation()
  const voceAperta = gruppi.flatMap(g => g.voci).filter(v => v.to !== base && (pathname === v.to || pathname.startsWith(v.to + '/'))).sort((a, b) => b.to.length - a.to.length)[0]
  const vietata = voceAperta?.permesso && !puo(profile, voceAperta.permesso)
  const [chiusi, setChiusi] = useState(() => {
    try { return JSON.parse(localStorage.getItem('nc-admin-menu-chiusi') || '[]') } catch { return [] }
  })
  const attiva = v => (v.end ? pathname === v.to : pathname === v.to || pathname.startsWith(v.to + '/'))
    || (v.anche || []).some(p => p.endsWith('$') ? pathname === base + p.slice(0, -1) : pathname.startsWith(base + p))
  const apriChiudi = id => setChiusi(c => {
    const n = c.includes(id) ? c.filter(x => x !== id) : [...c, id]
    try { localStorage.setItem('nc-admin-menu-chiusi', JSON.stringify(n)) } catch { /* facoltativo */ }
    return n
  })

  async function handleSignOut() {
    try {
      await signOut()
      navigate('/login')
    } catch {
      toast.error('Errore durante il logout')
    }
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 pt-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 pb-4"><span className="flex items-center justify-center rounded-lg bg-[#14100e] px-2 py-1.5"><img src="/logo-an.png" alt="Nocanty" className="h-7 w-auto" /></span><div><p className="text-sm font-semibold tracking-[0.18em] text-gray-900">NOCANTY</p><p className="text-[10px] tracking-[0.28em] text-gray-400">AREA PRIVATA</p></div></div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {gruppiVisibili.map((g, i) => {
          if (!g.titolo) return g.voci.map(v => <NavItem key={v.to} {...v} n={contatori[v.conta] || 0} giallo={contatori[v.conta + '_gialli'] || 0} />)
          const contieneAttiva = g.voci.some(attiva)
          const aperto = contieneAttiva || !chiusi.includes(g.id)
          return (
            <div key={g.id} className={i ? 'pt-2' : ''}>
              <div className="relative">
              <button onClick={() => !contieneAttiva && apriChiudi(g.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-colors ${contieneAttiva ? 'bg-bordeaux-50 text-bordeaux-800' : 'text-gray-800 hover:bg-gray-100'}`}>
                <span className={`flex text-left ${g.logo ? 'items-start gap-2' : 'items-center gap-2.5'}`}>
                  {g.logo
                    ? <img src={g.logo} alt="" className="h-6 w-6 shrink-0 rounded-md bg-white object-contain p-px ring-1 ring-gray-200" />
                    : (() => { const I = ICONE_SEZIONI[g.id] || Users; return <span className={`grid h-6 w-6 place-items-center rounded-md ${contieneAttiva ? 'bg-bordeaux-700 text-white' : 'bg-gray-100 text-gray-600'}`}><I className="h-3.5 w-3.5" /></span> })()}
                  {g.interruttore
                    ? <span className="flex flex-col leading-tight"><span className="whitespace-nowrap pt-1 text-[12px]">{g.titolo}</span><span className="mt-1.5 pb-0.5"><StatoSteadyPost guasti={contatori.allarmi || 0} avvisi={contatori.allarmi_gialli || 0} /></span></span>
                    : g.titolo}
                  {!aperto && g.voci.reduce((t, v) => t + (contatori[v.conta] || 0), 0) > 0 && <span className="rounded-full bg-bordeaux-700 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white normal-case tracking-normal">{g.voci.reduce((t, v) => t + (contatori[v.conta] || 0), 0)}</span>}</span>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${aperto ? '' : '-rotate-90'} ${contieneAttiva ? 'opacity-40' : ''} ${g.interruttore ? 'self-start mt-1' : ''}`} />
              </button>
              {g.interruttore && <div className="absolute right-2 bottom-1.5"><InterruttoreSteadyPost puoCambiare={puo(profile, 'marketing')} /></div>}
              </div>
              {aperto && <div className="mt-1 mb-1 ml-5 space-y-0.5 border-l-2 border-gray-200 pl-2">{g.voci.map(v => <NavItem key={v.to} {...v} n={contatori[v.conta] || 0} giallo={contatori[v.conta + '_gialli'] || 0} />)}</div>}
            </div>
          )
        })}
      </nav>

      {/* User */}
      <div className="px-3 py-3 border-t border-gray-100">
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen(v => !v)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 transition-colors"
          >
            <div className="w-8 h-8 bg-brand-100 rounded-full flex items-center justify-center shrink-0">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" />
              ) : (
                <span className="text-brand-700 text-xs font-semibold">
                  {getInitials(profile?.nome, profile?.cognome)}
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <p className="text-sm font-medium text-gray-900 truncate">{fullName(profile)}</p>
              <p className="text-xs text-gray-500 truncate">{profile?.email}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
          </button>

          {userMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-50">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" />
                Esci
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <TraduciArea key={lingua}>
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar desktop */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-gray-200 shrink-0">
        {SidebarContent()}
      </aside>

      {/* Sidebar mobile overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-60 bg-white z-50">
            {SidebarContent()}
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <BarraDashboard titolo={"Area privata"} onMenu={() => setSidebarOpen(true)} />

        {/* Page content */}
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
          {vietata ? (
            <div className="card p-10 text-center max-w-lg mx-auto mt-10">
              <ShieldOff className="w-10 h-10 mx-auto text-gray-300" />
              <p className="mt-3 font-semibold text-gray-900">Non hai accesso a questa sezione</p>
              <p className="text-sm text-gray-500 mt-1">Chiedi a un admin completo di darti il permesso da Team e ruoli.</p>
            </div>
          ) : <div className="mx-auto w-full max-w-[1600px] min-w-0"><Outlet /></div>}
        </main>
      </div>
    </div>
    </TraduciArea>
  )
}
