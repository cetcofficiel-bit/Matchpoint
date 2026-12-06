// Outil de développement : affiche la STRUCTURE (noms de modèles et de paramètres,
// sans leurs valeurs) de quelques pages Liquipedia, pour écrire les lecteurs.
// Une seule requête « query », conforme aux règles de l'API.
const titles = (process.env.PROBE_TITLES || 'Team Heretics|Aspas|VCT/2025/Champions|VCT/2027/EMEA Kickoff').split('|');
const url = new URL('https://liquipedia.net/valorant/api.php');
url.search = new URLSearchParams({
  action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main',
  redirects: '1', titles: titles.join('|'),
});
const res = await fetch(url, { headers: { 'User-Agent': 'Matchpoint/1.0 (site de fans non commercial; https://github.com/cetcofficiel-bit/Matchpoint)', 'Accept-Encoding': 'gzip' } });
const json = await res.json();
for (const p of json.query?.pages || []) {
  const wt = p.revisions?.[0]?.slots?.main?.content || '';
  console.log(`\n### ${p.title} (${wt.length} car.)`);
  const out = [];
  for (const m of wt.matchAll(/\{\{\s*([^|{}\n]+?)\s*(\||\}\})/g)) {
    const name = m[1].trim();
    // paramètres nommés directement après ce modèle (jusqu'à 400 caractères)
    const after = wt.slice(m.index, m.index + 400);
    const keys = [...after.matchAll(/\|\s*([a-zA-Z_][\w ]{0,24}?)\s*=/g)].map((k) => k[1]).slice(0, 25);
    out.push(`{{${name}}} ${[...new Set(keys)].join(',')}`);
  }
  const heads = [...wt.matchAll(/^(={2,4})\s*(.+?)\s*\1\s*$/gm)].map((h) => h[2]);
  console.log('Sections :', heads.join(' / '));
  console.log([...new Set(out)].slice(0, 60).join('\n'));
}

// Valeurs de quelques paramètres d'infobox (métadonnées courtes uniquement)
import { templates } from './wikitext.mjs';
const keys = (process.env.PROBE_KEYS || '').split(',').filter(Boolean);
if (keys.length) {
  for (const p of json.query?.pages || []) {
    const wt = p.revisions?.[0]?.slots?.main?.content || '';
    const ib = templates(wt).find((t) => t.name.startsWith('infobox'));
    console.log(`${p.title} :`, JSON.stringify(Object.fromEntries(keys.map((k) => [k, (ib?.params[k] || '').slice(0, 80)]))));
  }
}
