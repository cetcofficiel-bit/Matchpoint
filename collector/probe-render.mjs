// Outil de dev : extraits bruts d'un rendu Liquipedia autour de classes données.
import { parse } from './palmares.mjs';
const wt = process.env.PROBE_WIKITEXT || '{{:Match:ID_2XQaRKnorv_R02-M001}}';
const marks = (process.env.PROBE_MARKS || 'match-bm-players-player|match-bm-game-summary|data-tab|match-bm-match-header').split('|');
const html = (await parse(wt)).replace(/&#95;/g, '_');
console.log('Taille :', html.length);
for (const m of marks) {
  const i = html.indexOf(m);
  console.log(`\n=== ${m} (${html.split(m).length - 1} fois) @${i}`);
  if (i >= 0) console.log(html.slice(Math.max(0, i - 300), i + 2600).replace(/\s+/g, ' '));
}
