const {test} = require('node:test');
const assert = require('node:assert/strict');
const h = require('./site-helpers');

test('Ora di Lugano: andata e ritorno, anche col cambio d’ora', () => {
 assert.equal(h.fromZoneInput('2026-12-04T07:00').toISOString(), '2026-12-04T06:00:00.000Z');
 assert.equal(h.fromZoneInput('2026-07-04T07:00').toISOString(), '2026-07-04T05:00:00.000Z');
 assert.equal(h.toZoneInput(new Date('2026-12-04T06:00:00Z')), '2026-12-04T07:00');
 assert.equal(h.toZoneInput(new Date('2026-07-04T05:00:00Z')), '2026-07-04T07:00');
 assert.equal(h.fromZoneInput('domani'), null);
});

test('Indirizzi e controlli degli articoli', () => {
 assert.equal(h.slugify('Perché un mercato affollato è una buona notizia!'), 'perche-un-mercato-affollato-e-una-buona-notizia');
 assert.equal(h.articleInput({titleIt: ''}), 'Scrivi il titolo in italiano.');
 assert.equal(h.articleInput({titleIt: 'Ciao', publishAt: '2026-12-04T07:00', status: 'published'}), 'Per pubblicare serve il riassunto in italiano.');
 assert.match(h.articleInput({titleIt: 'Ciao', publishAt: '2026-12-04T07:00', cover: 'http://x'}), /https/);
 const ok = h.articleInput({titleIt: 'Ciao mondo', publishAt: '2026-12-04T07:00', status: 'draft', excerptEn: 'x'});
 assert.equal(ok.slug, 'ciao-mondo');
 assert.equal(ok.title_en, null);
 assert.equal(ok.excerpt_en, null);
 assert.equal(h.articleState({status: 'published', publish_at: '2999-01-01T00:00:00Z'}), 'In uscita');
});

test('Controlli del laboratorio', () => {
 const text = {title: 'Progetto', sector: 'Casa', problem: 'Un problema reale', summary: 'Una opportunità vera', stage: 'Idea', wanted: 'Socio'};
 const form = {slug: 'progetto-uno', image_url: '/images/a.jpg', status: 'published', public_copy: {it: text, en: text, fr: text, de: text}};
 assert.equal(h.labInput(form).status, 'published');
 assert.match(h.labInput({...form, slug: 'Non Valido'}), /Indirizzo/);
 assert.match(h.labInput({...form, image_url: 'http://x.it/a.jpg'}), /Immagine/);
 assert.match(h.labInput({...form, public_copy: {...form.public_copy, de: {...text, problem: 'corto'}}}), /Deutsch · Problema/);
});
