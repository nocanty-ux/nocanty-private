// La guida di Marketing SteadyPost: un capitolo per ogni parte del pannello.
// La usano la voce «Guida» del menu (tutti i capitoli, ricerca, «Portami lì», PDF) e il «?» in alto in ogni pagina
// (che apre il capitolo della pagina in cui sei, scelto con «pagine»).
// testo: un paragrafo per riga; le righe che cominciano con «• » sono elenchi.
// aggiunta: il capitolo c'è solo se l'aggiunta è installata.

export const CAPITOLI = [
  {
    id: 'come', titolo: 'In due minuti', immagine: 'menu5',
    pagine: ['marketing/guida'],
    testo: [
      "Il marketing va in 6 passi: Impostazioni, Obiettivi, Produzione, Approvazione, Pubblicazione, Risultati. Il menu segue lo stesso ordine.",
      "L'interruttore accanto a «Marketing SteadyPost» nel menu sceglie la strada. Acceso = Automatico: il direttore marketing IA e il suo team preparano la settimana e tu approvi in Da approvare. Spento = Manuale: crei tu i contenuti nel Calendario e chiedi aiuto all'IA quando vuoi.",
      "In tutti e due i casi SteadyPost pubblica da solo all'orario, misura i risultati e ti avvisa negli Allarmi.",
      'Ogni giorno apri la Console: ti dice cosa aspetta te.',
      'Lo schema qui sotto (lo trovi anche in Console → Dove sei nel percorso) accende i riquadri della strada che hai scelto; un clic apre il passo.',
    ],
    vai: [['Console', '/marketing/console'], ['Calendario', '/marketing/calendario'], ['Da approvare', '/marketing/in-attesa']],
  },
  {
    id: 'settimana', titolo: 'La tua settimana tipo', immagine: 'settimana',
    pagine: [],
    testo: [
      "• venerdì alle 9:00: l'IA studia i risultati e prepara articoli, post, newsletter e post per i gruppi della settimana dopo. Ricevi un avviso.",
      "• Prima dell'orario di uscita: leggi e approvi. Esce solo ciò che è approvato (o i post a basso rischio, se l'approvazione automatica è accesa).",
      '• Dal lunedì: tutto esce da solo, nei giorni e alle ore previste.',
      '• Lunedì mattina: ricevi il riepilogo di Google (quante persone ti hanno trovato e cosa hanno cercato).',
      "Il Calendario mostra ogni contenuto nel suo giorno, con il logo di dove esce e il colore dello stato (da approvare, approvato, già uscito), a settimane o a mesi; con «Piano dell'IA» vedi il piano con il perché di ogni scelta. Un clic su un contenuto ti dice perché è lì e lo apre.",
      "Non vuoi aspettare? In Direttore IA → Il team c'è «Riunione adesso».",
    ],
    vai: [['Calendario', '/marketing/calendario'], ['Da approvare', '/marketing/in-attesa']],
  },
  {
    id: 'approvare', titolo: 'Approvare i contenuti', immagine: 'approvare',
    pagine: ['marketing/in-attesa', 'marketing/secondo/in-attesa', 'marketing/social', 'marketing/secondo/social', 'blog', 'marketing/secondo/blog', 'marketing/calendario'],
    testo: [
      '• Apri Da approvare. Puoi filtrare per tipo (email, blog, gruppi, un social, frasi del giorno) e per data; con il secondo pubblico «Tutti» li mostra insieme.',
      '• Le frasi del giorno si approvano a blocchi di 25 con «Approva tutte»: il sito mostra solo quelle approvate.',
      "• Clicca Anteprima (o la miniatura): vedi il post come uscirà, con il carosello da sfogliare e le lingue. Puoi approvare anche da lì.",
      '• Se serve, Modifica: testo, foto (Cambia foto), data e ora. Un articolo si approva in tutte le lingue con un clic.',
      '• Approva o Scarta.',
      "Ogni contenuto ha la sua ora di uscita: approvalo prima. Se lo approvi dopo, esce al primo orario libero.",
      "I post con l'etichetta verde «basso rischio» (consigli, domande, rimandi agli articoli) escono anche se non fai in tempo, se l'approvazione automatica è accesa: in Post social li vedi con «approvato in automatico». Articoli e newsletter aspettano sempre te.",
      'Anche in Automatico puoi spostare un post (Post social → Modifica → «Esce il») e aggiungere contenuti tuoi: l\'IA non li tocca e li conta nei limiti della settimana.',
    ],
    vai: [['Da approvare', '/marketing/in-attesa'], ['Post social', '/marketing/social'], ['Articoli del blog', '/blog']],
  },
  {
    id: 'segnali', titolo: 'I tre segnali e la Panoramica',
    pagine: ['$', 'panoramica'],
    testo: [
      '• Bersaglio verde: traguardi e novità degli ultimi 30 giorni.',
      '• Triangolo giallo: cose da fare entro 48 ore.',
      '• Megafono rosso: cose da fare entro 24 ore, o qualcosa di rotto.',
      'Clicca una voce per andare dritto alla cosa da fare. Anche il menu laterale mostra un numerino accanto a ogni voce con cose aperte.',
    ],
    vai: [['Panoramica', '']],
  },
  {
    id: 'automatico', titolo: 'Automatico o manuale', immagine: 'spento2',
    pagine: ['marketing/intelligenza-artificiale'],
    testo: [
      "C'è un solo interruttore, nel menu accanto a «Marketing SteadyPost».",
      "• Automatico (acceso, pallino verde): ogni venerdì alle 9:00 il direttore marketing riunisce il team e prepara la settimana, entro i limiti che fissi tu (articoli a settimana, newsletter, post al giorno per ogni social). Tu approvi in Da approvare.",
      "• Manuale (spento, pallino grigio): la riunione non parte da sola. Nel Calendario crei tu post, articoli e newsletter e SteadyPost li pubblica. Il team lavora quando glielo chiedi: in Chat («scrivi un post per giovedì»), con «Esegui ora» o con «Scrivi la bozza con l'IA» nel Nuovo post social.",
      'Sempre automatico, acceso o spento: quello che approvi esce all\'orario, le email automatiche partono, la newsletter programmata viene inviata, Allarmi e statistiche si aggiornano.',
      "In Impostazioni → Intelligenza artificiale scegli di cosa si occupa l'IA, social per social (per esempio TikTok a mano): ciò che spegni lo prepari tu nel Calendario.",
      "Se l'IA lavora con l'abbonamento Claude, il team lavora con il compito programmato del tuo account Claude, che gira ogni ora: il direttore risponde in chat al giro successivo.",
    ],
    vai: [['Direttore IA', '/marketing/ia'], ['Intelligenza artificiale', '/marketing/intelligenza-artificiale']],
  },
  {
    id: 'direttore', titolo: 'Il direttore marketing e il team', immagine: '',
    pagine: ['marketing/ia', 'marketing/ia/team', 'marketing/ia/regole', 'marketing/ia/percorso', 'marketing/ia/lavori'],
    testo: [
      "Il tuo interlocutore è il direttore marketing: coordina gli specialisti e ti risponde. In Direttore IA → Chat vedi, parola per parola, quello che si dice il team.",
      "• Il team: Data Analyst (numeri e cosa funziona), Competitor Analyst (i concorrenti, una volta al mese), Social Manager (post social, gruppi, frasi), SEO Specialist (articoli), Email Manager (newsletter), Advertising Manager (campagne, con l'aggiunta), Brand Controller (rilegge tutto prima che arrivi a te). Graphic Designer (immagini create con l\'IA, se le scegli in Impostazioni → Intelligenza artificiale → Immagini dei post); Video Creator è in sviluppo.",
      "• La riunione della settimana: il Data Analyst apre con i numeri, il direttore decide la strategia e dà un compito a ogni specialista, gli specialisti preparano, il Brand Controller rilegge e fa rifare quello che non va, il direttore ti scrive il riepilogo.",
      "• In chat puoi chiedere («quanti contatti questa settimana?») e dare ordini («questa settimana spingi…», «scrivi un post per giovedì», «niente post la domenica»). I contenuti che chiedi arrivano in Da approvare; soldi, limiti, obiettivi, regole fisse e Automatico/Manuale aspettano il tuo Sì.",
      "• Puoi scrivergli anche da Telegram o WhatsApp: scegli il canale nella colonna a destra della Chat (con WhatsApp, manda poi il codice che vedi lì dal tuo telefono). Le decisioni arrivano con i pulsanti Sì / No.",
      "• Il team: ogni specialista si accende o si spegne, «Esegui ora» lo fa lavorare subito (anche in Manuale). Gruppi: scegli ogni quanto cercarne di nuovi.",
      "• Regole e istruzioni: le regole fisse valgono sempre (tra queste i post a basso rischio che escono da soli se nessuno li approva); le istruzioni valgono per la prossima riunione.",
      "• Percorso: settimana per settimana cosa ha imparato il direttore, cosa prova, com'è andata. Lavori: tutto quello che il team ha fatto o chiesto, con l'esito (anche quello che non è riuscito).",
    ],
    vai: [['Chat', '/marketing/ia'], ['Il team', '/marketing/ia/team'], ['Lavori', '/marketing/ia/lavori']],
  },
  {
    id: 'bocciati', titolo: 'Post bocciati ed esperienza', immagine: '',
    pagine: ['marketing/ia/bocciati', 'marketing/ia/esperienza'],
    testo: [
      "Il Brand Controller rilegge ogni contenuto prima che arrivi in Da approvare. Se qualcosa non va (promesse, prezzi non veri, parole vietate, tono sbagliato) lo boccia e lo specialista lo rifà.",
      "• In Post bocciati vedi prima e dopo, il motivo e la lezione proposta. «Bocciatura giusta»: la lezione entra nell'esperienza dello specialista, che non ripete l'errore. «Andava bene»: impara il Brand Controller. Puoi correggere la lezione prima di confermare.",
      "• Anche quando scarti un contenuto in Da approvare puoi scrivere perché: il motivo diventa una lezione per chi l'ha scritto.",
      "• In Esperienza trovi tutte le lezioni, specialista per specialista: le leggi, le correggi, le spegni o le cancelli, e ne aggiungi di tue.",
    ],
    vai: [['Post bocciati', '/marketing/ia/bocciati'], ['Esperienza', '/marketing/ia/esperienza']],
  },
  {
    id: 'dna', titolo: 'DNA aziendale e collegamento CRM', immagine: '',
    pagine: ['marketing/dna', 'marketing/crm'],
    testo: [
      "Il DNA aziendale (Impostazioni → DNA aziendale) è la memoria del team: prodotti, prezzi e offerte, clienti ideali, obiezioni, storia e valori, documenti, e fino a 5 concorrenti. Prezzi, sconti e promesse escono solo se sono scritti qui.",
      "Il collegamento CRM (Impostazioni → Collegamento CRM) passa al tuo CRM i risultati del marketing senza toccare il suo software:",
      "• API: il CRM chiede contatti, risultati e campagne con una chiave (la vedi una volta sola).",
      "• Invii automatici: a ogni iscrizione o contatto nuovo SteadyPost lo manda subito all'indirizzo del CRM, firmato. Vanno bene anche Zapier, Make o HubSpot.",
    ],
    vai: [['DNA aziendale', '/marketing/dna'], ['Collegamento CRM', '/marketing/crm']],
  },
  {
    id: 'allarmi', titolo: 'Allarmi', immagine: 'allarmi',
    pagine: ['allarmi'],
    testo: [
      'Il cerchio in alto dice quanti ingranaggi funzionano (per esempio 18/22). Ogni riga ha un colore:',
      '• Verde: funziona.',
      '• Giallo: da guardare (per esempio un permesso social che scade tra pochi giorni).',
      '• Rosso: rotto. A destra trovi Cosa fare e il tasto Apri.',
      '• Grigio: spento per scelta.',
      'Quando qualcosa diventa rosso ricevi un solo avviso; quando si risolve, il guasto si chiude da solo e ricevi «risolto».',
      'Se il rimedio parla di chiavi, server o codice, chiama chi ti ha installato SteadyPost.',
    ],
    vai: [['Allarmi', '/allarmi']],
  },
  {
    id: 'console', titolo: 'Console', immagine: 'console',
    pagine: ['marketing/console', 'marketing/percorso', 'marketing/flusso'],
    testo: [
      'La Console mostra in una pagina sola lo stato di tutto: social collegati, contenuti in arrivo, email, guasti.',
      'La scheda «Flusso del marketing» mostra il percorso di un contenuto dall\'IA al social, con il punto in cui si trova ogni cosa.',
    ],
    vai: [['Console', '/marketing/console']],
  },
  {
    id: 'social', titolo: 'Collegare i social',
    pagine: ['marketing/canali', 'marketing/collegamenti'],
    testo: [
      '• Premi Collega con Facebook (o LinkedIn, TikTok): si apre il social, accedi, scegli la pagina e torni qui già collegato. Instagram si collega insieme a Facebook. Se le app dei social non sono pronte, usa A mano.',
      '• Scegli in che lingue pubblicare. Con un profilo per ogni lingua, collegali uno per uno con Aggiungi un altro profilo: la tabella Dove escono i post mostra quale profilo riceve quali post.',
      "• Dopo un nuovo collegamento premi Crea i post di questa settimana: l'IA li prepara in pochi minuti.",
      '• Quando un permesso sta per scadere, Allarmi diventa giallo: premi Ricollega.',
      '• Un post in errore mostra il motivo: correggi e premi Riprova.',
    ],
    vai: [['Canali social', '/marketing/canali']],
  },
  {
    id: 'newsletter', titolo: 'Newsletter e iscritti',
    pagine: ['marketing/email', 'newsletter', 'marketing/secondo/newsletter'],
    testo: [
      "Chi si iscrive dal sito riceve subito un'email per confermare: finché non conferma non riceve newsletter (doppio consenso). L'elenco è in Contenuti → Iscritti.",
      '• Le liste si gestiscono in Impostazioni → Basi → Liste della newsletter.',
      '• Per scrivere una newsletter a mano: Contenuti → Newsletter → Nuova email, scegli lista, lingue, data e ora.',
      '• Prima di approvare premi Invia una prova a me.',
      '• Chi riceve può scegliere le liste o cancellarsi dal link in fondo a ogni email.',
    ],
    vai: [['Newsletter', '/marketing/email'], ['Iscritti', '/newsletter']],
  },
  {
    id: 'email', titolo: 'Email automatiche',
    pagine: ['marketing/email-automatiche', 'marketing/secondo/benvenuto'],
    testo: [
      'In Impostazioni → Email automatiche trovi le email che partono da sole: guida gratuita, invito alla newsletter, serie di benvenuto, riepilogo degli articoli, avvisi; con le aggiunte anche passaparola e secondo pubblico.',
      "La guida gratuita è accesa da subito; le altre le accendi dopo averle lette. Le email di conferma (doppio consenso) partono sempre.",
      'Torna al testo suggerito annulla le tue modifiche.',
    ],
    vai: [['Email automatiche', '/marketing/email-automatiche']],
  },
  {
    id: 'gruppi', titolo: 'Gruppi e community',
    pagine: ['marketing/gruppi', 'marketing/secondo/gruppi'],
    testo: [
      "• Trovati dall'IA: gruppi proposti ogni settimana. Accetta li mette tra i tuoi gruppi (la richiesta di ingresso la fai tu dal social). Scarta e non torna più.",
      '• Da pubblicare: post pronti per i gruppi dove non si può pubblicare in automatico. Copia e apri copia il testo e apre il gruppo; incolli e pubblichi, poi premi Fatto. SteadyPost ti avvisa il giorno prima.',
      '• Collegati: gruppi e canali Telegram dove i post escono da soli.',
    ],
    vai: [['Gruppi e community', '/marketing/gruppi']],
  },
  {
    id: 'risultati', titolo: 'Obiettivi e risultati', immagine: 'orari',
    pagine: ['marketing/obiettivi', 'marketing$', 'marketing/statistiche', 'marketing/chi-paga', 'marketing/google', 'marketing/orari'],
    testo: [
      '• Statistiche: visite per pagina e provenienza.',
      '• Google: Search Console e Analytics. I dati di Google arrivano con 2–3 giorni di ritardo.',
      '• Chi paga: da dove arrivano i clienti che pagano.',
      'Cosa funziona: SteadyPost misura ogni post 1 e 3 giorni dopo l\'uscita (persone raggiunte, mi piace, commenti, condivisioni, clic al sito) e impara giorni, orari, formati, toni e argomenti migliori per ogni social.',
      "Nella griglia: verde = rende più della media, rosso = meno, azzurro = orario ancora da provare. In Automatico l'IA usa queste scoperte per 4 post su 5 e ne prova uno nuovo (etichetta «orario in prova»). In Manuale, quando sposti un post, sotto «Esce il» trovi gli orari migliori.",
    ],
    vai: [['Obiettivi e limiti', '/marketing/obiettivi'], ['Cosa funziona', '/marketing/orari']],
  },
  {
    id: 'regole', titolo: "Impostazioni e regole per l'IA",
    pagine: ['marketing/impostazioni', 'marketing/formati', 'marketing/secondo/regole', 'marketing/secondo/formati'],
    testo: [
      "Linee editoriali, parole vietate e formati dei post sono le regole che l'IA rispetta sempre. Più sono precise, meno correggi.",
      "• Intelligenza artificiale: scegli se SteadyPost lavora con l'IA interna (chiave API, si paga a consumo) o con l'abbonamento Claude (un compito programmato nel tuo account).",
      '• Lingue: la prima è la principale, le altre sono traduzioni. Una lingua nuova vale per i contenuti nuovi.',
      '• Ritmo e regole: ore tra i due pubblici, quota del secondo pubblico, ritmo della newsletter.',
      '• Email: da quale indirizzo partono newsletter e avvisi.',
    ],
    vai: [['Impostazioni', '/marketing/impostazioni'], ['Formati dei post', '/marketing/formati']],
  },
  {
    id: 'frasi', titolo: 'Frasi del giorno',
    pagine: ['frasi'],
    testo: [
      "L'IA scrive una frase per ogni giorno dell'anno che viene, in tutte le lingue attive; le approvi in Da approvare a blocchi di 25 e il sito mostra solo quelle approvate (una frase non approvata il suo giorno non esce).",
      "Qui le correggi o le spegni. Dopo un anno l'IA riscrive quelle già uscite; quelle che hai corretto o spento restano.",
    ],
    vai: [['Frasi del giorno', '/frasi']],
  },
  {
    id: 'risorse', titolo: 'Risorse',
    pagine: ['marketing/risorse'],
    testo: ['Audiolibri, testimonianze con consenso e lettere: quello che pubblichi qui il sito lo mostra da solo.'],
    vai: [['Risorse', '/marketing/risorse']],
  },
  {
    id: 'team', titolo: 'Ruoli e notifiche',
    pagine: ['team'],
    testo: [
      'Aggiungi chi lavora con te: scrivi la sua email e scegli il ruolo. Se ha già un account entra subito; altrimenti va sulla pagina di accesso, sceglie «Primo accesso? Crea l\'account» e usa la stessa email.',
      "• Amministratore: vede tutto.",
      "• Collaboratore: vede solo le sezioni che scegli. «Impostazioni e collegamenti» e «Team» le dà solo un amministratore.",
      'Riceve gli avvisi: chi riceve contenuti da approvare, guasti e novità (per email o su Telegram).',
    ],
    vai: [['Ruoli e notifiche', '/team']],
  },
  {
    id: 'secondo', titolo: 'Secondo pubblico', aggiunta: 'secondo_pubblico',
    pagine: ['marketing/secondo', 'marketing/secondo/contatti'],
    testo: [
      'Il secondo pubblico (Academy) ha i suoi contenuti, i suoi profili social (se li scegli) e la sua serie di email.',
      "Chi lascia l'email nella sua pagina del sito riceve subito un'email per confermare: nella lista è «Deve confermare» e diventa «Nuovo» dopo il clic. Solo allora riceve la serie.",
    ],
    vai: [['Contatti', '/marketing/secondo/contatti'], ['Regole e istruzioni', '/marketing/ia/regole?p=secondo']],
  },
  {
    id: 'passaparola', titolo: 'Passaparola', aggiunta: 'passaparola',
    pagine: ['marketing/passaparola'],
    testo: [
      'Ogni persona ha un codice invito. Chi si registra con un codice riceve lo sconto di benvenuto; chi l\'ha invitato riceve il suo premio al primo pagamento dell\'amico.',
      'Il codice vale solo per chi si è appena registrato, una volta sola.',
    ],
    vai: [['Passaparola', '/marketing/passaparola']],
  },
  {
    id: 'recensioni', titolo: 'Recensioni', aggiunta: 'recensioni',
    pagine: ['marketing/recensioni'],
    testo: ['Le recensioni arrivano qui: tu decidi quali pubblicare sul sito.'],
    vai: [['Recensioni', '/marketing/recensioni']],
  },
  {
    id: 'pubblicita', titolo: 'Pubblicità', aggiunta: 'pubblicita',
    pagine: ['marketing/pubblicita'],
    testo: [
      "L'IA propone le campagne a pagamento con gli annunci già scritti. Controlli testi, budget e date e premi Approva e fai partire.",
      'Su Facebook e Instagram la campagna parte da sola; sulle altre piattaforme copi testi e link, la carichi tu e premi Caricata.',
      "Il tetto di spesa del mese e il budget massimo al giorno li decide un amministratore in Pubblicità → Impostazioni. Superato il tetto, nessuna campagna nuova parte e quelle su Meta vanno in pausa: non ripartono da sole, le riaccendi con Riprendi.",
    ],
    vai: [['Pubblicità', '/marketing/pubblicita']],
  },
  {
    id: 'domande', titolo: 'Domande frequenti',
    pagine: [],
    testo: [
      'Un post non è uscito. Guarda Allarmi e la scheda del post: se è in errore c\'è il motivo. Se era «da approvare», non è stato approvato in tempo.',
      "L'IA non ha preparato nulla. Allarmi → Intelligenza artificiale: se è rosso, premi Apri e segui Cosa fare.",
      "Voglio fermare tutto per una settimana. Passa a Manuale con l'interruttore nel menu. Quello che hai già approvato esce comunque: se non vuoi, scartalo in Contenuti. Le email automatiche continuano, a meno che non le spegni.",
      'Voglio aggiungere una lingua. Impostazioni → Basi → Lingue → Aggiungi. Vale per i contenuti nuovi, il passato non si traduce.',
    ],
    vai: [['Allarmi', '/allarmi']],
  },
]

/** I capitoli da mostrare, secondo le aggiunte installate (null = ancora da leggere: si mostrano quelli di base). */
export function capitoliVisibili(aggiunte) {
  return CAPITOLI.filter(c => !c.aggiunta || (aggiunte || []).includes(c.aggiunta))
}

/** Il capitolo della pagina aperta: percorso relativo al pannello (es. «marketing/in-attesa»), il più specifico vince. */
export function capitoloDellaPagina(relativo, aggiunte) {
  const r = relativo.replace(/^\/+|\/+$/g, '')
  let migliore = null, lung = -1
  for (const c of capitoliVisibili(aggiunte)) {
    for (const p of c.pagine) {
      // «…$» = solo quella pagina esatta («$» da solo = la Panoramica)
      const esatta = p.endsWith('$'), base = esatta ? p.slice(0, -1) : p
      const tocca = esatta ? r === base : (r === base || r.startsWith(base + '/'))
      const l = base.length
      if (tocca && l > lung) { migliore = c; lung = l }
    }
  }
  return migliore
}
