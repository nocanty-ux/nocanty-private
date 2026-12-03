// Gruppi e community: piattaforme, lingue e messaggio per l'amministratore (lo manda Antonio dal suo profilo)
export const PIATTAFORME = {
  facebook: 'Facebook', telegram: 'Telegram', whatsapp: 'WhatsApp', vk: 'VK',
  ok: 'Odnoklassniki', reddit: 'Reddit', linkedin: 'LinkedIn', altro: 'Altro',
}

export const LINGUE_GRUPPI = {
  it: 'Italiano', en: 'Inglese', fr: 'Francese', ru: 'Russo', uk: 'Ucraino',
  ro: 'Rumeno', es: 'Spagnolo', pt: 'Portoghese', sq: 'Albanese',
}

export const STATI_GRUPPO = {
  proposto: { label: "Proposto dall'IA", badge: 'badge-yellow' },
  nostro: { label: 'Gruppo nostro', badge: 'badge-blue' },
  da_contattare: { label: 'Da contattare', badge: 'badge-gray' },
  messaggio_inviato: { label: 'Messaggio inviato', badge: 'badge-yellow' },
  approvato: { label: 'Approvato', badge: 'badge-green' },
  rifiutato: { label: 'Rifiutato', badge: 'badge-red' },
}

const MESSAGGI = {
  it: `Buongiorno, sono Antonio Nocera, business coach a Lugano (nocanty.com).

Scrivo articoli pratici su come capire se un'idea di impresa regge prima di investirci: mercato, clienti, numeri, metodo commerciale. Mi farebbe piacere condividerli nel gruppo «{gruppo}», solo quando esce un articolo nuovo e senza pubblicità. Se lo ritiene utile, posso anche rispondere alle domande dei membri.

Mi dice se è possibile e se ci sono regole da rispettare? Grazie,
Antonio`,
  en: `Hello, I'm Antonio Nocera, a business coach based in Lugano (nocanty.com).

I write practical articles on how to tell whether a business idea holds up before investing in it: market, customers, numbers, sales method. I'd love to share them in "{gruppo}", only when a new article comes out and never as advertising. If you think it helps, I can also answer members' questions.

Would that be possible, and are there any rules I should follow? Thank you,
Antonio`,
}

export const messaggioAmministratore = (gruppo) =>
  (MESSAGGI[gruppo.lingua] || MESSAGGI.it).replace('{gruppo}', gruppo.nome)

// Come si collega ogni piattaforma (aggiornare quando una piattaforma apre o chiude la pubblicazione automatica).
// Aggiornato a novembre 2026.
export const COLLEGAMENTI = [
  { id: 'telegram', nome: 'Telegram', auto: true, nota: 'Gruppi e canali: il bot di Nocanty pubblica da solo post, newsletter, articoli e un consiglio sul metodo a settimana.' },
  { id: 'whatsapp', nome: 'WhatsApp', auto: false, nota: 'I programmi possono scrivere solo in gruppi aziendali creati da loro, con al massimo 8 persone, e mai nei canali: per le community l\'IA prepara il testo e lo pubblichi tu con «Copia e apri».' },
  { id: 'facebook', nome: 'Facebook (gruppi)', auto: false, nota: 'Da aprile 2024 Facebook non permette più di pubblicare nei gruppi con un programma: si pubblica a mano.' },
  { id: 'vk', nome: 'VK', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'ok', nome: 'Odnoklassniki', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'reddit', nome: 'Reddit', auto: false, nota: 'Pubblicazione a mano: le community vietano quasi sempre i post automatici.' },
  { id: 'linkedin', nome: 'LinkedIn (gruppi)', auto: false, nota: 'Pubblicazione a mano.' },
]
