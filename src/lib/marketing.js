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
  diretto: { label: 'Diretto', colore: '#ac4f61' },
  altro: { label: 'Altro', colore: '#9ca3af' },
}

export async function fetchArticoliMkt() {
  const { data, error } = await supabase.from('articoli_blog')
    .select('id, titolo, slug, stato, lingua, gruppo_id, programmato_il, pubblicato_il, fonte, copertina_url, estratto')
    .order('programmato_il', { ascending: true, nullsFirst: false })
  if (error) throw error
  return data || []
}

export async function fetchPostSocial() {
  const { data, error } = await supabase.from('post_social')
    .select('*').order('programmato_il', { ascending: true })
  if (error) throw error
  return data || []
}

export async function fetchVisite(giorni = 30) {
  const da = new Date(Date.now() - giorni * 864e5).toISOString().slice(0, 10)
  const { data, error } = await supabase.from('visite_pagine').select('giorno, pagina, fonte, visite').gte('giorno', da)
  if (error) throw error
  return data || []
}

export async function fetchCanali() {
  const { data, error } = await supabase.from('canali_social').select('*')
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
  const { data, error } = await supabase.from('iscrizioni_origine').select('tipo, fonte, pagina, campagna, created_at').gte('created_at', da)
  if (error) throw error
  return data || []
}
