// Outil de développement : structure des pages Liquipedia (modèles et paramètres).
// Une seule requête « query », conforme aux règles de l'API.
import { templates } from './wikitext.mjs';
const titles = (process.env.PROBE_TITLES || 'VCT/2026/Champions').split('|');
const url = new URL('https://liquipedia.net/valorant/api.php');
url.search = new URLSearchParams({
  action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main',
  redirects: '1', titles: titles.join('|'),
});
const res = await fetch(url, { headers: { 'User-Agent': 'Matchpoint/1.0 (site de fans non commercial; https://github.com/cetcofficiel-bit/Matchpoint)', 'Accept-Encoding': 'gzip' } });
const json = await res.json();
for (const p of json.query?.pages || []) {
  const wt = p.revisions?.[0]?.slots?.main?.content || '';
  console.log(`\n### ${p.title} (${wt.length} car.)${p.missing ? ' ABSENTE' : ''}`);
  const tpls = templates(wt);
  const counts = {};
  for (const t of tpls) counts[t.name] = (counts[t.name] || 0) + 1;
  console.log('Modèles :', Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k}=${v}`).join(' '));
  if (p.title.startsWith('Match:')) console.log('BRUT :', wt.slice(0, 2500).replace(/\n/g, ' ⏎ '));
  const ms = tpls.filter((t) => t.name === 'match');
  for (const m of ms.slice(0, 2)) console.log('MATCH brut :', wt.slice(m.start, Math.min(m.end, m.start + 900)).replace(/\n/g, ' ⏎ '));
  const match = ms.find((t) => Object.keys(t.params).length > 2);
  if (match) console.log('Match, paramètres :', Object.keys(match.params).join(','));
  const map = tpls.find((t) => t.name === 'map');
  if (map) {
    console.log('Map, paramètres :', Object.keys(map.params).join(','));
    console.log('Map t1p1 :', String(map.params.t1p1 || '').slice(0, 300));
  }
  const opp = tpls.find((t) => /opponent$/.test(t.name));
  if (opp) console.log('Opponent :', opp.name, Object.keys(opp.params).join(','));
  console.log('Liens de sous-pages :', [...new Set([...wt.matchAll(/\[\[(\/[^|\]]+)/g)].map((m) => m[1]))].slice(0, 20).join(' '));
  console.log('Transclusions :', [...new Set([...wt.matchAll(/\{\{(:[^|}]+|#section[^}]*)\}\}/g)].map((m) => m[1]))].slice(0, 10).join(' '));
}
