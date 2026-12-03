# Migrazioni

Applicate su Supabase (progetto bpnpqopqmlrjewwunonw), nell'ordine:

1. `20261203a_fondamenta.sql`
2. `20261203b_blog_social_visite.sql`
3. kit_segnaposto_prodotti — tabelle vuote dei prodotti del kit (professionisti, acquisti…), chiuse
4. kit_letture_piano_origine_copertine
5. kit_notifiche
6. kit_email
7. kit_email_automatiche — testi Nocanty, email ai lettori spente
8. kit_risorse_piani_ia
9. kit_gruppi_contatti_guide
10. kit_serie_telegram — serie sulle 6 fasi
11. kit_email_meno_avvisi
12. kit_dopo_iscrizione_passaparola
13. kit_marketing_academy — il pubblico «professionisti» del kit è l'Academy
14. kit_due_pubblici

Il testo esatto di 3-14 è nello storico delle migrazioni di Supabase (Database → Migrations).
15. kit_permessi_service_role — permessi delle funzioni sulle tabelle nuove
- 20261203c_liste_newsletter.sql: liste per argomento + correzione approvazione newsletter
- allarmi_ingranaggi / allarmi_siti / allarmi_stato_siti (MCP, 3 dicembre): tabella controlli_giro, marketing_giro annota le chiamate,
  stato_ingranaggi(), stato_siti(), controlli_siti() ogni 30 minuti (cron nocanty-controlli-siti); df_is_staff(); admin_avvisi e admin_contatori riscritte.
