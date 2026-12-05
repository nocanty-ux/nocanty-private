import { perCampo } from '@/lib/fuso'
import { Facebook, Instagram, Linkedin, Music2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'

// Canali social gestiti dal reparto marketing
export const CANALI = {
  facebook: { label: 'Facebook', icona: Facebook, colore: '#1877F2', sfondo: '#e7f0fe' },
  instagram: { label: 'Instagram', icona: Instagram, colore: '#C13584', sfondo: '#fbe7f3' },
  tiktok: { label: 'TikTok', icona: Music2, colore: '#111111', sfondo: '#ececec' },
  linkedin: { label: 'LinkedIn', icona: Linkedin, colore: '#0A66C2', sfondo: '#e6f0f9' },
}

import { CATALOGO_LINGUE } from '@/lib/lingue'
// Etichette di tutte le lingue (per mostrare quella di un contenuto); quelle attive arrivano da useLingueAttive()
export const LINGUE_CONTENUTI = Object.fromEntries(Object.entries(CATALOGO_LINGUE).map(([k, v]) => [k, `${v.bandiera} ${v.sigla}`]))

// Stati comuni ad articoli e post
export const STATI_MKT = {
  bozza: { label: 'Bozza', badge: 'badge-gray' },
  da_approvare: { label: 'Da approvare', badge: 'badge-yellow' },
  programmato: { label: 'Programmato', badge: 'badge-blue' },
  pubblicato: { label: 'Pubblicato', badge: 'badge-green' },
  errore: { label: 'Errore', badge: 'badge-red' },
  scartato: { label: 'Scartato', badge: 'badge-gray' },
}

// Fonti delle visite (contatore interno, senza cookie)
export const FONTI = {
  google: { label: 'Google', colore: '#4285F4' },
  instagram: { label: 'Instagram', colore: '#C13584' },
  facebook: { label: 'Facebook', colore: '#1877F2' },
  tiktok: { label: 'TikTok', colore: '#111111' },
  linkedin: { label: 'LinkedIn', colore: '#0A66C2' },
  youtube: { label: 'YouTube', colore: '#FF0000' },
  whatsapp: { label: 'WhatsApp', colore: '#25D366' },
  diretto: { label: 'Diretto', colore: '#834520' },
  altro: { label: 'Altro', colore: '#9ca3af' },
}

// Supabase restituisce al massimo 1000 righe per richiesta: si legge a pagine (ordine stabile con l'id),
// altrimenti con più di 1000 post i più recenti (e quelli da approvare) non arriverebbero al pannello
async function aPagine(crea) {
  const out = []
  for (let da = 0; ; da += 1000) {
    const { data, error } = await crea().range(da, da + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}

export async function fetchArticoliMkt() {
  return aPagine(() => supabase.from('mkt_articoli_blog')
    .select('id, titolo, slug, stato, lingua, gruppo_id, programmato_il, pubblicato_il, fonte, copertina_url, estratto, pubblico, revisione, immagine_ia')
    .order('programmato_il', { ascending: true, nullsFirst: false }).order('id'))
}

export async function fetchPostSocial() {
  return aPagine(() => supabase.from('mkt_post_social')
    .select('*').order('programmato_il', { ascending: true }).order('id'))
}

export async function fetchVisite(giorni = 30) {
  const da = perCampo(new Date(Date.now() - giorni * 864e5).toISOString()).slice(0, 10) // giorno nel fuso del cliente
  // Un rigo per giorno, pagina e provenienza: in 30-90 giorni si superano facilmente le 1000 righe
  return aPagine(() => supabase.from('mkt_visite_pagine').select('giorno, pagina, fonte, visite').gte('giorno', da)
    .order('giorno').order('pagina').order('fonte'))
}

export async function fetchCanali() {
  const { data, error } = await supabase.from('mkt_canali_social').select('*')
  if (error) throw error
  return data || []
}

export function formatQuando(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' +
    d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
}

export async function fetchIscrizioni(giorni = 30) {
  const da = new Date(Date.now() - giorni * 864e5).toISOString()
  return aPagine(() => supabase.from('mkt_iscrizioni').select('tipo, fonte, pagina, campagna, created_at').gte('created_at', da)
    .order('created_at').order('profile_id'))
}
