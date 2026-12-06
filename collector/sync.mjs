// Collecteur Matchpoint, lancé une fois par heure par GitHub Actions.
//  1. Liquipedia : tous les matchs (à venir, en cours, terminés récemment), toutes compétitions.
//  2. PandaScore (optionnel) : ajoute logos d'équipes et liens de stream.
//  3. Envoi dans Supabase via mp_ingest, protégé par MP_SYNC_TOKEN.
// Aucune dépendance : Node 18+ suffit.

import { SUPABASE_URL, SUPABASE_KEY } from './config.mjs';
import { fetchLiquipediaHtml, parseCards } from './liquipedia.mjs';
import { loadPandascoreExtras, enrich } from './pandascore.mjs';

const MP_SYNC_TOKEN = process.env.MP_SYNC_TOKEN;
const PANDASCORE_TOKEN = process.env.PANDASCORE_TOKEN;

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}
if (!MP_SYNC_TOKEN) fail('Le secret MP_SYNC_TOKEN est manquant (Settings > Secrets and variables > Actions).');

let html;
try {
  html = await fetchLiquipediaHtml();
} catch (e) {
  fail(e.message);
}

const recentAt = html.indexOf('id="mp-recent"');
const upcomingRows = parseCards(recentAt > 0 ? html.slice(0, recentAt) : html);
const recentRows = recentAt > 0 ? parseCards(html.slice(recentAt)) : [];
const byId = new Map();
for (const r of [...recentRows, ...upcomingRows]) byId.set(r.id, r);
const rows = [...byId.values()];

// Garde-fou : si Liquipedia change sa mise en page, on n'efface rien et on le signale.
if (upcomingRows.length === 0 && recentRows.length === 0) {
  // Diagnostic : uniquement la structure (balises et classes), sans le texte.
  const counts = new Map();
  for (const m of html.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) if (/match|ticker|team|opponent|timer/i.test(c)) counts.set(c, (counts.get(c) || 0) + 1);
  }
  console.log('Classes trouvées :', [...counts].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([c, n]) => `${c}=${n}`).join(' '));
  const first = html.search(/class="[^"]*(match|ticker)/i);
  const skeleton = html.slice(Math.max(0, first - 200), first + 4000)
    .replace(/>[^<]+</g, '><')
    .replace(/\s(href|src|srcset|title|alt|style|width|height|decoding|loading)="[^"]*"/g, '');
  console.log('Structure :', skeleton);
  fail(`Aucun match lu dans la réponse de Liquipedia (${html.length} caractères). La mise en page a peut-être changé.`);
}

const extras = await loadPandascoreExtras(PANDASCORE_TOKEN);
const withLogos = enrich(rows, extras);
for (const r of rows) delete r.source_path;

const stats = {
  source: 'liquipedia',
  live: rows.filter((r) => r.status === 'live').length,
  upcoming: rows.filter((r) => r.status === 'upcoming').length,
  completed: rows.filter((r) => r.status === 'completed').length,
  with_logos: withLogos,
};

// Un seul envoi : la liste « à venir » est complète, donc on peut retirer
// les anciens matchs Liquipedia à venir qui n'y figurent plus.
const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mp_ingest`, {
  method: 'POST',
  headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    p_token: MP_SYNC_TOKEN,
    p_matches: rows,
    p_stats: stats,
    p_prune_prefix: upcomingRows.length > 0 ? 'lp:' : null,
  }),
});
if (!res.ok) fail(`Supabase refuse l'envoi (HTTP ${res.status}) : ${await res.text()}`);
const total = await res.json();
console.log(`✔ ${total} matchs envoyés (live ${stats.live}, à venir ${stats.upcoming}, terminés ${stats.completed}, avec logos ${withLogos})`);
