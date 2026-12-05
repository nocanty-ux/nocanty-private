import { Facebook, Instagram, Linkedin, Music2, Send, FileText, Mail } from 'lucide-react'

// Il «logo» di dove esce un contenuto: un quadratino col colore del social e la sua icona.
// Vale per i social, per il blog e per la newsletter (così ogni riga del piano e del calendario dice subito dove esce).
const LOGHI = {
  facebook: { icona: Facebook, sfondo: '#1877F2', nome: 'Facebook' },
  instagram: { icona: Instagram, sfondo: '#D62976', nome: 'Instagram' },
  linkedin: { icona: Linkedin, sfondo: '#0A66C2', nome: 'LinkedIn' },
  tiktok: { icona: Music2, sfondo: '#111111', nome: 'TikTok' },
  telegram: { icona: Send, sfondo: '#229ED9', nome: 'Telegram' },
  blog: { icona: FileText, sfondo: '#834520', nome: 'Blog' },
  newsletter: { icona: Mail, sfondo: '#834520', nome: 'Newsletter' },
}

export const nomeDove = dove => LOGHI[dove]?.nome || dove

export default function LogoSocial({ dove, grande = false }) {
  const l = LOGHI[dove] || LOGHI.blog
  const Icona = l.icona
  const lato = grande ? 'h-6 w-6' : 'h-5 w-5'
  return (
    <span title={l.nome} className={`inline-flex shrink-0 items-center justify-center rounded-md ${lato}`} style={{ backgroundColor: l.sfondo }}>
      <Icona className={grande ? 'h-3.5 w-3.5' : 'h-3 w-3'} color="#fff" strokeWidth={2.4} />
    </span>
  )
}
