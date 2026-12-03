import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

// Tutte le lingue che si possono attivare (Impostazioni marketing → Lingue)
export const CATALOGO_LINGUE = {
  it: { bandiera: '🇮🇹', sigla: 'IT', nome: 'Italiano' },
  en: { bandiera: '🇬🇧', sigla: 'EN', nome: 'English' },
  de: { bandiera: '🇩🇪', sigla: 'DE', nome: 'Deutsch' },
  fr: { bandiera: '🇫🇷', sigla: 'FR', nome: 'Français' },
  es: { bandiera: '🇪🇸', sigla: 'ES', nome: 'Español' },
  pt: { bandiera: '🇵🇹', sigla: 'PT', nome: 'Português' },
  ro: { bandiera: '🇷🇴', sigla: 'RO', nome: 'Română' },
  ru: { bandiera: '🇷🇺', sigla: 'RU', nome: 'Русский' },
  uk: { bandiera: '🇺🇦', sigla: 'UK', nome: 'Українська' },
  sq: { bandiera: '🇦🇱', sigla: 'SQ', nome: 'Shqip' },
  ar: { bandiera: '🇸🇦', sigla: 'AR', nome: 'العربية' },
  zh: { bandiera: '🇨🇳', sigla: 'ZH', nome: '中文' },
}
export const LINGUE_PREDEFINITE = ['it', 'en']
export const etichettaBreve = l => (CATALOGO_LINGUE[l] ? `${CATALOGO_LINGUE[l].bandiera} ${CATALOGO_LINGUE[l].sigla}` : (l || '').toUpperCase())
export const etichettaLunga = l => (CATALOGO_LINGUE[l] ? `${CATALOGO_LINGUE[l].bandiera} ${CATALOGO_LINGUE[l].nome}` : (l || '').toUpperCase())

export async function leggiLingueAttive() {
  const { data } = await supabase.from('impostazioni_sito').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  try { const l = JSON.parse(data?.valore || 'null'); return Array.isArray(l) && l.length ? l : LINGUE_PREDEFINITE } catch { return LINGUE_PREDEFINITE }
}

/** Le lingue attive del sito e del marketing, in ordine (la prima è la principale). */
export function useLingueAttive() {
  const { data } = useQuery({ queryKey: ['lingue-attive'], queryFn: leggiLingueAttive, staleTime: 60_000 })
  return data || LINGUE_PREDEFINITE
}
