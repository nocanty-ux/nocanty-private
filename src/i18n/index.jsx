// L'area privata di Nocanty è in italiano: queste funzioni tengono compatibili le pagine del kit Pilota.
// t('testo', { chiave: valore }) sostituisce {chiave} nel testo.
export function t(testo, valori) {
  if (!valori || typeof testo !== 'string') return testo
  return testo.replace(/\{(\w+)\}/g, (m, k) => (k in valori ? valori[k] : m))
}
export function useLingua() { return { lingua: 'it', setLingua: () => {}, t } }
export function MenuLingua() { return null }
