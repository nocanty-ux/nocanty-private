import { hasAnalyticsConsent } from '@/lib/analytics'

/**
 * Google Analytics 4 — si carica SOLO se la visitatrice accetta le statistiche nel banner dei cookie.
 * ID della proprietà «Divorzio Facile» (si può cambiare su Vercel con la variabile VITE_GA4_ID).
 * Senza ID o senza consenso non parte nulla verso Google.
 * IP anonimizzato, niente segnali pubblicitari, niente personalizzazione degli annunci.
 */
const ID = import.meta.env.VITE_GA4_ID || 'G-9KVWJSBSEV'
let caricato = false

function gtag() { window.dataLayer.push(arguments) } // eslint-disable-line prefer-rest-params

export function avviaGA4() {
  if (!ID || caricato || !hasAnalyticsConsent()) return
  caricato = true
  window.dataLayer = window.dataLayer || []
  window.gtag = gtag
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  gtag('js', new Date())
  gtag('config', ID, {
    send_page_view: false, // le pagine le mandiamo noi a ogni cambio di indirizzo
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`
  document.head.appendChild(s)
}

export function paginaGA4(percorso, titolo) {
  if (!caricato || !window.gtag) return
  window.gtag('event', 'page_view', {
    page_location: window.location.origin + percorso,
    page_path: percorso,
    page_title: titolo || document.title,
    language: (percorso.split('/')[1] || '').match(/^(en|fr|ru)$/) ? percorso.split('/')[1] : 'it',
  })
}

export function eventoGA4(nome, parametri = {}) {
  if (!caricato || !window.gtag) return
  window.gtag('event', nome, parametri)
}

// Se la visitatrice revoca il consenso: Google non riceve più dati da questa pagina in poi
export function fermaGA4() {
  if (!caricato || !window.gtag) return
  window.gtag('consent', 'update', { analytics_storage: 'denied' })
}
