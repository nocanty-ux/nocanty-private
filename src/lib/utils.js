import { FUSO } from '@/lib/fuso'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

// Combina classi Tailwind senza conflitti
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

// Formatta data in italiano
export function formatDate(date, options = {}) {
  if (!date) return '—'
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...options,
  }).format(new Date(date))
}

// Formatta data + ora
export function formatDateTime(date) {
  if (!date) return '—'
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

// Formatta un importo nella valuta del cliente (domanda A9)
export function formatCurrency(amount, currency = 'EUR') {
  if (amount == null) return '—'
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency,
  }).format(amount)
}

// Nome completo da profilo
export function fullName(profile) {
  if (!profile) return '—'
  return `${profile.nome || ''} ${profile.cognome || ''}`.trim() || profile.email
}

// Iniziali per avatar placeholder
export function getInitials(nome, cognome) {
  const n = (nome || '').charAt(0).toUpperCase()
  const c = (cognome || '').charAt(0).toUpperCase()
  return `${n}${c}` || '??'
}

// Truncate testo
export function truncate(str, n = 50) {
  if (!str) return ''
  return str.length > n ? str.substring(0, n) + '...' : str
}

// Calcola tempo fa (es. "2 ore fa")
export function timeAgo(date) {
  if (!date) return ''
  const seconds = Math.floor((new Date() - new Date(date)) / 1000)
  const intervals = [
    { label: 'anno', seconds: 31536000 },
    { label: 'mese', seconds: 2592000 },
    { label: 'giorno', seconds: 86400 },
    { label: 'ora', seconds: 3600 },
    { label: 'minuto', seconds: 60 },
  ]
  for (const interval of intervals) {
    const count = Math.floor(seconds / interval.seconds)
    if (count >= 1) {
      const plural = count > 1
        ? interval.label === 'mese' ? 'mesi'
          : interval.label + 'i'
        : interval.label
      return `${count} ${plural} fa`
    }
  }
  return 'adesso'
}
