// Tema delle aree riservate: chiaro, scuro o automatico (come il dispositivo). Il sito pubblico resta sempre chiaro.
const CHIAVE = 'mkt-tema'
export const leggiTema = () => { try { return localStorage.getItem(CHIAVE) || 'chiaro' } catch { return 'chiaro' } }
const scuro = t => t === 'scuro' || (t === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
export function applicaTema(t = leggiTema()) {
  document.documentElement.classList.toggle('tema-scuro', !!scuro(t))
}
export function salvaTema(t) {
  try { localStorage.setItem(CHIAVE, t) } catch { /* facoltativo */ }
  applicaTema(t)
}
export function togliTema() { document.documentElement.classList.remove('tema-scuro') }
