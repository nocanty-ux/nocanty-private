import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Liste della newsletter per argomento (Impostazioni marketing → Liste della newsletter). */
export function useListeNewsletter() {
  const { data = [] } = useQuery({
    queryKey: ['liste-newsletter'],
    queryFn: async () => { const { data, error } = await supabase.from('mkt_liste_newsletter').select('*').order('ordine'); if (error) throw error; return data || [] },
  })
  return data
}
