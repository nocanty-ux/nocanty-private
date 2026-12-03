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
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

// Formatta valuta in EUR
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

// Badge colore per stato appuntamento
export function appointmentStatusBadge(stato) {
  const map = {
    richiesto: { label: 'Richiesto', class: 'badge-yellow' },
    confermato: { label: 'Confermato', class: 'badge-green' },
    annullato: { label: 'Annullato', class: 'badge-red' },
    completato: { label: 'Completato', class: 'badge-blue' },
    rimandato: { label: 'Rimandato', class: 'badge-gray' },
  }
  return map[stato] || { label: stato, class: 'badge-gray' }
}

export function ticketStatusBadge(stato) {
  const map = {
    aperto: { label: 'Aperto', class: 'badge-blue' },
    chiuso: { label: 'Chiuso', class: 'badge-green' },
  }
  return map[stato] || { label: 'Aperto', class: 'badge-blue' }
}

// Badge colore per ruolo
export function roleBadge(role) {
  const map = {
    admin: { label: 'Admin', class: 'badge-purple' },
    manager: { label: 'Manager', class: 'badge-blue' },
    professionista: { label: 'Professionista', class: 'badge-green' },
    cliente: { label: 'Cliente', class: 'badge-yellow' },
    utente: { label: 'Utente', class: 'badge-gray' },
  }
  return map[role] || { label: role, class: 'badge-gray' }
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
