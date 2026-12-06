// Collecteur Matchpoint, lancé une fois par heure par GitHub Actions.
//  1. Liquipedia : tous les matchs (à venir, en cours, terminés récemment).
//  2. Liquipedia : fiches compétitions, équipes, joueurs (par lots, avec un budget de requêtes).
//  3. PandaScore (optionnel) : logos d'équipes et liens de stream.
//  4. Envoi dans Supabase, protégé par MP_SYNC_TOKEN.
// Aucune dépendance : Node 18+ suffit.

import { SUPABASE_URL, SUPABASE_KEY } from './config.mjs';
import { fetchLiquipediaHtml, parseCards } from './liquipedia.mjs';
import { loadPandascoreExtras, enrich, normName } from './pandascore.mjs';
import { fetchPages, categoryMembers, parseTournament, parseTeam, parsePlayer, requestsMade } from './entities.mjs';
import { keyOf } from './wikitext.mjs';
import { fetchYear, markParse } from './palmares.mjs';
import { fetchRosters } from './rosters.mjs';
import { fetchDetails } from './details.mjs';
import { fetchTournamentMatches } from './backfill.mjs';

const MP_SYNC_TOKEN = process.env.MP_SYNC_TOKEN;
const PANDASCORE_TOKEN = process.env.PANDASCORE_TOKEN;
const BUDGET = Number(process.env.LP_BUDGET || 60); // requêtes « query » Liquipedia par passage (≈ 2 min)
const HOUR = 3600e3, DAY = 24 * HOUR;

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}
if (!MP_SYNC_TOKEN) fail('Le secret MP_SYNC_TOKEN est manquant (Settings > Secrets and variables > Actions).');

// ---------- Supabase ----------
async function rpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: MP_SYNC_TOKEN, ...body }),
  });
  if (!res.ok) fail(`Supabase refuse ${fn} (HTTP ${res.status}) : ${await res.text()}`);
  return res.json();
}
async function selectAll(path) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_KEY, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
    });
    if (!res.ok) fail(`Lecture Supabase impossible (${path}) : HTTP ${res.status}`);
    const rows = await res.json();
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

// ---------- 1. Matchs ----------
const FULL = process.env.LP_MODE !== 'matches';
let html;
try {
  html = await fetchLiquipediaHtml({ history: FULL });
} catch (e) {
  if (/429/.test(e.message)) {
    // Liquipedia demande de ralentir : on saute ce passage sans erreur, le suivant reprendra.
    console.warn('Liquipedia limite les requêtes (429) : passage ignoré, reprise à la prochaine heure.');
    process.exit(0);
  }
  fail(e.message);
}
markParse();
const cut = (from, to) => {
  const i = from ? html.indexOf(`id="${from}"`) : 0;
  if (i < 0) return '';
  const j = to ? html.indexOf(`id="${to}"`, i) : -1;
  return html.slice(i, j > 0 ? j : undefined);
};
const upcomingRows = parseCards(cut(null, 'mp-recent'));
const recentRows = parseCards(cut('mp-recent', 'mp-history'));
const historyRows = FULL ? parseCards(cut('mp-history', null)) : [];
if (upcomingRows.length === 0 && recentRows.length === 0) {
  fail(`Aucun match lu dans la réponse de Liquipedia (${html.length} caractères). La mise en page a peut-être changé.`);
}
const byId = new Map();
for (const r of [...historyRows, ...recentRows, ...upcomingRows]) byId.set(r.id, r);
const matches = [...byId.values()];

const extras = await loadPandascoreExtras(PANDASCORE_TOKEN);
const withLogos = enrich(matches, extras);

// ---------- 1 bis. Matchs « importants » ----------
// Compétitions officielles Riot, compétitions de niveau S/A, ou match d'une grosse équipe.
const now = Date.now();
const [tState, bigTeams] = await Promise.all([
  selectAll('mp_tournaments?select=page,name,fetched_at,end_date,start_date,tier,tier_label,region,matches_at'),
  selectAll('mp_big_teams?select=team_key'),
]);
const tFetched = new Map(tState.map((t) => [t.page, t]));
const big = new Set(bigTeams.map((b) => b.team_key));
const OFFICIAL = /\b(VCT|Champions Tour|VALORANT Champions|VALORANT Masters|Masters|Challengers|Game Changers|Ascension|Red Bull Home Ground|Esports World Cup)\b/i;
function resolveTournament(page) {
  if (!page) return null;
  const parts = page.split('/');
  for (let i = parts.length; i >= 1; i--) {
    const t = tFetched.get(parts.slice(0, i).join('/'));
    if (t && t.tier) return t;
  }
  return null;
}
function classify(m) {
  const t = resolveTournament(m.tournament_page);
  m.comp_name = t?.name || m.league_name || null;
  m.comp_page = t?.page || m.tournament_page || null;
  m.tier = t?.tier_label || null;
  m.region = t?.region || null;
  const label = `${t?.name || ''} ${m.league_name || ''} ${m.tournament_page || ''}`;
  const official = OFFICIAL.test(label);
  // Les qualifications ouvertes/fermées de niveau B et moins sont amateurs : gardées seulement si une grosse équipe joue.
  const amateurQualifier = /(open|closed) qualifier/i.test(label) && !(t?.tier && t.tier <= 2);
  m.featured = !!((t?.tier && t.tier <= 2) || (official && !amateurQualifier) || big.has(m.team1_key) || big.has(m.team2_key));
}
matches.forEach(classify);

const stats = {
  source: 'liquipedia',
  live: matches.filter((r) => r.status === 'live').length,
  upcoming: matches.filter((r) => r.status === 'upcoming').length,
  completed: matches.filter((r) => r.status === 'completed').length,
  featured: matches.filter((r) => r.featured).length,
  historique: historyRows.length,
  with_logos: withLogos,
};

// Mode léger (toutes les 15 min) : seulement les matchs.
if (!FULL) {
  const total = await rpc('mp_ingest', { p_matches: matches, p_stats: { ...stats, mode: 'matchs' }, p_prune_prefix: upcomingRows.length > 0 ? 'lp:' : null });
  console.log(`✔ ${total} matchs (live ${stats.live}, à venir ${stats.upcoming}, terminés ${stats.completed}, importants ${stats.featured})`);
  process.exit(0);
}

// ---------- 1 ter. Historique complet des compétitions importantes ----------
// Chaque compétition officielle (ou de niveau S/A) des 13 derniers mois est lue en entier une fois,
// relue chaque jour tant qu'elle n'est pas finie, puis une dernière fois 2 jours après la fin.
const important = (t) => t.tier && (t.tier <= 2 || (t.tier === 3 && OFFICIAL.test(t.name || '') && !/(open|closed) qualifier/i.test(t.name || '')));
const since = process.env.LP_BACKFILL_SINCE || new Date(now - 400 * DAY).toISOString().slice(0, 10);
const todayIso = new Date(now).toISOString().slice(0, 10);
const backfillQueue = tState
  .filter((t) => t.start_date && t.start_date >= since && t.start_date <= todayIso && important(t))
  .filter((t) => {
    if (!t.matches_at) return true;
    const at = Date.parse(t.matches_at);
    return t.end_date && at < Date.parse(t.end_date) + 2 * DAY && now - at > DAY;
  })
  .sort((a, b) => a.tier - b.tier || (b.end_date || '').localeCompare(a.end_date || ''));
const backfill = await fetchTournamentMatches(backfillQueue.map((t) => t.page), Number(process.env.LP_BACKFILL_PARSES || 4));
const tickerIds = new Set(matches.map((m) => m.id));
const extra = [];
for (const r of backfill.rows) {
  if (tickerIds.has(r.id)) continue;
  tickerIds.add(r.id);
  classify(r);
  extra.push(r);
}
stats.historique_complet = { lus: extra.length, competitions: backfill.done.length, en_attente: backfillQueue.length - backfill.done.length };

// ---------- 2. Fiches : que faut-il (re)lire ? ----------
const [teamState, playerState, partState] = await Promise.all([
  selectAll('mp_teams?select=key,page,fetched_at,roster_at,roster'),
  selectAll('mp_players?select=key,fetched_at'),
  selectAll('mp_participations?select=team_key,team_page,players,tournament_page'),
]);
const teamFetched = new Map(teamState.map((t) => [t.key, Date.parse(t.fetched_at)]));
const playerFetched = new Map(playerState.map((p) => [p.key, Date.parse(p.fetched_at)]));

// Compétitions : en cours (vues dans les matchs) toutes les 6 h ; les autres une seule fois,
// puis tous les 30 jours si elles ne sont pas terminées.
const tournamentQueue = [];
const tickerTournaments = [...new Set(matches.map((m) => m.tournament_page).filter(Boolean))];
for (const page of tickerTournaments) {
  const s = tFetched.get(page);
  if (!s || now - Date.parse(s.fetched_at) > 6 * HOUR) tournamentQueue.push(page);
}
// Palmarès : vainqueurs et finalistes (Tier S/A/B). L'année en cours à chaque passage,
// tout l'historique une fois par jour.
const discover = new Date().getUTCHours() === 4 || tState.length < 100 || process.env.LP_DISCOVER === '1';
const placements = [];
const thisYear = new Date().getUTCFullYear();
const years = discover ? Array.from({ length: thisYear - 2019 }, (_, i) => thisYear - i) : [thisYear];
for (const y of years) {
  try {
    placements.push(...(await fetchYear(y)));
  } catch (e) {
    console.warn(`Palmarès ${y} illisible : ${e.message}`);
  }
}
for (const pl of placements) {
  if (!tFetched.has(pl.tournament_page) && !tournamentQueue.includes(pl.tournament_page)) tournamentQueue.unshift(pl.tournament_page);
}

// Historique : compétitions S, A et B, découvertes une fois par jour.
if (discover) {
  for (const cat of ['S-Tier Tournaments', 'A-Tier Tournaments', 'B-Tier Tournaments']) {
    try {
      const pages = await categoryMembers(cat, 4000);
      for (const page of pages.reverse()) {
        const s = tFetched.get(page);
        const stale = !s || now - Date.parse(s.fetched_at) > 30 * DAY;
        if (stale && !tournamentQueue.includes(page)) tournamentQueue.push(page);
      }
    } catch (e) {
      console.warn(`Catégorie ${cat} illisible : ${e.message}`);
    }
  }
}

// Équipes : celles des matchs et des compétitions, relues tous les 3 jours.
const teamPages = new Map(); // key → titre de page
for (const m of [...matches, ...extra]) {
  if (m.team1_key && m.team1_page) teamPages.set(m.team1_key, m.team1_page);
  if (m.team2_key && m.team2_page) teamPages.set(m.team2_key, m.team2_page);
}
for (const p of [...placements, ...partState]) if (p.team_key && p.team_page && !teamPages.has(p.team_key)) teamPages.set(p.team_key, p.team_page);
// Priorité : dernière participation à une compétition de Tier S/A/B (la plus récente d'abord).
const recency = new Map();
const playerRecency = new Map();
for (const p of partState) {
  const t = tFetched.get(p.tournament_page);
  if (!t?.start_date) continue;
  const score = (t.tier && t.tier <= 3 ? '1' : '0') + t.start_date;
  if ((recency.get(p.team_key) || '') < score) recency.set(p.team_key, score);
  for (const pl of p.players || []) if ((playerRecency.get(pl.key) || '') < score) playerRecency.set(pl.key, score);
}
const teamQueue = [...teamPages].filter(([k]) => !teamFetched.has(k) || now - teamFetched.get(k) > 3 * DAY);
// les équipes des matchs à venir d'abord, puis les plus actives au haut niveau
const soon = new Set(matches.filter((m) => m.status !== 'completed' && m.featured).flatMap((m) => [m.team1_key, m.team2_key]));
teamQueue.sort((a, b) => soon.has(b[0]) - soon.has(a[0]) || (recency.get(b[0]) || '').localeCompare(recency.get(a[0]) || ''));

// Joueurs : ceux des effectifs connus, relus tous les 7 jours.
const playerPages = new Map();
for (const t of teamState) for (const pl of t.roster || []) if (pl.key && pl.page) playerPages.set(pl.key, pl.page);
for (const p of partState) for (const pl of p.players || []) if (pl.key && pl.page && !playerPages.has(pl.key)) playerPages.set(pl.key, pl.page);
const playerQueue = [...playerPages].filter(([k]) => !playerFetched.has(k) || now - playerFetched.get(k) > 7 * DAY);
playerQueue.sort((a, b) => (playerRecency.get(b[0]) || '').localeCompare(playerRecency.get(a[0]) || ''));

// ---------- 2 bis. Effectifs actuels (20 équipes par requête, relus tous les 2 jours) ----------
// Effectifs : seulement les équipes qui jouent des matchs importants (ou passées par une compétition S/A/B).
const inMatches = new Set([...matches, ...extra].filter((m) => m.featured).flatMap((m) => [m.team1_key, m.team2_key]).filter(Boolean));
const rosterQueue = teamState
  .filter((t) => t.page && (inMatches.has(t.key) || (recency.get(t.key) || '').startsWith('1')))
  .filter((t) => !t.roster_at || now - Date.parse(t.roster_at) > 2 * DAY)
  .sort((a, b) => soon.has(b.key) - soon.has(a.key) || inMatches.has(b.key) - inMatches.has(a.key)
    || (recency.get(b.key) || '').localeCompare(recency.get(a.key) || ''));
const rosterParses = Number(process.env.LP_ROSTER_PARSES || 8);
const rosters = [];
for (let i = 0; i < rosterParses && i * 20 < rosterQueue.length; i++) {
  try {
    rosters.push(...(await fetchRosters(rosterQueue.slice(i * 20, i * 20 + 20))));
  } catch (e) {
    console.warn(`Effectifs illisibles : ${e.message}`);
    break;
  }
}

// ---------- 3. Lecture par lots de 50 ----------
const logoByName = extras?.logos;
const out = { tournaments: [], participations: [], teams: [], players: [] };
const batches = [];
const chunk = (arr, kind) => { for (let i = 0; i < arr.length; i += 50) batches.push({ kind, items: arr.slice(i, i + 50) }); };
chunk(tournamentQueue.slice(0, 50 * 6), 'tournament');           // compétitions en premier
chunk(teamQueue.filter(([k]) => soon.has(k)), 'team');            // puis équipes des prochains matchs
// Le reste est alterné pour que chaque type avance à chaque passage.
const rest = [];
const pushChunks = (arr, kind, into) => { for (let i = 0; i < arr.length; i += 50) into.push({ kind, items: arr.slice(i, i + 50) }); };
const tRest = [], teamRest = [], pRest = [];
pushChunks(tournamentQueue.slice(50 * 6), 'tournament', tRest);
pushChunks(teamQueue.filter(([k]) => !soon.has(k)), 'team', teamRest);
pushChunks(playerQueue, 'player', pRest);
while (tRest.length || teamRest.length || pRest.length) {
  if (teamRest.length) rest.push(teamRest.shift());
  if (pRest.length) rest.push(pRest.shift());
  if (pRest.length) rest.push(pRest.shift());
  if (tRest.length) rest.push(tRest.shift());
}
batches.push(...rest);

let errors = 0;
for (const b of batches) {
  if (requestsMade >= BUDGET) break;
  const titles = b.kind === 'tournament' ? b.items : b.items.map(([, page]) => page);
  let pages;
  try {
    pages = await fetchPages(titles);
  } catch (e) {
    console.warn(`Lot ${b.kind} ignoré : ${e.message}`);
    if (/429/.test(e.message)) break;
    errors++;
    continue;
  }
  if (b.kind === 'tournament') {
    for (const page of b.items) {
      const p = pages.get(page);
      const parsed = p && !p.missing ? parseTournament(page, p.wt) : null;
      // Page absente ou sans infobox : on la note quand même pour ne pas la relire à chaque heure.
      out.tournaments.push(parsed?.tournament || { page, name: page.split('/').pop(), fetched_at: new Date().toISOString() });
      if (parsed) out.participations.push(...parsed.participations);
    }
  } else if (b.kind === 'team') {
    for (const [key, page] of b.items) {
      const p = pages.get(page);
      const team = p && !p.missing ? parseTeam(p.title, p.wt) : null;
      const row = team || { key, page, name: page, fetched_at: new Date().toISOString() };
      row.key = key;
      row.logo = logoByName?.get(normName(row.name)) || logoByName?.get(normName(page)) || null;
      out.teams.push(row);
    }
  } else {
    for (const [key, page] of b.items) {
      const p = pages.get(page);
      const player = p && !p.missing ? parsePlayer(p.title, p.wt) : null;
      const row = player || { key, page, handle: page, fetched_at: new Date().toISOString() };
      row.key = key;
      out.players.push(row);
    }
  }
}

// ---------- 4. Envoi ----------
out.placements = placements;
for (const kind of ['tournaments', 'participations', 'placements', 'teams', 'players']) {
  for (let i = 0; i < out[kind].length; i += 500) {
    await rpc('mp_ingest_entities', { p_kind: kind, p_rows: out[kind].slice(i, i + 500) });
  }
}
if (rosters.length) await rpc('mp_ingest_rosters', { p_rows: rosters });
stats.fiches = {
  effectifs: rosters.length, effectifs_vides: rosters.filter((r) => !r.roster.length).length,
  requetes: requestsMade,
  competitions: out.tournaments.length, participations: out.participations.length, palmares: placements.length,
  equipes: out.teams.length, joueurs: out.players.length,
  en_attente: { competitions: Math.max(0, tournamentQueue.length - out.tournaments.length), equipes: Math.max(0, teamQueue.length - out.teams.length), joueurs: Math.max(0, playerQueue.length - out.players.length) },
  erreurs: errors,
};

// Historique complet : envoyé par paquets, sans toucher aux matchs à venir.
for (let i = 0; i < extra.length; i += 400) {
  await rpc('mp_ingest', { p_matches: extra.slice(i, i + 400), p_stats: { mode: 'historique' }, p_prune_prefix: null });
}
if (backfill.done.length) await rpc('mp_mark_tournaments', { p_pages: backfill.done });
console.log(`✔ Historique complet : ${extra.length} matchs, ${backfill.done.length} compétitions lues, ${stats.historique_complet.en_attente} en attente`);

const total = await rpc('mp_ingest', {
  p_matches: matches,
  p_stats: stats,
  p_prune_prefix: upcomingRows.length > 0 ? 'lp:' : null,
});
console.log(`✔ ${total} matchs (live ${stats.live}, à venir ${stats.upcoming}, terminés ${stats.completed}, importants ${stats.featured}, historique ${stats.historique})`);
console.log(`✔ Fiches : ${JSON.stringify(stats.fiches)}`);

// ---------- 5. Détails des matchs importants terminés : maps, veto, VOD, stats joueurs ----------
const DETAIL_PARSES = Number(process.env.LP_DETAIL_PARSES || 4);
try {
  const since = new Date(Date.now() - 120 * DAY).toISOString();
  const cands = await selectAll(`mp_matches?select=id,team1,team2,team1_key,team2_key,starts_at,tier,d:mp_match_details(fetched_at)&featured=eq.true&status=eq.completed&has_details=eq.false&winner=not.is.null&starts_at=gte.${since}&order=starts_at.desc`);
  const todo = cands
    .filter((m) => /_/.test(m.id) && (!m.d || now - Date.parse(m.d.fetched_at) > 2 * DAY))
    .sort((a, b) => (a.tier || 'Z').localeCompare(b.tier || 'Z') || b.starts_at.localeCompare(a.starts_at))
    .slice(0, DETAIL_PARSES * 4);
  if (todo.length) {
    const { details, stats: pstats } = await fetchDetails(todo);
    await rpc('mp_ingest_details', { p_details: details, p_stats: pstats });
    console.log(`✔ Détails : ${details.filter((d) => d.maps.length).length}/${todo.length} matchs avec maps, ${pstats.length} lignes de stats (reste ${cands.length - todo.length})`);
  }
} catch (e) {
  console.warn(`Détails de match illisibles : ${e.message}`);
}
