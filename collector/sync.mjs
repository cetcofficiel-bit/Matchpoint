// Collecteur Matchpoint : récupère les matchs Valorant sur PandaScore
// et les envoie dans Supabase (fonction mp_ingest, protégée par un jeton).
// Aucune dépendance : Node 18+ suffit.
//
// Variables d'environnement :
//   PANDASCORE_TOKEN  jeton de l'API PandaScore (offre gratuite)
//   MP_SYNC_TOKEN     jeton du collecteur Matchpoint
//   PAST_PAGES        nombre de pages de résultats à relire (100 matchs/page, défaut 2)

import { SUPABASE_URL, SUPABASE_KEY } from './config.mjs';

const PS_BASE = 'https://api.pandascore.co/valorant/matches';
const PANDASCORE_TOKEN = process.env.PANDASCORE_TOKEN;
const MP_SYNC_TOKEN = process.env.MP_SYNC_TOKEN;
const PAST_PAGES = Math.max(1, Math.min(20, Number(process.env.PAST_PAGES || 2)));

if (!PANDASCORE_TOKEN) fail('Le secret PANDASCORE_TOKEN est manquant (Settings > Secrets and variables > Actions).');
if (!MP_SYNC_TOKEN) fail('Le secret MP_SYNC_TOKEN est manquant (Settings > Secrets and variables > Actions).');

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pandascore(kind, params = {}) {
  const url = new URL(`${PS_BASE}/${kind}`);
  for (const [k, v] of Object.entries({ per_page: 100, ...params })) url.searchParams.set(k, v);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${PANDASCORE_TOKEN}`, Accept: 'application/json' } });
    if (res.ok) return res.json();
    if (res.status === 401 || res.status === 403) fail(`PandaScore refuse le jeton (HTTP ${res.status}). Vérifie PANDASCORE_TOKEN.`);
    if (res.status === 429 || res.status >= 500) {
      console.warn(`PandaScore HTTP ${res.status} sur ${kind}, nouvel essai dans ${attempt * 5} s`);
      await sleep(attempt * 5000);
      continue;
    }
    fail(`PandaScore HTTP ${res.status} sur ${url.pathname}${url.search} : ${await res.text()}`);
  }
  fail(`PandaScore ne répond pas sur ${kind} après 3 essais.`);
}

const STATUS = {
  not_started: 'upcoming',
  running: 'live',
  finished: 'completed',
  postponed: 'postponed',
  // Les matchs annulés ne sont pas gardés.
};

function pickStream(streams = []) {
  const s =
    streams.find((x) => x.language === 'fr' && x.official) ||
    streams.find((x) => x.main) ||
    streams.find((x) => x.official) ||
    streams[0];
  return s?.raw_url || null;
}

function normalize(m) {
  const status = STATUS[m.status];
  if (!status) return null;
  const [o1, o2] = (m.opponents || []).map((o) => o.opponent);
  const scoreOf = (team) => (team ? m.results?.find((r) => r.team_id === team.id)?.score ?? null : null);
  let winner = null;
  if (m.winner_id && o1 && m.winner_id === o1.id) winner = 1;
  if (m.winner_id && o2 && m.winner_id === o2.id) winner = 2;
  return {
    id: `ps:${m.id}`,
    status,
    starts_at: m.begin_at || m.scheduled_at || null,
    ended_at: m.end_at || null,
    best_of: m.match_type === 'best_of' ? m.number_of_games : null,
    team1: o1?.name ?? null,
    team1_acronym: o1?.acronym ?? null,
    team1_logo: o1?.image_url ?? null,
    team1_location: o1?.location ?? null,
    team2: o2?.name ?? null,
    team2_acronym: o2?.acronym ?? null,
    team2_logo: o2?.image_url ?? null,
    team2_location: o2?.location ?? null,
    score1: scoreOf(o1),
    score2: scoreOf(o2),
    winner,
    league_name: m.league?.name ?? null,
    league_image: m.league?.image_url ?? null,
    serie_name: m.serie?.full_name || m.serie?.name || null,
    tournament_name: m.tournament?.name ?? null,
    tier: m.tournament?.tier ?? null,
    stream_url: pickStream(m.streams_list),
  };
}

async function ingest(matches, stats) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mp_ingest`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: MP_SYNC_TOKEN, p_matches: matches, p_stats: stats }),
  });
  if (!res.ok) fail(`Supabase refuse l'envoi (HTTP ${res.status}) : ${await res.text()}`);
  return res.json();
}

const raw = [];
raw.push(...(await pandascore('running')));
for (let page = 1; page <= 2; page++) {
  const batch = await pandascore('upcoming', { sort: 'begin_at', page });
  raw.push(...batch);
  if (batch.length < 100) break;
}
for (let page = 1; page <= PAST_PAGES; page++) {
  // Uniquement les matchs terminés : sinon les matchs annulés (sans date) passent devant les vrais résultats.
  const batch = await pandascore('past', { 'filter[status]': 'finished', sort: '-begin_at', page });
  raw.push(...batch);
  if (batch.length < 100) break;
}

const byId = new Map();
for (const m of raw) {
  const row = normalize(m);
  if (row) byId.set(row.id, row);
}
const rows = [...byId.values()];
const stats = {
  live: rows.filter((r) => r.status === 'live').length,
  upcoming: rows.filter((r) => r.status === 'upcoming').length,
  completed: rows.filter((r) => r.status === 'completed').length,
};

let total = 0;
for (let i = 0; i < rows.length; i += 500) {
  total += await ingest(rows.slice(i, i + 500), stats);
}
console.log(`✔ ${total} matchs envoyés (live ${stats.live}, à venir ${stats.upcoming}, terminés ${stats.completed})`);
