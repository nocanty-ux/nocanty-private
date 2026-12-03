-- Nocanty: contenuti propri al posto di quelli di Divorzio Facile.
update public.impostazioni_sito set valore = 'Parliamo agli iscritti e ai potenziali iscritti dell''Academy Nocanty: persone che vogliono imparare a costruire un''impresa con metodo (le 6 fasi del libro «Il problema milionario»: mercato ricco, micronicchia, soluzione, struttura, metodo commerciale, mentalità in azione). Tono da mentore concreto, mai da guru. Cosa offriamo: percorsi, esercizi pratici, confronto con Antonio. Non promettiamo mai guadagni, risultati economici o tempi certi. Niente consigli legali o fiscali, niente nomi di clienti.'
 where chiave = 'linee_editoriali_pro';
update public.impostazioni_sito set valore = $j${
  "facebook":  {"formato": "191x100", "stili": {"foto": 60, "olga": 0, "carosello": 20, "citazione": 20}, "max_caratteri": 600,  "hashtag_n": 3, "hashtag_fissi": "#nocanty #imprenditori", "invito": "Leggi di più su www.nocanty.com", "emoji": "poche", "pro": 0},
  "instagram": {"formato": "4x5",     "stili": {"foto": 50, "olga": 0, "carosello": 30, "citazione": 20}, "max_caratteri": 900,  "hashtag_n": 8, "hashtag_fissi": "#nocanty #imprenditori", "invito": "Link in bio.", "emoji": "poche", "pro": 0},
  "tiktok":    {"formato": "9x16",    "stili": {"foto": 40, "olga": 0, "carosello": 60, "citazione": 0},  "max_caratteri": 300,  "hashtag_n": 4, "hashtag_fissi": "#nocanty", "invito": "Link in bio.", "emoji": "poche", "pro": 0},
  "linkedin":  {"formato": "191x100", "stili": {"foto": 60, "olga": 0, "carosello": 20, "citazione": 20}, "max_caratteri": 1300, "hashtag_n": 3, "hashtag_fissi": "#imprenditorialità #nocanty", "invito": "Approfondisci su www.nocanty.com", "emoji": "nessuna", "pro": 30}}$j$
 where chiave = 'formati_post';
update public.impostazioni_sito set valore = $j${
  "facebook":  {"formato": "191x100", "stili": {"foto": 60, "olga": 0, "carosello": 20, "citazione": 20}, "max_caratteri": 700,  "hashtag_n": 3, "hashtag_fissi": "#nocantyacademy", "invito": "Scopri l'Academy: www.nocanty.com", "emoji": "poche"},
  "instagram": {"formato": "4x5",     "stili": {"foto": 50, "olga": 0, "carosello": 30, "citazione": 20}, "max_caratteri": 900,  "hashtag_n": 8, "hashtag_fissi": "#nocantyacademy", "invito": "Link in bio.", "emoji": "poche"},
  "tiktok":    {"formato": "9x16",    "stili": {"foto": 40, "olga": 0, "carosello": 60, "citazione": 0},  "max_caratteri": 300,  "hashtag_n": 4, "hashtag_fissi": "#nocantyacademy", "invito": "Link in bio.", "emoji": "poche"},
  "linkedin":  {"formato": "191x100", "stili": {"foto": 60, "olga": 0, "carosello": 20, "citazione": 20}, "max_caratteri": 1300, "hashtag_n": 3, "hashtag_fissi": "#nocantyacademy #formazione", "invito": "Scopri l'Academy su www.nocanty.com", "emoji": "nessuna"}}$j$
 where chiave = 'formati_post_pro';
-- Le email ai lettori restano spente finché Antonio non approva i testi Nocanty; restano accese solo gli avvisi allo staff sulle bozze.
update public.email_automatiche set attiva = false where evento not in ('bozza_da_approvare', 'newsletter_da_approvare');
update public.email_automatiche set titolo = replace(replace(titolo, 'Olga', 'Antonio'), 'Benvenuta', 'Benvenuto'), quando = replace(replace(quando, 'Olga', 'Antonio'), 'una donna', 'qualcuno');
