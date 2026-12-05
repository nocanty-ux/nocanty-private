import { CATALOGO_LINGUE } from '@/lib/lingue'

// Gruppi e community: piattaforme, lingue e messaggio per l'amministratore (lo manda Antonio Nocera dal suo profilo)
export const PIATTAFORME = {
  facebook: 'Facebook', telegram: 'Telegram', whatsapp: 'WhatsApp', vk: 'VK',
  ok: 'Odnoklassniki', reddit: 'Reddit', linkedin: 'LinkedIn', altro: 'Altro',
}

// Lingue dei gruppi: tutte quelle del catalogo (Impostazioni marketing → Lingue), nessun elenco fisso
export const LINGUE_GRUPPI = Object.fromEntries(Object.entries(CATALOGO_LINGUE).map(([k, v]) => [k, v.nome]))

export const STATI_GRUPPO = {
  proposto: { label: "Proposto dall'IA", badge: 'badge-yellow' },
  nostro: { label: 'Gruppo nostro', badge: 'badge-blue' },
  da_contattare: { label: 'Da contattare', badge: 'badge-gray' },
  messaggio_inviato: { label: 'Messaggio inviato', badge: 'badge-yellow' },
  approvato: { label: 'Approvato', badge: 'badge-green' },
  rifiutato: { label: 'Rifiutato', badge: 'badge-red' },
}

const MESSAGGI = {
  // [PERSONALIZZA] testo del primo messaggio all'amministratore di un gruppo, nella voce del portavoce:
  // l'installatore scrive un messaggio per ogni lingua attiva (qui due esempi); le lingue senza messaggio usano il primo.
  it: `Buongiorno, sono Antonio Nocera di Nocanty (nocanty.com).

Buongiorno, sono Antonio Nocera, business coach a Lugano (nocanty.com). Scrivo articoli pratici su come capire se un’idea di impresa regge prima di investirci. Mi farebbe piacere condividere i miei articoli nel gruppo «{gruppo}», solo quando ne esce uno nuovo e rispettando le regole del gruppo.

Mi dice se è possibile e se ci sono regole da rispettare? Grazie,
Antonio Nocera`,
  en: `Hello, I'm Antonio Nocera from Nocanty (nocanty.com).

Hello, I am Antonio Nocera, a business coach in Lugano (nocanty.com). I write practical articles on how to tell whether a business idea holds up before investing in it. I'd love to share my articles in "{gruppo}", only when a new one comes out and following the group's rules.

Would that be possible, and are there any rules I should follow? Thank you,
Antonio Nocera`,
}

export const messaggioAmministratore = (gruppo) =>
  (MESSAGGI[gruppo.lingua] || Object.values(MESSAGGI)[0]).replace('{gruppo}', gruppo.nome)

// Come si collega ogni piattaforma (aggiornare quando una piattaforma apre o chiude la pubblicazione automatica).
// Aggiornato a novembre 2026.
export const COLLEGAMENTI = [
  { id: 'telegram', nome: 'Telegram', auto: true, nota: 'Gruppi e canali: il bot di Nocanty pubblica da solo post, newsletter, articoli e un consiglio a settimana.' },
  { id: 'whatsapp', nome: 'WhatsApp', auto: false, nota: 'I programmi possono scrivere solo in gruppi aziendali creati da loro, con al massimo 8 persone, e mai nei canali: per le community l\'IA prepara il testo e lo pubblichi tu con «Copia e apri».' },
  { id: 'facebook', nome: 'Facebook (gruppi)', auto: false, nota: 'Da aprile 2024 Facebook non permette più di pubblicare nei gruppi con un programma: si pubblica a mano.' },
  { id: 'vk', nome: 'VK', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'ok', nome: 'Odnoklassniki', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'reddit', nome: 'Reddit', auto: false, nota: 'Pubblicazione a mano: le community vietano quasi sempre i post automatici.' },
  { id: 'linkedin', nome: 'LinkedIn (gruppi)', auto: false, nota: 'Pubblicazione a mano.' },
]
