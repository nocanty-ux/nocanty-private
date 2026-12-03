const {test} = require('node:test');
const assert = require('node:assert/strict');
const {modules,clientModules} = require('./catalog');
const {areaSections, visibleAreaModules, resolveAreaModule} = require('./area-structure');

test('Ogni modulo ha una pagina e le funzioni in preparazione hanno sezioni definite', () => {
 assert.equal(visibleAreaModules('admin',modules,clientModules).length,modules.length);
 for (const [id] of modules) {
  if (['dashboard','coaching'].includes(id)) continue;
  assert.ok(areaSections[id]?.length, id);
  for (const [title,copy,fields] of areaSections[id]) {
   assert.ok(title && copy && fields.length, id);
  }
 }
});
test('Il cliente e il collaboratore ricevono solo la navigazione prevista per il loro ruolo', () => {
 const client = visibleAreaModules('client',modules,clientModules);
 assert.ok(client.every(([id]) => clientModules.has(id)));
 assert.equal(resolveAreaModule('#permessi',client)[0],'dashboard');
 assert.equal(resolveAreaModule('#iscritti',client)[0],'dashboard');
 assert.equal(resolveAreaModule('#coaching',client)[0],'coaching');
 const coach = visibleAreaModules('coach',modules,clientModules);
 assert.equal(resolveAreaModule('#ia',coach)[0],'dashboard');
 assert.equal(resolveAreaModule('#pagina-inesistente',client)[0],'dashboard');
});
