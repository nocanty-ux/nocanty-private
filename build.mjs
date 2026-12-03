// Copia in dist/ solo i file che servono al browser: test, server locale e documenti restano fuori.
import {cpSync, mkdirSync, rmSync} from 'node:fs';
const files = ['index.html', 'supabase.html', 'area-structure.js', 'catalog.js', 'private-area.css', 'style.css', 'supabase-api.js', 'supabase-config.js', 'supabase-dashboard.js', 'site-helpers.js', 'site-panel.js'];
rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const file of files) cpSync(file, `dist/${file}`);
console.log(`dist: ${files.length} file`);
