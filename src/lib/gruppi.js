// Gruppi e community: piattaforme, lingue e messaggio per l'amministratore (lo manda Olga dal suo profilo)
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
  it: `Buongiorno, sono Olga Gorobets. Anch'io sono una donna straniera che ha affrontato una separazione in Italia, e oggi aiuto altre donne a orientarsi con Divorzio Facile (divorzio-facile.it).

Scrivo guide gratuite e pratiche su separazione, documenti, figli e permesso di soggiorno. Mi farebbe piacere condividerle nel gruppo «{gruppo}», solo quando esce un articolo nuovo e senza pubblicità. Se lo ritiene utile, posso anche rispondere alle domande delle iscritte in una diretta gratuita.

Mi dice se è possibile e se ci sono regole da rispettare? Grazie di cuore,
Olga`,
  en: `Hello, I'm Olga Gorobets. I'm also a foreign woman who went through a separation in Italy, and today I help other women find their way with Divorzio Facile (divorzio-facile.it).

I write free, practical guides on separation, documents, children and residence permits. I'd love to share them in "{gruppo}", only when a new article comes out and never as advertising. If you think it would help, I could also answer members' questions in a free live session.

Would that be possible, and are there any rules I should follow? Thank you so much,
Olga`,
  fr: `Bonjour, je suis Olga Gorobets. Moi aussi, je suis une femme étrangère qui a vécu une séparation en Italie, et aujourd'hui j'aide d'autres femmes à s'orienter avec Divorzio Facile (divorzio-facile.it).

J'écris des guides gratuits et pratiques sur la séparation, les documents, les enfants et le titre de séjour. J'aimerais les partager dans le groupe « {gruppo} », uniquement quand un nouvel article paraît et sans publicité. Si cela vous semble utile, je peux aussi répondre aux questions des membres lors d'un live gratuit.

Est-ce possible, et y a-t-il des règles à respecter ? Merci beaucoup,
Olga`,
  ru: `Здравствуйте, меня зовут Ольга Горобец. Я тоже иностранка и сама прошла через расставание в Италии, а сегодня помогаю другим женщинам разобраться в этом с проектом Divorzio Facile (divorzio-facile.it).

Я пишу бесплатные практические материалы о раздельном проживании, документах, детях и виде на жительство. Мне хотелось бы делиться ими в группе «{gruppo}» — только когда выходит новая статья и без рекламы. Если вы сочтёте это полезным, я могу также ответить на вопросы участниц в бесплатном прямом эфире.

Подскажите, возможно ли это и какие правила нужно соблюдать? Большое спасибо,
Ольга`,
  uk: `Добрий день, мене звати Ольга Горобець. Я теж іноземка й сама пройшла через розлучення в Італії, а сьогодні допомагаю іншим жінкам зорієнтуватися з проєктом Divorzio Facile (divorzio-facile.it).

Я пишу безкоштовні практичні матеріали про розлучення, документи, дітей і посвідку на проживання. Мені хотілося б ділитися ними в групі «{gruppo}» — лише коли виходить нова стаття і без реклами. Якщо вважаєте за корисне, я можу також відповісти на запитання учасниць у безкоштовному прямому ефірі.

Підкажіть, чи це можливо і яких правил слід дотримуватися? Щиро дякую,
Ольга`,
  ro: `Bună ziua, sunt Olga Gorobets. Și eu sunt o femeie străină care a trecut printr-o separare în Italia, iar astăzi ajut alte femei să se orienteze cu Divorzio Facile (divorzio-facile.it).

Scriu ghiduri gratuite și practice despre separare, documente, copii și permisul de ședere. Mi-ar plăcea să le distribui în grupul „{gruppo}”, doar când apare un articol nou și fără publicitate. Dacă vi se pare util, pot răspunde și la întrebările membrelor într-o transmisiune live gratuită.

Îmi spuneți dacă este posibil și dacă există reguli de respectat? Vă mulțumesc din suflet,
Olga`,
  es: `Hola, soy Olga Gorobets. Yo también soy una mujer extranjera que pasó por una separación en Italia, y hoy ayudo a otras mujeres a orientarse con Divorzio Facile (divorzio-facile.it).

Escribo guías gratuitas y prácticas sobre separación, documentos, hijos y permiso de residencia. Me gustaría compartirlas en el grupo «{gruppo}», solo cuando sale un artículo nuevo y sin publicidad. Si le parece útil, también puedo responder a las preguntas de las participantes en un directo gratuito.

¿Me dice si es posible y si hay normas que respetar? Muchas gracias,
Olga`,
  pt: `Olá, sou a Olga Gorobets. Também sou uma mulher estrangeira que passou por uma separação na Itália, e hoje ajudo outras mulheres a se orientarem com o Divorzio Facile (divorzio-facile.it).

Escrevo guias gratuitos e práticos sobre separação, documentos, filhos e autorização de residência. Gostaria de compartilhá-los no grupo «{gruppo}», apenas quando sair um artigo novo e sem publicidade. Se achar útil, também posso responder às perguntas das participantes numa transmissão ao vivo gratuita.

Pode me dizer se é possível e se há regras a respeitar? Muito obrigada,
Olga`,
  sq: `Përshëndetje, jam Olga Gorobets. Edhe unë jam një grua e huaj që ka kaluar një ndarje në Itali, dhe sot ndihmoj gra të tjera të orientohen me Divorzio Facile (divorzio-facile.it).

Shkruaj udhëzues falas dhe praktikë për ndarjen, dokumentet, fëmijët dhe lejen e qëndrimit. Do të më pëlqente t'i ndaja në grupin «{gruppo}», vetëm kur del një artikull i ri dhe pa reklamë. Nëse ju duket e dobishme, mund t'u përgjigjem edhe pyetjeve të anëtareve në një transmetim live falas.

A më thoni nëse është e mundur dhe nëse ka rregulla për t'u respektuar? Ju faleminderit shumë,
Olga`,
}

export const messaggioAmministratore = (gruppo) =>
  (MESSAGGI[gruppo.lingua] || MESSAGGI.it).replace('{gruppo}', gruppo.nome)

// Come si collega ogni piattaforma (aggiornare quando una piattaforma apre o chiude la pubblicazione automatica).
// Aggiornato a novembre 2026.
export const COLLEGAMENTI = [
  { id: 'telegram', nome: 'Telegram', auto: true, nota: 'Gruppi e canali: il bot di Divorzio Facile pubblica da solo post, newsletter, articoli e guide.' },
  { id: 'whatsapp', nome: 'WhatsApp', auto: false, nota: 'I programmi possono scrivere solo in gruppi aziendali creati da loro, con al massimo 8 persone, e mai nei canali: per le community l\'IA prepara il testo e lo pubblichi tu con «Copia e apri».' },
  { id: 'facebook', nome: 'Facebook (gruppi)', auto: false, nota: 'Da aprile 2024 Facebook non permette più di pubblicare nei gruppi con un programma: si pubblica a mano.' },
  { id: 'vk', nome: 'VK', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'ok', nome: 'Odnoklassniki', auto: false, nota: 'Pubblicazione a mano.' },
  { id: 'reddit', nome: 'Reddit', auto: false, nota: 'Pubblicazione a mano: le community vietano quasi sempre i post automatici.' },
  { id: 'linkedin', nome: 'LinkedIn (gruppi)', auto: false, nota: 'Pubblicazione a mano.' },
]
