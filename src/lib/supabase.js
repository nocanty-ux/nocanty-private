import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://bpnpqopqmlrjewwunonw.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_Wgpzu8kdLsB9jctmMzvSpA_W7iFaOtH'

// La sessione resta salvata: ricaricando la pagina non si rifà l'accesso.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'nocanty-area' },
})
