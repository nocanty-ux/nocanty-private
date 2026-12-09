# Porta il marketing di Nocanty (Supabase bpnpq…) nello spazio Nocanty di SteadyPost (lyfs…). Una volta sola.
import json, os, sys, urllib.request

TOKEN = os.environ['SUPABASE_ACCESS_TOKEN']
DA, A = 'bpnpqopqmlrjewwunonw', 'lyfsriwuqutpsgsydupw'
SPAZIO = 'a05874af-6eab-42ad-a11a-109a98b0395f'

def sql(progetto, q):
    r = urllib.request.Request(f'https://api.supabase.com/v1/projects/{progetto}/database/query',
        data=json.dumps({'query': q}).encode(), method='POST',
        headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/json', 'User-Agent': 'porta-dati'})
    try:
        return json.load(urllib.request.urlopen(r, timeout=120))
    except urllib.error.HTTPError as e:
        print('ERRORE', progetto, e.code, e.read().decode()[:1500]); sys.exit(1)

def righe(tabella, dove='true'):
    return sql(DA, f"select coalesce(json_agg(t), '[]'::json) j from public.{tabella} t where {dove}")[0]['j']

TABELLE = [  # (tabella, filtro sull'origine, colonne da non copiare)
    ('mkt_liste_newsletter', 'true', []),
    ('mkt_marketing_piani', 'true', []),
    ('mkt_articoli_blog', "slug not like 'articolo-di-esempio%'", []),
    ('mkt_post_social', 'true', []),
    ('mkt_post_numeri', 'true', []),
    ('mkt_campagne_email', 'true', []),
    ('mkt_gruppi_community', 'true', []),
    ('mkt_contatti', 'true', []),
    ('mkt_consensi', 'true', ['id']),
    ('mkt_visite_pagine', 'true', []),
]

parti = ['begin;']
articoli = righe('mkt_articoli_blog', "slug not like 'articolo-di-esempio%'")
coppie = ', '.join(f"('{a['slug']}', '{a['lingua']}')" for a in articoli)
# Gli articoli già presenti in SteadyPost con lo stesso indirizzo vengono sostituiti da quelli di Nocanty
parti.append(f"""update mkt_post_social set articolo_id = null where spazio_id = '{SPAZIO}' and articolo_id in
  (select id from mkt_articoli_blog where spazio_id = '{SPAZIO}' and (slug, lingua) in ({coppie}));
delete from mkt_articoli_blog where spazio_id = '{SPAZIO}' and (slug, lingua) in ({coppie});""")

for tabella, dove, escludi in TABELLE:
    dati = articoli if tabella == 'mkt_articoli_blog' else righe(tabella, dove)
    if not dati:
        continue
    for d in dati:
        d['spazio_id'] = SPAZIO
        for c in escludi:
            d.pop(c, None)
    colonne = [c for c in dati[0].keys()]
    elenco = ', '.join(colonne)
    testo = json.dumps(dati, ensure_ascii=False)
    assert '$porta$' not in testo
    filtro = ''
    if tabella == 'mkt_consensi':
        filtro = f" where not exists (select 1 from mkt_consensi c where c.spazio_id = r.spazio_id and c.email = r.email and c.creato_il = r.creato_il)"
    parti.append(f"insert into public.{tabella} ({elenco}) select {elenco} from jsonb_populate_recordset(null::public.{tabella}, $porta${testo}$porta$::jsonb) r{filtro} on conflict do nothing;")
    print(tabella, len(dati), 'righe lette')

parti.append('commit;')
sql(A, '\n'.join(parti))
conta = sql(A, ' union all '.join(f"select '{t}' t, count(*) n from public.{t} where spazio_id = '{SPAZIO}'" for t, _, _ in TABELLE))
for r in conta:
    print('in SteadyPost:', r['t'], r['n'])
print('Fatto')
