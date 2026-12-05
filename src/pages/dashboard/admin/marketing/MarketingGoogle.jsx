import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, MousePointerClick, Eye, TrendingUp, Users, FileText, Activity, ExternalLink, Settings2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { Barre, Quote, Riquadro, giorniTra, giornoBreve } from '@/components/admin/Grafici'

const SITO = 'https://www.nocanty.com'
// Search Console dà il Paese con il codice a tre lettere: lo si converte in due lettere e il nome lo scrive il browser.
// Elenco neutro dei Paesi più comuni; un codice che non c'è resta in maiuscolo.
const A3 = Object.fromEntries(('aus:au,aut:at,bel:be,bgr:bg,bra:br,can:ca,che:ch,chn:cn,cyp:cy,cze:cz,deu:de,dnk:dk,egy:eg,esp:es,est:ee,fin:fi,fra:fr,gbr:gb,grc:gr,hrv:hr,hun:hu,idn:id,ind:in,irl:ie,isl:is,isr:il,ita:it,jpn:jp,kor:kr,ltu:lt,lux:lu,lva:lv,mex:mx,mlt:mt,nld:nl,nor:no,nzl:nz,pol:pl,prt:pt,rou:ro,svk:sk,svn:si,swe:se,tur:tr,usa:us,zaf:za,arg:ar,chl:cl,col:co,per:pe,are:ae,sau:sa,sgp:sg,tha:th,phl:ph,vnm:vn,mys:my,ukr:ua,srb:rs,bih:ba,alb:al,mkd:mk,mne:me,mda:md,mar:ma,tun:tn,dza:dz,nga:ng,ken:ke').split(',').map(x => x.split(':')))
const nomiPaesi = (() => { try { return new Intl.DisplayNames(['it'], { type: 'region' }) } catch { return null } })()
const nomePaese = c => { const a2 = A3[(c || '').toLowerCase()]; return (a2 && nomiPaesi?.of(a2.toUpperCase())) || (c || '').toUpperCase() }
const DISPOSITIVI = { MOBILE: 'Telefono', DESKTOP: 'Computer', TABLET: 'Tablet' }
const num = n => Math.round(n || 0).toLocaleString('it-IT')
const pct = n => `${((n || 0) * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`
const COL = ['#4285F4', '#834520', '#F9AB00', '#34A853', '#826FDC', '#E89066', '#9ca3af', '#C9C3C6']
const quota = (righe, nome, v) => righe.slice(0, 7).map((r, i) => ({ label: nome(r), valore: v(r), colore: COL[i % COL.length] }))
const pagina = u => (u || '').replace(SITO, '') || '/'

async function carica(giorni) {
  const { data, error } = await supabase.functions.invoke('mkt-google-dati', { body: { giorni } })
  if (error) {
    // mostro il motivo vero che manda la funzione, non il messaggio generico
    let motivo = error.message
    try { const j = await error.context?.json(); motivo = j?.errore || j?.message || j?.msg || motivo } catch { /* niente corpo */ }
    throw new Error(motivo)
  }
  return data
}

/** Marketing → Google: come va il sito su Google (Search Console) e chi lo visita (Google Analytics 4). */
export default function MarketingGoogle() {
  const [giorni, setGiorni] = useState(28)
  const { data, isLoading, error } = useQuery({ queryKey: ['mkt-google', giorni], queryFn: () => carica(giorni), staleTime: 30 * 60 * 1000, retry: false })

  if (data && data.configurato === false) return <DaCollegare />
  const gsc = data?.searchConsole, ga = data?.analytics
  const giorniG = data?.da ? giorniTra(data.da.slice(0, 10), data.a.slice(0, 10)) : []
  const perG = (righe = [], chiave, campi) => { const m = Object.fromEntries(righe.map(r => [chiave(r), r])); return giorniG.map(g => ({ g, ...Object.fromEntries(campi.map(([k, f]) => [k, m[g] ? f(m[g]) : 0])) })) }
  const et = (d, lungo) => giornoBreve(d.g, lungo)

  return (
    <div className="space-y-6">
      <PageHeader title="Google" subtitle="Come ti trovano su Google e chi visita il sito" />
      <div className="flex flex-wrap items-center gap-2">
        {[7, 28, 90].map(g => (
          <button key={g} onClick={() => setGiorni(g)} className={`rounded-full border px-3.5 py-1.5 text-sm ${giorni === g ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700'}`}>Ultimi {g} giorni</button>
        ))}
        {data?.da && <span className="text-xs text-gray-400 ml-2">Google: dal {new Date(data.da).toLocaleDateString('it-IT')} al {new Date(data.a).toLocaleDateString('it-IT')} (i dati arrivano con 2 giorni di ritardo)</span>}
      </div>
      {isLoading && <div className="card p-8 text-center text-sm text-gray-500">Chiedo i dati a Google…</div>}
      {(error || data?.errore) && <div className="card p-5 text-sm text-red-700">{String(error?.message || data.errore)}</div>}

      {gsc && (
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-gray-900 inline-flex items-center gap-2"><Search className="w-4 h-4" style={{ color: '#4285F4' }} />Ricerca Google</h2>
          {gsc.errore ? <div className="card p-4 text-sm text-red-700">{gsc.errore}</div> : <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icona={MousePointerClick} label="Clic da Google" valore={num(gsc.totale.clic)} nota="persone entrate dal motore di ricerca" />
              <Kpi icona={Eye} label="Impressioni" valore={num(gsc.totale.impressioni)} nota="volte che il sito è apparso nei risultati" />
              <Kpi icona={Activity} label="Percentuale di clic" valore={pct(gsc.totale.ctr)} nota="clic ogni 100 impressioni" />
              <Kpi icona={TrendingUp} label="Posizione media" valore={gsc.totale.posizione ? gsc.totale.posizione.toLocaleString('it-IT', { maximumFractionDigits: 1 }) : '—'} nota="1 = primo risultato" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Riquadro titolo="Clic da Google al giorno">
                <Barre dati={perG(gsc.perGiorno, r => r.chiave[0], [['clic', r => r.clic]])} serie={[{ k: 'clic', label: 'Clic', colore: '#4285F4' }]} etichetta={et} altezza={170} />
              </Riquadro>
              <Riquadro titolo="Impressioni al giorno" sotto="Quante volte il sito è apparso nei risultati">
                <Barre dati={perG(gsc.perGiorno, r => r.chiave[0], [['imp', r => r.impressioni]])} serie={[{ k: 'imp', label: 'Impressioni', colore: '#826FDC' }]} etichetta={et} altezza={170} />
              </Riquadro>
              <Riquadro titolo="Da quali paesi" sotto="Impressioni su Google">
                {gsc.paesi.length ? <Quote voci={quota(gsc.paesi, r => nomePaese(r.chiave[0]), r => r.impressioni)} formato={num} /> : <Vuoto />}
              </Riquadro>
              <Riquadro titolo="Con quale dispositivo" sotto="Impressioni su Google">
                {gsc.dispositivi.length ? <Quote voci={quota(gsc.dispositivi, r => DISPOSITIVI[r.chiave[0]] || r.chiave[0], r => r.impressioni)} formato={num} /> : <Vuoto />}
              </Riquadro>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Tabella titolo="Cosa cercano le persone" colonne={['Ricerca', 'Clic', 'Impr.', 'Pos.']}
                righe={gsc.ricerche.map(r => [r.chiave[0], num(r.clic), num(r.impressioni), r.posizione.toFixed(1)])} vuoto="Ancora nessuna ricerca registrata." />
              <Tabella titolo="Pagine trovate su Google" colonne={['Pagina', 'Clic', 'Impr.', 'Pos.']}
                righe={gsc.pagine.map(r => [<a key="l" href={r.chiave[0]} target="_blank" rel="noreferrer" className="hover:underline">{pagina(r.chiave[0])}</a>, num(r.clic), num(r.impressioni), r.posizione.toFixed(1)])} vuoto="Nessuna pagina ancora nei risultati." />
            </div>
          </>}
        </section>
      )}

      {data?.configurato && (
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-gray-900 inline-flex items-center gap-2"><Users className="w-4 h-4" style={{ color: '#F9AB00' }} />Visite al sito (Google Analytics)</h2>
          {!ga ? <div className="card p-4 text-sm text-gray-500">Google Analytics non è ancora collegato (manca il numero della proprietà).</div>
            : ga.errore ? <div className="card p-4 text-sm text-red-700">{ga.errore}</div> : <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Kpi icona={Activity} label="Visite" valore={num(ga.totale.sessioni)} nota="solo chi ha accettato le statistiche" />
                <Kpi icona={Users} label="Persone" valore={num(ga.totale.utenti)} nota="visitatori diversi" />
                <Kpi icona={FileText} label="Pagine viste" valore={num(ga.totale.pagine)} />
                <Kpi icona={TrendingUp} label="Coinvolgimento" valore={pct(ga.totale.coinvolgimento)} nota="visite in cui si è letto davvero" />
              </div>
              {(() => { const sGa = [{ k: 'visite', label: 'Visite', colore: '#F9AB00' }, { k: 'persone', label: 'Persone', colore: '#834520' }]; return (
                <Riquadro titolo="Visite e persone al giorno" legenda={sGa}>
                  <Barre dati={perG(ga.perGiorno, r => r.chiave[0].replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), [['visite', r => r.valori[0]], ['persone', r => r.valori[1]]])} serie={sGa} etichetta={et} />
                </Riquadro>) })()}
              {ga.azioni && <Percorso a={ga.azioni} cta={ga.cta || []} />}
              <div className="grid gap-4 lg:grid-cols-2">
                <Riquadro titolo="Da dove arrivano" sotto="Visite per canale">
                  {ga.canali.length ? <Quote voci={quota(ga.canali, r => r.chiave[0], r => r.valori[0])} formato={num} /> : <Vuoto />}
                </Riquadro>
                <Riquadro titolo="Da quali paesi" sotto="Visite">
                  {ga.paesi.length ? <Quote voci={quota(ga.paesi, r => r.chiave[0], r => r.valori[0])} formato={num} /> : <Vuoto />}
                </Riquadro>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Tabella titolo="Pagine più viste" colonne={['Pagina', 'Viste', 'Persone']} righe={ga.pagine.map(r => [r.chiave[0], num(r.valori[0]), num(r.valori[1])])} />
                <Tabella titolo="Siti e social di provenienza" colonne={['Fonte', 'Visite']} righe={ga.fonti.map(r => [r.chiave[0], num(r.valori[0])])} />
                <Tabella titolo="Lingue" colonne={['Lingua', 'Visite']} righe={ga.lingue.map(r => [r.chiave[0], num(r.valori[0])])} />
              </div>
            </>}
        </section>
      )}
    </div>
  )
}

function Kpi({ icona: Icona, label, valore, nota }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-gray-500 inline-flex items-center gap-2"><Icona className="w-4 h-4" style={{ color: '#834520' }} />{label}</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">{valore}</p>
      {nota && <p className="text-xs text-gray-400 mt-0.5">{nota}</p>}
    </div>
  )
}

function Tabella({ titolo, colonne, righe, vuoto = 'Nessun dato.' }) {
  return (
    <div className="card overflow-hidden">
      <p className="border-b border-gray-100 px-5 py-3 text-sm font-semibold text-gray-900">{titolo}</p>
      {righe.length === 0 ? <p className="p-5 text-sm text-gray-500">{vuoto}</p> : (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-xs text-gray-500"><tr>{colonne.map((c, i) => <th key={c} className={`px-4 py-2 ${i ? 'text-right' : 'text-left'}`}>{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">
              {righe.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`px-4 py-2 ${j ? 'text-right tabular-nums text-gray-700' : 'text-gray-900 max-w-[18rem] truncate'}`}>{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const NOMI_CTA = { iscriviti: 'Iscriviti alla newsletter', guida: 'Scarica la guida', richiesta: 'Presenta la tua idea', pubblico_2: 'Scopri il pubblico Academy', contatti: 'Contatti' }
const NOMI_POS = { home_hero: 'home, in alto', blog: 'blog', pubblico_2: 'pagina Academy' }
// Il percorso dei visitatori: dal clic sui pulsanti all'iscrizione
function Percorso({ a, cta }) {
  // Azioni che il sito Nocanty segnala ad Analytics (solo quelle presenti)
  const passi = [
    ['Clic sui pulsanti principali', a.cta_click], ['Moduli inviati (newsletter, guide, contatti)', a.generate_lead], ['Iscrizioni al prodotto', a.sign_up], ['Acquisti', a.purchase],
  ].filter(([, v]) => v).map(([l, v]) => [l, { persone: v.persone || 0, volte: v.volte || 0 }])
  const max = Math.max(1, ...passi.map(([, v]) => v.persone || v.volte))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Riquadro titolo="Cosa fanno sul sito" sotto="Persone che hanno fatto ogni azione (solo chi ha accettato le statistiche)">
        <div className="space-y-3">
          {passi.map(([l, v]) => (
            <div key={l}>
              <div className="mb-1 flex justify-between text-sm"><span className="text-gray-700">{l}</span><span className="font-medium text-gray-900">{num(v.persone || v.volte)}</span></div>
              <div className="h-2.5 rounded-full bg-gray-100"><div className="h-2.5 rounded-full" style={{ width: `${((v.persone || v.volte) / max) * 100}%`, background: '#834520' }} /></div>
            </div>
          ))}
        </div>
      </Riquadro>
      <Riquadro titolo="Quali pulsanti cliccano" sotto="Clic per pulsante e posizione">
        {cta.length ? <Quote voci={quota(cta, r => `${NOMI_CTA[r.chiave[0]] || r.chiave[0]} · ${NOMI_POS[r.chiave[1]] || r.chiave[1]}`, r => r.valori[0])} formato={num} />
          : <p className="py-10 text-center text-sm text-gray-400">I dati per pulsante compaiono dopo aver registrato in Google Analytics le dimensioni «cta» e «posizione»</p>}
      </Riquadro>
    </div>
  )
}

function Vuoto() { return <p className="py-12 text-center text-sm text-gray-400">Ancora nessun dato</p> }

function DaCollegare() {
  return (
    <div className="space-y-6">
      <PageHeader title="Google" subtitle="Come ti trovano su Google e chi visita il sito" />
      <div className="card p-6 space-y-3 max-w-2xl">
        <p className="font-semibold text-gray-900 inline-flex items-center gap-2"><Settings2 className="w-4 h-4" />Da collegare</p>
        <p className="text-sm text-gray-600">Quando Search Console e Google Analytics sono collegati, qui vedi cosa cercano le persone su Google, in che posizione compare il sito, quante visite arrivano e da dove.</p>
        <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium" style={{ color: '#834520' }}>Apri Search Console <ExternalLink className="w-3.5 h-3.5" /></a>
      </div>
    </div>
  )
}
