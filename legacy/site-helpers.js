// Regole pure per le sezioni del sito portate nell'area privata: date in ora svizzera, indirizzi, controlli dei moduli.
const siteZone = 'Europe/Zurich';

function zoneParts(date) {
 const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone: siteZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
 }).formatToParts(date).map(part => [part.type, part.value]));
 return parts;
}
/** Data per un campo datetime-local, nell'ora di Lugano. */
function toZoneInput(date) {
 const p = zoneParts(date);
 return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** Da un campo datetime-local (ora di Lugano) all'istante vero. Restituisce null se non valido. */
function fromZoneInput(value) {
 const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || '');
 if (!match) return null;
 const [, y, mo, d, h, mi] = match.map(Number);
 const wanted = Date.UTC(y, mo - 1, d, h, mi);
 let guess = wanted;
 for (let i = 0; i < 3; i++) {
  const p = zoneParts(new Date(guess));
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  guess += wanted - shown;
 }
 return Number.isNaN(guess) ? null : new Date(guess);
}
function slugify(text) {
 return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120).replace(/-+$/, '');
}
function articleState(article, now = Date.now()) {
 if (article.status === 'draft') return 'Bozza';
 return new Date(article.publish_at).getTime() > now ? 'In uscita' : 'Pubblicato';
}
/** Stesse regole del pannello del sito. Restituisce le colonne o un messaggio d'errore. */
function articleInput(form) {
 const title = (form.titleIt || '').trim();
 if (!title) return 'Scrivi il titolo in italiano.';
 const slug = slugify(form.slug || title);
 if (!slug) return 'L’indirizzo dell’articolo non è valido.';
 const publishAt = fromZoneInput(form.publishAt);
 if (!publishAt) return 'La data di uscita non è valida.';
 const cover = (form.cover || '').trim();
 if (cover && !cover.startsWith('https://')) return 'L’immagine deve essere un indirizzo che inizia con https://';
 if ((form.excerptIt || '').length > 600 || (form.excerptEn || '').length > 600) return 'Il riassunto supera i 600 caratteri.';
 if (form.status === 'published' && !(form.excerptIt || '').trim()) return 'Per pubblicare serve il riassunto in italiano.';
 const titleEn = (form.titleEn || '').trim();
 return {
  slug, status: form.status === 'published' ? 'published' : 'draft', publish_at: publishAt.toISOString(),
  topic_id: form.topicId || null, title_it: title, excerpt_it: (form.excerptIt || '').trim(), body_it: form.bodyIt || '',
  title_en: titleEn || null, excerpt_en: titleEn ? (form.excerptEn || '').trim() : null, body_en: titleEn ? (form.bodyEn || '') : null,
  cover_image_url: cover || null, is_example: Boolean(form.isExample)
 };
}
const labLocales = [['it', 'Italiano'], ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch']];
const labFields = [['title', 'Nome pubblico', false], ['sector', 'Settore', false], ['problem', 'Problema', true],
 ['summary', 'Opportunità', true], ['stage', 'Stato di sviluppo', false], ['wanted', 'Figura ricercata', false]];
/** Stesse regole del laboratorio sul sito: quattro lingue, sei campi ciascuna. */
function labInput(form) {
 const slug = (form.slug || '').trim();
 if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) return 'Indirizzo non valido: solo lettere minuscole, numeri e trattini.';
 const image = (form.image_url || '').trim();
 const local = /^\/(?!\/)[^\\\s]+$/.test(image);
 let remote = false;
 try { const url = new URL(image); remote = url.protocol === 'https:' && !url.username && !url.password; } catch { remote = false; }
 if (image.length > 500 || !(local || remote)) return 'Immagine non valida: serve un indirizzo https:// o un percorso del sito.';
 const copy = {};
 for (const [locale, language] of labLocales) {
  copy[locale] = {};
  for (const [field, label, long] of labFields) {
   const value = String(form.public_copy?.[locale]?.[field] || '').trim();
   const [min, max] = long ? [10, 1200] : [2, 180];
   if (value.length < min || value.length > max) return `${language} · ${label}: tra ${min} e ${max} caratteri.`;
   copy[locale][field] = value;
  }
 }
 return {slug, public_copy: copy, image_url: image, status: form.status === 'published' ? 'published' : 'draft'};
}
const socialLabels = {linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook', x: 'X', tiktok: 'TikTok'};
const socialStatusLabels = {needs_approval: 'Da approvare', scheduled: 'Programmato', publishing: 'In invio', published: 'Pubblicato', error: 'Errore', expired: 'Scaduto: non approvato in tempo'};
if (typeof module !== 'undefined') module.exports = {toZoneInput, fromZoneInput, slugify, articleState, articleInput, labInput, labLocales, labFields};
