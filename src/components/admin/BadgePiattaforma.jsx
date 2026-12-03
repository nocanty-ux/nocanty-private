import { Facebook, Send, MessageCircle, Linkedin, MessageSquare, Users } from 'lucide-react'
import { PIATTAFORME } from '@/lib/gruppi'

const STILE = {
  facebook: { Icona: Facebook, colore: '#1877F2', sfondo: '#e7f0fe' },
  telegram: { Icona: Send, colore: '#229ED9', sfondo: '#e3f4fc' },
  whatsapp: { Icona: MessageCircle, colore: '#1da851', sfondo: '#e3f8ea' },
  linkedin: { Icona: Linkedin, colore: '#0A66C2', sfondo: '#e6f0f9' },
  reddit: { Icona: MessageSquare, colore: '#FF4500', sfondo: '#ffece5' },
  vk: { Icona: Users, colore: '#0077FF', sfondo: '#e5f1ff' },
  ok: { Icona: Users, colore: '#EE8208', sfondo: '#fdf0e1' },
  altro: { Icona: Users, colore: '#4b5563', sfondo: '#f3f4f6' },
}

/** Colori del social: bordo e sfondo leggero delle schede dei gruppi */
export const coloreSocial = p => { const { colore, sfondo } = STILE[p] || STILE.altro; return { borderLeft: `4px solid ${colore}`, backgroundColor: sfondo + '66' } }

/** Etichetta colorata con l'icona del social a cui appartiene un gruppo. */
export default function BadgePiattaforma({ piattaforma, extra }) { // eslint-disable-line react/prop-types
  const { Icona, colore, sfondo } = STILE[piattaforma] || STILE.altro
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ backgroundColor: sfondo, color: colore }}>
      <Icona className="h-4 w-4" />{PIATTAFORME[piattaforma] || 'Gruppo'}{extra ? ` · ${extra}` : ''}
    </span>
  )
}
