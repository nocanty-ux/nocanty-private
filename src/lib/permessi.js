// Sezioni dell'admin che si possono dare a una persona del team
export const SEZIONI = [
  { id: 'calendario', label: 'Calendario' },
  { id: 'assistenza', label: 'Assistenza' },
  { id: 'clienti', label: 'Clienti' },
  { id: 'professionisti', label: 'Professionisti' },
  { id: 'vendite', label: 'Prodotti e vendite' },
  { id: 'contabilita', label: 'Amministrazione e contabilità' },
  { id: 'marketing', label: 'Marketing e blog' },
  { id: 'impostazioni', label: 'Impostazioni sito' },
  { id: 'team', label: 'Team, registri e ruoli' },
]

/** permessi null = admin completo */
export function puo(profile, sezione) {
  if (!profile) return false
  if (profile.role === 'manager') return Array.isArray(profile.permessi) ? profile.permessi.includes(sezione) : ['calendario', 'assistenza', 'clienti', 'professionisti', 'vendite'].includes(sezione)
  if (profile.role !== 'admin') return false
  return !profile.permessi || profile.permessi.includes(sezione)
}
