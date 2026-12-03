// Grafici leggeri (senza librerie): barre affiancate e barre di quota
export const COLORI = { bordeaux: '#AC4F61', pesca: '#E89066', viola: '#826FDC', verde: '#3F9C78', grigio: '#C9C3C6' }

const tondo = max => { if (max <= 4) return 4; const p = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / p) * p }

export function Legenda({ serie }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-gray-500">
      {serie.map(s => <span key={s.k} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.colore }} />{s.label}</span>)}
    </div>
  )
}

/** Barre affiancate: dati = [{...}], serie = [{ k, label, colore }], etichetta(d) = testo sotto la barra */
export function Barre({ dati = [], serie, etichetta, formato = v => v, altezza = 200 }) {
  const ogni = Math.max(1, Math.ceil(dati.length / 12))
  const max = tondo(Math.max(0, ...dati.flatMap(d => serie.map(s => Number(d[s.k] || 0)))))
  const righe = [1, 0.75, 0.5, 0.25, 0]
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-right text-[10px] text-gray-400" style={{ height: altezza }}>
          {righe.map(r => <span key={r} className="leading-none">{formato(Math.round(max * r))}</span>)}
        </div>
        <div className="relative flex-1" style={{ height: altezza }}>
          {righe.map(r => <div key={r} className="absolute inset-x-0 border-t border-dashed border-gray-100" style={{ top: `${(1 - r) * 100}%` }} />)}
          <div className="absolute inset-0 flex items-end gap-1">
            {dati.map((d, i) => (
              <div key={i} className="group relative flex h-full flex-1 items-end justify-center gap-[2px]">
                {serie.map(s => (
                  <div key={s.k} className="w-full max-w-[22px] rounded-t-sm transition-opacity group-hover:opacity-80"
                    style={{ height: `${(Number(d[s.k] || 0) / max) * 100}%`, minHeight: Number(d[s.k]) > 0 ? 2 : 0, background: s.colore }} />
                ))}
                <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg group-hover:block">
                  <div className="font-semibold">{etichetta(d, true)}</div>
                  {serie.map(s => <div key={s.k}>{s.label}: {formato(Number(d[s.k] || 0))}</div>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-8 mt-1.5 flex gap-1 pl-2">
        {dati.map((d, i) => <div key={i} className="flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-gray-400">{i % ogni === 0 ? etichetta(d) : ''}</div>)}
      </div>
    </div>
  )
}

/** Barre di quota orizzontali: voci = [{ label, valore, sotto, colore }] */
export function Quote({ voci = [], formato = v => v }) {
  const tot = voci.reduce((s, v) => s + Number(v.valore || 0), 0) || 1
  return (
    <div className="space-y-3">
      {voci.map(v => (
        <div key={v.label}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-medium text-gray-800">{v.label}{v.sotto && <span className="ml-1.5 text-xs font-normal text-gray-400">{v.sotto}</span>}</span>
            <span className="text-gray-600">{formato(v.valore)} <span className="text-xs text-gray-400">· {Math.round((v.valore / tot) * 100)}%</span></span>
          </div>
          <div className="h-2.5 rounded-full bg-gray-100"><div className="h-2.5 rounded-full" style={{ width: `${(v.valore / tot) * 100}%`, background: v.colore }} /></div>
        </div>
      ))}
    </div>
  )
}

/** Tutti i giorni tra due date (YYYY-MM-DD), per avere il grafico pieno anche nei giorni a zero */
export function giorniTra(da, a) {
  const out = [], d = new Date(da + 'T12:00:00'), fine = new Date(a + 'T12:00:00')
  while (d <= fine) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1) }
  return out
}
export const giornoBreve = (g, lungo) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', lungo ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' })

export function Riquadro({ titolo, sotto, legenda, children }) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-sm font-semibold text-gray-900">{titolo}</h2>{sotto && <p className="text-xs text-gray-400">{sotto}</p>}</div>
        {legenda && <Legenda serie={legenda} />}
      </div>
      {children}
    </div>
  )
}
