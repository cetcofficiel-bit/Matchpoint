// Outil de dev : structure du RENDU d'un wikitext (classes, tableaux, extraits de lignes).
import { parse } from './palmares.mjs';
const wt = process.env.PROBE_WIKITEXT || '{{:Match:ID_2XQaRKnorv_R02-M001}}';
const html = (await parse(wt)).replace(/&#95;/g, '_');
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
console.log('Taille :', html.length);
const counts = {};
for (const m of html.matchAll(/class="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) counts[c] = (counts[c] || 0) + 1;
console.log('Classes :', Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 70).map(([k, v]) => `${k}=${v}`).join(' '));
const rows = html.split(/<tr\b/i).slice(1, 18).map((r) => r.split(/<t[dh]\b/i).slice(1).map((c) => strip(c.slice(c.indexOf('>') + 1)).slice(0, 25)).join(' ¦ '));
console.log('Lignes :\n' + rows.join('\n'));
console.log('Texte :', strip(html).slice(0, 1500));
