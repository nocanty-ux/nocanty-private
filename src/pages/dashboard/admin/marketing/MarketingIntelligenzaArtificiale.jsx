import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PlugZap, CheckCircle2, XCircle, Send, Mail, BarChart3, Siren, CalendarClock, ArrowRight } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useAggiunte } from '@/lib/aggiunte'
import { formatQuando } from '@/lib/marketing'
import SezioneIA from '@/components/admin/SezioneIA'
import LogoSocial from '@/components/admin/LogoSocial'
import ImmaginiIA from '@/components/admin/ImmaginiIA'

// Impostazioni → Intelligenza artificiale (1.5.0)
//  1. Connessione: chiave API (crediti) o abbonamento Claude (compito programmato), con «Verifica connessione».
//  2. Di cosa si occupa l'IA: un interruttore per ogni social, blog, newsletter, gruppi, frasi del giorno, annunci.
//     Ciò che l'IA non fa si gestisce a mano nel Calendario, anche in Automatico.
//  3. Cosa va in automatico anche senza IA: sempre attivo, qui solo per sapere dov'è.
const B = '/dashboard/admin'

async function leggi() {
  const { data, error } = await supabase.from('mkt_impostazioni').select('chiave, valore')
    .in('chiave', ['ia_ambito', 'ia_ruoli', 'frasi_del_giorno', 'pubblicita_ia_proposte'])
  if (error) throw error
  const v = Object.fromEntries((data || []).map(r => [r.chiave, r.valore]))
  const json = (x, base) => { try { return { ...base, ...JSON.parse(x || '{}') } } catch { return base } }
  return {
    ambito: json(v.ia_ambito, { facebook: true, instagram: true, linkedin: true, tiktok: true, blog: true, newsletter: true, frasi: true }),
    ruoli: json(v.ia_ruoli, { social: true, gruppi: true, seo: true, email: true, annunci: true }),
    sitoFrasi: v.frasi_del_giorno === 'si', annunci: v.pubblicita_ia_proposte !== 'no',
  }
}

const Interruttore = ({ acceso, onCambio, disabled }) => (
  <button type="button" role="switch" aria-checked={acceso} disabled={disabled} onClick={() => onCambio(!acceso)}
    className={`relative h-3.5 w-8 shrink-0 rounded-full transition-colors ${acceso ? 'bg-emerald-500' : 'bg-gray-300'} disabled:opacity-50`}>
    <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${acceso ? 'left-5' : 'left-0.5'}`} />
  </button>
)

export default function MarketingIntelligenzaArtificiale() {
  const qc = useQueryClient()
  const aggiunte = useAggiunte() || []
  const { data: v } = useQuery({ queryKey: ['mkt-ia-ambito'], queryFn: leggi })
  const scrivi = useMutation({
    mutationFn: async righe => {
      const { error } = await supabase.from('mkt_impostazioni').upsert(righe.map(([chiave, valore]) => ({ chiave, valore, aggiornato_il: new Date().toISOString() })))
      if (error) throw error
    },
    onSuccess: () => { toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['mkt-ia-ambito'] }); qc.invalidateQueries({ queryKey: ['mkt-agente-imp'] }) },
    onError: e => toast.error(e.message),
  })
  const verifica = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('mkt-ia', { body: { azione: 'verifica' } })
      if (error) throw error
      return data
    },
    onError: e => toast.error(`Verifica non riuscita: ${e.message}`),
  })
  const esito = verifica.data

  const COSE = v ? [
    ...['facebook', 'instagram', 'linkedin', 'tiktok'].map(s => ({ id: s, logo: s, nome: s === 'linkedin' ? 'LinkedIn' : s === 'tiktok' ? 'TikTok' : s[0].toUpperCase() + s.slice(1), nota: 'Post della settimana su questo social', acceso: v.ambito[s] !== false, cambia: x => scrivi.mutate([['ia_ambito', JSON.stringify({ ...v.ambito, [s]: x })]]) })),
    { id: 'blog', logo: 'blog', nome: 'Blog', nota: 'Articoli della settimana, in tutte le lingue', acceso: v.ambito.blog !== false, cambia: x => scrivi.mutate([['ia_ambito', JSON.stringify({ ...v.ambito, blog: x })]]) },
    { id: 'newsletter', logo: 'newsletter', nome: 'Newsletter', nota: 'Newsletter della settimana (passano da Da approvare)', acceso: v.ambito.newsletter !== false, cambia: x => scrivi.mutate([['ia_ambito', JSON.stringify({ ...v.ambito, newsletter: x })]]) },
    { id: 'gruppi', logo: 'telegram', nome: 'Gruppi e community', nota: 'Post per i gruppi e ricerca di gruppi nuovi', acceso: v.ruoli.gruppi !== false, cambia: x => scrivi.mutate([['ia_ruoli', JSON.stringify({ ...v.ruoli, gruppi: x })]]) },
    // spenta qui, l'IA non scrive frasi nuove; il sito continua a mostrare quelle approvate (la funzione si spegne in Impostazioni → Basi)
    ...(v.sitoFrasi ? [{ id: 'frasi', logo: 'blog', nome: 'Frasi del giorno', nota: 'Una frase per ogni giorno dell\'anno, da approvare a blocchi. Spenta: l\'IA non ne scrive di nuove, il sito mostra quelle già approvate', acceso: v.ambito.frasi !== false, cambia: x => scrivi.mutate([['ia_ambito', JSON.stringify({ ...v.ambito, frasi: x })]]) }] : []),
    ...(aggiunte.includes('pubblicita') ? [{ id: 'annunci', logo: 'facebook', nome: 'Annunci pubblicitari', nota: 'Proposte di campagne nel piano della settimana', acceso: v.annunci, cambia: x => scrivi.mutate([['pubblicita_ia_proposte', x ? 'si' : 'no']]) }] : []),
  ] : []

  const SENZA_IA = [
    { icona: Send, nome: 'Pubblicazione all\'orario', nota: 'Tutto ciò che è approvato esce da solo, su ogni canale', vai: `${B}/marketing/calendario` },
    { icona: Mail, nome: 'Email automatiche e conferme', nota: 'Benvenuto, guida gratuita, conferme del doppio consenso, avvisi', vai: `${B}/marketing/email-automatiche` },
    { icona: BarChart3, nome: 'Misura dei risultati', nota: 'Ogni post misurato dopo 1 e 3 giorni; numeri della settimana', vai: `${B}/marketing/orari` },
    { icona: Siren, nome: 'Allarmi', nota: 'Social scollegati, permessi in scadenza, invii non partiti', vai: `${B}/allarmi` },
    { icona: CalendarClock, nome: 'Riepilogo del lunedì', nota: 'Email con i numeri di Google (si spegne in Email automatiche)', vai: `${B}/marketing/email-automatiche` },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Intelligenza artificiale" subtitle="Come si collega l'IA, di cosa si occupa, da dove prende le immagini e cosa va avanti da solo anche senza IA." />

      {/* 1. Connessione */}
      <SezioneIA />
      <div className="card p-5 flex flex-wrap items-center gap-4">
        <PlugZap className="h-5 w-5 text-gray-500" />
        <div className="min-w-[220px] flex-1">
          <p className="font-semibold text-gray-900">Verifica connessione</p>
          {!esito && <p className="text-sm text-gray-500">Controlla adesso che l'IA risponda (con la chiave API) o che il compito programmato si faccia vivo (con l'abbonamento).</p>}
          {esito && <p className={`flex items-center gap-1.5 text-sm ${esito.ok ? 'text-emerald-700' : 'text-red-700'}`}>{esito.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{esito.dettaglio}{esito.visto_il && ` Ultimo contatto: ${formatQuando(esito.visto_il)}.`}</p>}
        </div>
        <button type="button" onClick={() => verifica.mutate()} disabled={verifica.isPending} className="btn-secondary text-sm">{verifica.isPending ? 'Verifico…' : 'Verifica connessione'}</button>
      </div>

      {/* 2. Di cosa si occupa l'IA */}
      <div className="card p-5">
        <h2 className="text-base font-semibold text-gray-900">Di cosa si occupa l'IA</h2>
        <p className="text-xs text-gray-500">Vale in Automatico. Ciò che spegni qui l'IA non lo prepara: lo gestisci tu a mano nel Calendario.</p>
        <div className="mt-3 divide-y divide-gray-100">
          {COSE.map(x => (
            <div key={x.id} className="flex items-center gap-3 py-2.5">
              <LogoSocial dove={x.logo} />
              <div className="flex-1">
                <p className={`text-sm font-medium ${x.acceso ? 'text-gray-900' : 'text-gray-400'}`}>{x.nome}</p>
                <p className="text-xs text-gray-500">{x.acceso ? x.nota : x.id === 'frasi' ? "Spenta: l'IA non scrive frasi nuove, il sito mostra quelle già approvate" : 'A mano: lo prepari tu nel Calendario'}</p>
              </div>
              <Interruttore acceso={x.acceso} onCambio={x.cambia} disabled={scrivi.isPending} />
            </div>
          ))}
        </div>
      </div>

      {/* 3. Immagini dei post (Graphic Designer) */}
      <ImmaginiIA />

      {/* 4. Cosa va in automatico anche senza IA */}
      <div className="card p-5">
        <h2 className="text-base font-semibold text-gray-900">Cosa va in automatico anche senza IA</h2>
        <p className="text-xs text-gray-500">Funziona sempre, in Automatico e in Manuale.</p>
        <div className="mt-3 divide-y divide-gray-100">
          {SENZA_IA.map(x => {
            const Icona = x.icona
            return (
              <Link key={x.nome} to={x.vai} className="flex items-center gap-3 py-2.5 hover:bg-gray-50">
                <Icona className="h-4 w-4 text-gray-500" />
                <div className="flex-1"><p className="text-sm font-medium text-gray-900">{x.nome}</p><p className="text-xs text-gray-500">{x.nota}</p></div>
                <span className="text-xs text-emerald-700">sempre attivo</span>
                <ArrowRight className="h-4 w-4 text-gray-300" />
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
