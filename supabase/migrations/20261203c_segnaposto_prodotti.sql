-- Tabelle "segnaposto" dei prodotti di Divorzio Facile richieste dal motore marketing del kit.
-- A Nocanty restano vuote e chiuse (RLS senza regole) finché i prodotti Nocanty non le sostituiscono.
create table if not exists public.professionisti (id uuid primary key default gen_random_uuid(), profile_id uuid, tipo text, titolo text, biografia text, citta text, provincia text,
  cause_trattate text[] default '{}', specializzazioni text[] default '{}', listino jsonb default '{}'::jsonb, foto_profilo_url text, pubblicato boolean default false, in_evidenza boolean default false,
  ordine_albo int, stato_verifica text default 'in_attesa', abbonamento_stato text, abbonamento_scadenza timestamptz, created_at timestamptz default now());
create table if not exists public.prodotti (id uuid primary key default gen_random_uuid(), nome text, titolo text, categoria text, prezzo numeric, created_at timestamptz default now());
create table if not exists public.pagamenti (id uuid primary key default gen_random_uuid(), importo numeric, stato text, created_at timestamptz default now());
create table if not exists public.acquisti (id uuid primary key default gen_random_uuid(), cliente_id uuid, prodotto_id uuid, professionista_id uuid, pagamento_id uuid, importo numeric, stato text, acquistato_at timestamptz, created_at timestamptz default now());
create table if not exists public.appuntamenti (id uuid primary key default gen_random_uuid(), cliente_id uuid, professionista_id uuid, acquisto_id uuid, data_ora_inizio timestamptz, stato text, created_at timestamptz default now());
create table if not exists public.tickets (id uuid primary key default gen_random_uuid(), profile_id uuid, titolo text, stato text default 'aperto', created_at timestamptz default now());
create table if not exists public.richieste_contatto (id uuid primary key default gen_random_uuid(), cliente_id uuid, professionista_id uuid, stato text, created_at timestamptz default now());
create table if not exists public.abbonamenti_pagamenti (id uuid primary key default gen_random_uuid(), professionista_id uuid, importo numeric, periodo_al timestamptz, created_at timestamptz default now());
do $$ declare t text; begin foreach t in array array['professionisti','prodotti','pagamenti','acquisti','appuntamenti','tickets','richieste_contatto','abbonamenti_pagamenti'] loop
  execute format('alter table public.%I enable row level security', t); end loop; end $$;
create table if not exists public.messaggi_ticket (id uuid primary key default gen_random_uuid(), ticket_id uuid, mittente_id uuid, testo text, created_at timestamptz default now());
alter table public.messaggi_ticket enable row level security;
alter table public.profiles add column if not exists telefono text;
