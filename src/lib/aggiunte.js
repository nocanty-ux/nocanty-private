import { createElement as h } from 'react'
import { useQuery } from '@tanstack/react-query'

// Le aggiunte facoltative di Pilota. Ogni aggiunta installata scrive il suo nome in mkt_impostazioni.aggiunte
// (lo fa il file SQL dell'aggiunta): il pannello mostra le sue pagine solo se è installata.
export const AGGIUNTE = {
  secondo_pubblico: 'Secondo pubblico (Academy)',
  passaparola: 'Passaparola',
  recensioni: 'Recensioni',
  pubblicita: 'Campagne a pagamento',
}

export async function leggiAggiunte() {
  // Il marketing è in SteadyPost: nel pannello non ci sono più aggiunte
  return []
}

/** Elenco delle aggiunte installate (null mentre si carica). */
export function useAggiunte() {
  const { data } = useQuery({ queryKey: ['aggiunte'], queryFn: leggiAggiunte, staleTime: 5 * 60_000 })
  return data ?? null
}

/** Mostra il contenuto solo se l'aggiunta è installata. */
export function SeAggiunta({ nome, children }) {
  const aggiunte = useAggiunte()
  if (aggiunte === null) return null
  // Il file è .js (lo cerca controlla-pannello.py con questo nome): niente JSX qui, Vite non lo compilerebbe.
  if (!aggiunte.includes(nome)) return h('div', { className: 'card mx-auto mt-10 max-w-md p-8 text-center' },
    h('p', { className: 'font-semibold text-gray-900' }, `${AGGIUNTE[nome] || nome}: aggiunta non installata`),
    h('p', { className: 'mt-1 text-sm text-gray-500' }, 'Si attiva installando il suo file in database/aggiunte (manuale, «Aggiunte»).'),
  )
  return children
}
