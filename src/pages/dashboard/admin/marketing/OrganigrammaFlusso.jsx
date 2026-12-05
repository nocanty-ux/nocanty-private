import { useQuery } from '@tanstack/react-query'
import { Send, Users, MessageCircle } from 'lucide-react'
import { CANALI } from '@/lib/marketing'
import { fetchTutto, statoAdesso, settimane, STATO } from './MarketingFlusso'

/** Organigramma della macchina marketing: ogni pezzo colorato con il suo stato di adesso, e sotto le ultime 8 settimane. */
const COL = {
  ok: { f: '#f0fdf4', b: '#86efac', t: '#14532d', s: '#15803d' },
  attenzione: { f: '#fffbeb', b: '#fcd34d', t: '#78350f', s: '#b45309' },
  fermo: { f: '#fef2f2', b: '#fca5a5', t: '#7f1d1d', s: '#b91c1c' },
  spento: { f: '#f9fafb', b: '#d1d5db', t: '#374151', s: '#6b7280' },
}
function Box({ x, y, w, h = 56, titolo, s }) {
  const [k, testo] = s || ['spento', '…']
  const c = COL[k]
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" fill={c.f} stroke={c.b} strokeWidth="1" />
      <circle cx={x + w - 14} cy={y + 14} r="5" fill={c.s} />
      <text x={x + w / 2} y={y + 22} textAnchor="middle" fontSize="14" fontWeight="600" fill={c.t}>{titolo}</text>
      <text x={x + w / 2} y={y + 41} textAnchor="middle" fontSize="12" fill={c.s}>{testo.length > (w < 260 ? 34 : 42) ? testo.slice(0, w < 260 ? 33 : 41) + '…' : testo}</text>
    </g>
  )
}
// Riquadro piccolo per social e community: icona nel colore del marchio, stato in una riga
function Mini({ x, y, w = 145, h = 78, titolo, icona: Icona, colore, s }) {
  const [k, testo] = s || ['spento', '…']
  const c = COL[k]
  const breve = testo.length > 19 ? testo.slice(0, 18) + '…' : testo
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" fill={c.f} stroke={c.b} strokeWidth="1" />
      <circle cx={x + w - 12} cy={y + 12} r="4.5" fill={c.s} />
      <circle cx={x + w / 2} cy={y + 20} r="13" fill={colore} opacity={k === 'spento' ? 0.35 : 1} />
      <Icona x={x + w / 2 - 8} y={y + 12} width="16" height="16" color="#ffffff" strokeWidth={2} />
      <text x={x + w / 2} y={y + 50} textAnchor="middle" fontSize="13" fontWeight="600" fill={c.t}>{titolo}</text>
      <text x={x + w / 2} y={y + 66} textAnchor="middle" fontSize="11" fill={c.s}>{breve}</text>
    </g>
  )
}
const Linea = ({ d, freccia = true }) => <path d={d} fill="none" stroke="#9ca3af" strokeWidth="1.2" markerEnd={freccia ? 'url(#fr)' : undefined} />

export default function OrganigrammaFlusso() {
  const { data } = useQuery({ queryKey: ['mkt-flusso'], queryFn: fetchTutto, refetchInterval: 120000 })
  const s = data ? statoAdesso(data) : {}
  const righe = data ? settimane(data).slice().reverse() : []
  const fermi = Object.values(s).filter(x => x[0] === 'fermo').length, att = Object.values(s).filter(x => x[0] === 'attenzione').length
  const social = [
    ...Object.entries(CANALI).map(([k, c]) => ({ t: c.label, icona: c.icona, colore: c.colore, s: s[k] })),
    { t: 'Telegram', icona: Send, colore: '#229ED9', s: s.telegram },
    { t: 'Gruppi Facebook', icona: Users, colore: '#1877F2', s: s.gruppiFb },
    { t: 'WhatsApp e altri', icona: MessageCircle, colore: '#25D366', s: s.whatsapp },
  ]
  const altri = [['Blog e sito', s.blog], ['Google (SEO)', s.google], ['Newsletter', s.newsletter], ['Email automatiche', s.email]]
  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-gray-900">Flusso del marketing</p>
        <span className="text-sm text-gray-500">{!data ? 'Controllo…' : fermi ? `· ${fermi} ${fermi === 1 ? 'pezzo fermo' : 'pezzi fermi'}${att ? `, ${att} da migliorare` : ''}` : att ? `· gira, ${att} da migliorare` : '· gira tutto'}</span>
        <div className="ml-auto flex flex-wrap gap-3 text-xs text-gray-500">{Object.entries(STATO).map(([k, x]) => <span key={k} className="inline-flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: x.colore }} />{x.label}</span>)}</div>
      </div>

      <svg viewBox="0 0 1000 730" className="w-full" role="img" aria-label="Organigramma della macchina marketing con lo stato di ogni pezzo">
        <defs><marker id="fr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" /></marker></defs>
        <Box x={230} y={10} w={260} titolo="Compito settimanale (IA)" s={s.lunedi} />
        <Box x={510} y={10} w={260} titolo="Giorni e orari" s={s.tu} />
        <Linea d="M360 66 V86 H500 V104" /><Linea d="M640 66 V86 H500" freccia={false} />
        <Box x={330} y={106} w={340} titolo="Approvi tu, uno a uno" s={s.approva} />
        <Linea d="M500 162 V194" />
        <Box x={330} y={196} w={340} titolo="Giro automatico, ogni 10 minuti" s={s.giro} />
        <Linea d="M500 252 V284" />
        <rect x={20} y={286} width={960} height={196} rx="14" fill="none" stroke="#d1d5db" strokeDasharray="5 4" />
        <text x={40} y={306} fontSize="12" fill="#6b7280">Dove esce</text>
        {social.map((x, i) => <Mini key={x.t} x={28 + i * 136} y={314} w={127} titolo={x.t} icona={x.icona} colore={x.colore} s={x.s} />)}
        {altri.map(([t, st], i) => <Box key={t} x={32 + i * 237} y={406} w={225} titolo={t} s={st} />)}
        <Linea d="M500 482 V514" />
        <Box x={180} y={516} w={300} titolo="Guide gratuite (email lasciate)" s={s.guide} />
        <Box x={520} y={516} w={300} titolo="Iscrizioni" s={s.iscrizioni} />
        <Linea d="M330 572 V592 H500 V610" /><Linea d="M670 572 V592 H500" freccia={false} />
        <Box x={330} y={612} w={340} titolo="Misura: visite, iscrizioni, Google" s={s.misura} />
        <text x={500} y={700} textAnchor="middle" fontSize="12" fill="#6b7280">↻ ogni settimana l'IA rilegge questi numeri e corregge il piano</text>
      </svg>

      <div>
        <p className="text-sm font-semibold text-gray-900 mb-2">Settimana per settimana</p>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
          {righe.map(r => {
            const c = COL[r.stato]
            return (
              <div key={r.da.toISOString()} className="rounded-xl border p-2.5" style={{ backgroundColor: c.f, borderColor: c.b }} title={r.note}>
                <p className="text-xs font-semibold" style={{ color: c.t }}>dal {r.da.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</p>
                <p className="text-[11px] font-medium" style={{ color: c.s }}>{STATO[r.stato].label}</p>
                <p className="mt-1 text-[11px] text-gray-600 leading-snug">{r.creati} creati · {r.usciti} usciti{r.errori ? ` · ${r.errori} errori` : ''}<br />{r.contatti} email · {r.iscrizioni} iscrizioni</p>
                <p className="mt-1 text-[11px] leading-snug" style={{ color: c.s }}>{r.note}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// Console → Flusso del marketing (2.0.1): l'organigramma in una scheda a parte, così il Riepilogo resta immediato
export function PaginaFlusso() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Flusso del marketing</h1>
        <p className="text-sm text-gray-500">Come gira la macchina, pezzo per pezzo, con lo stato di ognuno e la salute settimana per settimana.</p>
      </div>
      <OrganigrammaFlusso />
    </div>
  )
}
