// Fuso orario del cliente (domanda C, Europe/Zurich): tutte le date e le ore del pannello sono in questo fuso,
// qualunque sia il fuso del computer di chi lo usa. Così un orario scelto o suggerito è lo stesso per tutto lo staff
// e coincide con quello in cui escono i post.
const SCELTO = 'Europe/Zurich'

function valido(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}
export const FUSO = valido(SCELTO) ? SCELTO : Intl.DateTimeFormat().resolvedOptions().timeZone
const FUSO_BROWSER = Intl.DateTimeFormat().resolvedOptions().timeZone

/** true se chi usa il pannello è in un fuso diverso da quello del cliente (allora si scrive il fuso accanto alle ore) */
export const fusoDiverso = FUSO !== FUSO_BROWSER
/** Etichetta breve del fuso, es. «ora di Rome» */
export const etichettaFuso = `ora di ${FUSO.split('/').pop().replace(/_/g, ' ')}`

// Le funzioni toLocale… di tutte le pagine usano il fuso del cliente (se una pagina ne chiede un altro, vale il suo)
let applicato = false
export function applicaFuso() {
  if (applicato) return
  applicato = true
  for (const m of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
    const originale = Date.prototype[m]
    Date.prototype[m] = function (locale, opzioni) { return originale.call(this, locale, { timeZone: FUSO, ...(opzioni || {}) }) }
  }
}

/** Anno, mese, giorno, ora, minuti e giorno della settimana (1 = lunedì) di un istante, nel fuso del cliente */
export function parti(data = new Date()) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(new Date(data)).map(x => [x.type, x.value]))
  const gs = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }
  return { anno: +p.year, mese: +p.month, giorno: +p.day, ora: +p.hour, minuti: +p.minute, settimana: gs[p.weekday] }
}

/** Istante (ISO) → valore per <input type="datetime-local">, nel fuso del cliente */
export function perCampo(iso) {
  if (!iso) return ''
  const p = parti(iso), z = n => String(n).padStart(2, '0')
  return `${p.anno}-${z(p.mese)}-${z(p.giorno)}T${z(p.ora)}:${z(p.minuti)}`
}

/** Valore di <input type="datetime-local"> (ora del cliente) → istante ISO */
export function daCampo(valore) {
  if (!valore) return null
  const [d, h] = valore.split('T'), [a, me, g] = d.split('-').map(Number), [o, mi] = (h || '00:00').split(':').map(Number)
  const voluto = Date.UTC(a, me - 1, g, o, mi)
  // si corregge per lo scarto del fuso (due passaggi bastano anche nei giorni del cambio d'ora)
  let t = voluto
  for (let i = 0; i < 2; i++) {
    const p = parti(t)
    t += voluto - Date.UTC(p.anno, p.mese - 1, p.giorno, p.ora, p.minuti)
  }
  return new Date(t).toISOString()
}

/** La prossima volta che cade quel giorno della settimana (1 = lunedì) a quell'ora «HH:MM», nel fuso del cliente → valore per il campo */
export function prossimaVolta(giorno, ora) {
  const adesso = parti(), z = n => String(n).padStart(2, '0')
  let diff = (giorno - adesso.settimana + 7) % 7
  const base = new Date(Date.UTC(adesso.anno, adesso.mese - 1, adesso.giorno))
  for (let i = 0; i < 2; i++) {
    const d = new Date(base.getTime() + diff * 864e5)
    const valore = `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}T${ora}`
    if (new Date(daCampo(valore)) > new Date()) return valore
    diff += 7
  }
  return ''
}
