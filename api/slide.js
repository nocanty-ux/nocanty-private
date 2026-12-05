import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { readFileSync } from 'node:fs'

// Font Inter (licenza OFL) incluso nel progetto: niente dipendenza da Google Fonts
// Logo del cliente (_font/logo.png): se manca, al suo posto c'è il nome del marchio (le immagini escono lo stesso)
let LOGO = null
try { LOGO = 'data:image/png;base64,' + readFileSync(new URL('./_font/logo.png', import.meta.url)).toString('base64') } catch { /* niente logo */ }
const INTER = { 700: readFileSync(new URL('./_font/Inter-Bold.otf', import.meta.url)), 400: readFileSync(new URL('./_font/Inter-Regular.otf', import.meta.url)) }

/**
 * Immagini per i social, generate al volo con i colori di Nocanty.
 * Le usano i post e i caroselli di Instagram, TikTok, Facebook e LinkedIn.
 *
 *   /api/slide?stile=foto&titolo=...&testo=...&foto=https://...&n=1&tot=7&formato=4x5
 *
 * stile (i modelli grafici, l'IA li alterna secondo Impostazioni marketing → Formati dei post):
 *   testo      titolo e testo su sfondo chiaro (anche le slide dei caroselli)
 *   citazione  una frase grande su sfondo scuro
 *   foto       foto vera a tutto schermo con il titolo sopra (foto = indirizzo della foto)
 *   volto       foto di Antonio Nocera con una sua frase (il nome interno «volto» resta quello del kit)
 * formato: 9x16 (TikTok, 1080×1920) · 4x5 (Instagram, 1080×1350) · 1x1 · 191x100 (Facebook/LinkedIn, 1200×628)
 *
 * Il dominio è quello del sito: TikTok accetta solo immagini da domini verificati.
 */

const FORMATI = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080], '191x100': [1200, 628] }
const STILI = ['testo', 'citazione', 'foto', 'volto']
const PRINCIPALE = '#14100e'   // colore principale del marchio (domanda A6)
const ACCENTO = '#834520'         // colore di accento del marchio (domanda A6)
const CREMA = '#fbf4ec'                      // sfondo chiaro neutro

async function font(peso, testo) {
  if (INTER[peso]) return INTER[peso]
  const css = await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans:wght@${peso}&text=${encodeURIComponent(testo)}`).then(r => r.text())
  const url = css.match(/src: url\((.+?)\) format/)?.[1]
  return url ? fetch(url).then(r => r.arrayBuffer()) : null
}

// Le foto si scaricano qui (e non dentro satori) per poterle ritagliare e per non fermare tutto se una foto non risponde
// Solo indirizzi https pubblici: il generatore non deve diventare un modo per far scaricare al server indirizzi interni
function fotoAmmessa(url) {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return false
    const h = u.hostname.toLowerCase()
    return !(h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^[\d.]+$/.test(h) || h.includes(':'))
  } catch { return false }
}
async function immagine(url) {
  if (!fotoAmmessa(url)) return null
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    const tipo = r.headers.get('content-type') || 'image/jpeg'
    if (!tipo.startsWith('image/')) return null
    return `data:${tipo};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`
  } catch { return null }
}

const el = (type, style, children) => ({ type, props: { style, children } })
const img = (src, style) => ({ type: 'img', props: { src, style } })

export default async function handler(req, res) {
  const base = `https://${req.headers.host || 'https://private.nocanty.com'.replace(/^https?:\/\//, '')}`
  const q = new URL(req.url, base).searchParams
  const titolo = (q.get('titolo') || '').slice(0, 140)
  const testo = (q.get('testo') || '').slice(0, 420)
  const n = q.get('n'); const tot = q.get('tot')
  let stile = STILI.includes(q.get('stile')) ? q.get('stile') : 'testo'
  const [w, h] = FORMATI[q.get('formato')] || FORMATI['9x16']
  const piccolo = h < 1000
  const scala = w / 1080
  const s = x => x * scala

  const tuttoIlTesto = `${titolo}${testo}nocanty.com Nocanty Antonio Nocera «»“”—0123456789/`
  const fotoUrl = q.get('foto') ? new URL(q.get('foto'), base).href : stile === 'volto' ? `${base}/volto.jpg` : ''
  const [f7, f4, logo, foto] = await Promise.all([
    font(700, tuttoIlTesto), font(400, tuttoIlTesto),
    Promise.resolve(LOGO), fotoUrl ? immagine(fotoUrl) : null,
  ])
  // Senza foto (non trovata o non indicata) si torna al modello con il testo
  if ((stile === 'foto' || stile === 'volto') && !foto) stile = 'testo'
  const fonts = [f7 && { name: 'Noto', data: f7, weight: 700, style: 'normal' }, f4 && { name: 'Noto', data: f4, weight: 400, style: 'normal' }].filter(Boolean)

  const numero = (colore, bordo) => n && tot
    ? el('div', { display: 'flex', fontSize: s(34), color: colore, fontWeight: 700, padding: `${s(10)}px ${s(26)}px`, borderRadius: 999, border: `${s(3)}px solid ${bordo}` }, `${n}/${tot}`)
    : el('div', { display: 'flex' }, '')
  const logoChip = (sfondo) => el('div', { display: 'flex', backgroundColor: sfondo, borderRadius: s(24), padding: `${s(14)}px ${s(22)}px` }, [
    logo ? img(logo, { height: piccolo ? 60 : s(90), objectFit: 'contain' }) : el('div', { display: 'flex', color: '#fff', fontWeight: 700 }, 'Nocanty'),
  ])
  const piede = (colore, barra) => el('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: s(34), color: colore, fontWeight: 700 }, [
    el('div', { display: 'flex' }, 'nocanty.com'),
    el('div', { display: 'flex', width: s(120), height: s(8), borderRadius: 99, backgroundColor: barra }, ''),
  ])
  const dimTitolo = (grande, medio, corto) => s(piccolo ? corto : titolo.length > 60 ? medio : grande)

  let contenuto
  if (stile === 'foto') {
    contenuto = el('div', { width: '100%', height: '100%', display: 'flex', position: 'relative', fontFamily: 'Noto' }, [
      img(foto, { position: 'absolute', top: 0, left: 0, width: w, height: h, objectFit: 'cover' }),
      el('div', { position: 'absolute', top: 0, left: 0, width: w, height: h, display: 'flex', backgroundImage: 'linear-gradient(180deg, rgba(20,16,14,0.10) 0%, rgba(20,16,14,0.20) 40%, rgba(20,16,14,0.88) 100%)' }, ''),
      el('div', { position: 'absolute', top: 0, left: 0, width: w - s(140), height: h - s(140), display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: `${s(70)}px ${s(70)}px` }, [
        el('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [logoChip('#14100e'), numero('#fff', '#fff')]),
        el('div', { display: 'flex', flexDirection: 'column', gap: s(28) }, [
          titolo ? el('div', { display: 'flex', fontSize: dimTitolo(88, 72, 54), lineHeight: 1.1, fontWeight: 700, color: '#fff' }, titolo) : el('div', { display: 'flex' }, ''),
          testo ? el('div', { display: 'flex', fontSize: s(piccolo ? 30 : 40), lineHeight: 1.4, color: 'rgba(255,255,255,0.92)' }, testo) : el('div', { display: 'flex' }, ''),
          piede('#fff', '#f0d7be'),
        ]),
      ]),
    ])
  } else if (stile === 'volto') {
    const orizzontale = w > h
    const lato = orizzontale ? h : Math.round(w * 0.62)
    contenuto = el('div', { width: '100%', height: '100%', display: 'flex', flexDirection: orizzontale ? 'row' : 'column', backgroundColor: CREMA, fontFamily: 'Noto' }, [
      el('div', { display: 'flex', position: 'relative', width: orizzontale ? lato : w, height: orizzontale ? h : lato }, [
        img(foto, { width: orizzontale ? lato : w, height: orizzontale ? h : lato, objectFit: 'cover', objectPosition: 'center 25%' }),
        el('div', { position: 'absolute', top: s(50), left: s(50), display: 'flex' }, [logoChip('#14100e')]),
      ]),
      el('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: `${s(orizzontale ? 50 : 60)}px ${s(70)}px` }, [
        el('div', { display: 'flex', flexDirection: 'column', gap: s(20) }, [
          el('div', { display: 'flex', fontSize: s(140), lineHeight: 0.6, color: ACCENTO, fontWeight: 700, height: s(70) }, '“'),
          el('div', { display: 'flex', fontSize: s(piccolo ? 40 : (titolo || testo).length > 120 ? 50 : 62), lineHeight: 1.25, fontWeight: 700, color: PRINCIPALE }, titolo || testo),
          el('div', { display: 'flex', fontSize: s(32), color: '#6b5a4e' }, '— Antonio Nocera'),
        ]),
        piede(ACCENTO, ACCENTO),
      ]),
    ])
  } else if (stile === 'citazione') {
    contenuto = el('div', {
      width: w - s(160), height: h - s(180), display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontFamily: 'Noto',
      backgroundColor: PRINCIPALE, backgroundImage: 'radial-gradient(circle at 90% 0%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 55%)',
      padding: `${s(90)}px ${s(80)}px`,
    }, [
      el('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [logoChip('rgba(0,0,0,0.35)'), numero('#f0d7be', '#f0d7be')]),
      el('div', { display: 'flex', flexDirection: 'column', gap: s(30) }, [
        el('div', { display: 'flex', fontSize: s(180), lineHeight: 0.6, color: '#f0d7be', fontWeight: 700, height: s(90) }, '“'),
        el('div', { display: 'flex', fontSize: dimTitolo(84, 70, 52), lineHeight: 1.18, fontWeight: 700, color: '#fff' }, titolo || testo),
        titolo && testo ? el('div', { display: 'flex', fontSize: s(piccolo ? 30 : 40), lineHeight: 1.4, color: '#f0d7be' }, testo) : el('div', { display: 'flex' }, ''),
      ]),
      piede('#f0d7be', '#f0d7be'),
    ])
  } else {
    contenuto = el('div', {
      width: w - s(160), height: h - s(180), display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      backgroundColor: CREMA, backgroundImage: 'radial-gradient(circle at 85% 10%, rgba(240,215,190,1) 0%, rgba(240,215,190,0) 45%), radial-gradient(circle at 10% 95%, rgba(245,228,210,1) 0%, rgba(245,228,210,0) 40%)',
      padding: `${s(90)}px ${s(80)}px`, fontFamily: 'Noto',
    }, [
      el('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [
        logoChip('#14100e'),
        numero(ACCENTO, ACCENTO),
      ]),
      el('div', { display: 'flex', flexDirection: 'column', gap: s(40) }, [
        titolo ? el('div', { display: 'flex', fontSize: dimTitolo(92, 76, 58), lineHeight: 1.12, fontWeight: 700, color: PRINCIPALE }, titolo) : el('div', { display: 'flex' }, ''),
        testo ? el('div', { display: 'flex', fontSize: s(piccolo ? 32 : testo.length > 220 ? 42 : 50), lineHeight: 1.4, color: '#3b2f28' }, testo) : el('div', { display: 'flex' }, ''),
      ]),
      piede(ACCENTO, ACCENTO),
    ])
  }

  try {
    const svg = await satori(contenuto, { width: w, height: h, fonts })
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render().asPng()
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    res.status(200).send(png)
  } catch (e) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.status(500).send('Immagine non generata: ' + e.message)
  }
}
