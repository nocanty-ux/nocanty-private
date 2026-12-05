// Il pannello marketing è in italiano: queste funzioni tengono compatibili le pagine del kit Pilota.
// t('chiave') restituisce il testo italiano della chiave (se c'è), altrimenti il testo così com'è;
// t('testo', { chiave: valore }) sostituisce {chiave} nel testo.
const TESTI = {
  'acc.menu': 'Il tuo account',
  'acc.password': 'Cambia la password',
  'acc.2fa': 'Verifica in due passaggi',
  'acc.tema': 'Aspetto',
  'acc.chiaro': 'Chiaro',
  'acc.scuro': 'Scuro',
  'acc.auto': 'Automatico',
  'acc.esci': 'Esci',
  'acc.salva': 'Salva',
  'acc.pw.nuova': 'Nuova password',
  'acc.pw.ripeti': 'Ripeti la nuova password',
  'acc.pw.corta': 'La password deve avere almeno 8 caratteri.',
  'acc.pw.diverse': 'Le due password non sono uguali.',
  'acc.pw.serve2fa': 'Per cambiare la password inserisci prima il codice della verifica in due passaggi: esci e rientra.',
  'acc.pw.ok': 'Password cambiata',
  'acc.2fa.spiega': "Oltre alla password serve un codice di 6 cifre dall'app di autenticazione sul telefono (per esempio Google Authenticator o Microsoft Authenticator).",
  'acc.2fa.attiva': 'Attiva',
  'acc.2fa.staff': 'Per chi lavora nel pannello la verifica in due passaggi è obbligatoria e non si può togliere.',
  'acc.2fa.togli': 'Togli la verifica in due passaggi',
  'acc.2fa.inizia': 'Attiva la verifica in due passaggi',
  'acc.2fa.passo1': "1. Apri l'app di autenticazione e inquadra il codice QR.",
  'acc.2fa.codice_manuale': 'Oppure scrivi questo codice:',
  'acc.2fa.passo2': "2. Scrivi qui il codice di 6 cifre che vedi nell'app.",
  'acc.2fa.conferma': 'Conferma',
  'acc.2fa.errato': 'Codice sbagliato o scaduto. Riprova con quello nuovo.',
  'acc.2fa.attivata': 'Verifica in due passaggi attivata',
  'acc.2fa.disattivata': 'Verifica in due passaggi tolta',
  'acc.2fa.rientra': 'Per toglierla esci, rientra con il codice e riprova.',
  'acc.2fa.login': "Scrivi il codice di 6 cifre dell'app di autenticazione.",
  'acc.2fa.obbligo': 'Per entrare nel pannello serve la verifica in due passaggi: si attiva una volta sola, in un minuto.',
}
export function t(testo, valori) {
  if (typeof testo !== 'string') return testo
  const base = TESTI[testo] ?? testo
  if (!valori) return base
  return base.replace(/\{(\w+)\}/g, (m, k) => (k in valori ? valori[k] : m))
}
export function useLingua() { return { lingua: 'it', setLingua: () => {}, t } }
export function MenuLingua() { return null }
