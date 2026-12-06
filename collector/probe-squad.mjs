// Outil de dev : montre comment Liquipedia rend les effectifs (tableaux, en-têtes, lignes).
import { parse } from './palmares.mjs';
const teams = (process.env.PROBE_TEAMS || 'Mandatory|Fnatic').split('|');
const wt = teams.map((t, i) => `<div id="mp-squad-${i}">{{#invoke:Lua|invoke|module=Features/Squad/Auto|fn=run|team=${t}|type=player|status=active}}</div>`).join('\n');
const html = await parse(wt);
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
teams.forEach((t, i) => {
  const a = html.indexOf(`id="mp-squad-${i}"`);
  const b = html.indexOf(`id="mp-squad-${i + 1}"`);
  const block = html.slice(a, b > 0 ? b : undefined);
  console.log(`\n### ${t} (${block.length} car.)`);
  console.log('Tables :', [...block.matchAll(/<table\b[^>]*class="([^"]*)"/g)].map((m) => m[1]).join(' | '));
  console.log('Divs à classe :', [...new Set([...block.matchAll(/class="([^"]*(squad|tab|table2|roster)[^"]*)"/gi)].map((m) => m[1]))].slice(0, 15).join(' | '));
  for (const row of block.split(/<tr\b/i).slice(1)) {
    const cells = row.split(/<t[dh]\b/i).slice(1).map((c) => strip(c.slice(c.indexOf('>') + 1)).slice(0, 40));
    console.log('  ', cells.join(' ¦ '));
  }
  if (!/<tr\b/i.test(block)) console.log('  (aucune ligne de tableau) extrait :', strip(block).slice(0, 400));
});
