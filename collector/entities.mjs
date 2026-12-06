// Fiches Liquipedia : compétitions, équipes, joueurs.
// Lecture du wikitext par l'API « query » (50 pages par requête, une requête
// toutes les 2,1 s au plus, comme le demandent les règles de Liquipedia).

import { templates, plain, description, keyOf, isoDate, money } from './wikitext.mjs';

const API = 'https://liquipedia.net/valorant/api.php';
const USER_AGENT = 'Matchpoint/1.0 (site de fans non commercial; https://github.com/cetcofficiel-bit/Matchpoint)';
const GAP_MS = 2100;
let lastCall = 0;
export let requestsMade = 0;

async function api(params) {
  const wait = lastCall + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  requestsMade++;
  const url = new URL(API);
  url.search = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip' } });
  if (res.status === 429) throw new Error('Liquipedia demande de ralentir (429)');
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`Liquipedia : ${json.error.info}`);
  return json;
}

/** Wikitext de pages (50 max), avec suivi des redirections. → Map(titreDemandé → {title, wt}) */
export async function fetchPages(titles) {
  const out = new Map();
  if (!titles.length) return out;
  const json = await api({
    action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1',
    titles: titles.join('|'),
  });
  const q = json.query || {};
  const alias = new Map();
  for (const n of q.normalized || []) alias.set(n.to, n.from);
  for (const r of q.redirects || []) alias.set(r.to, alias.get(r.from) || r.from);
  for (const p of q.pages || []) {
    const asked = alias.get(p.title) || p.title;
    out.set(asked, { title: p.title, missing: !!p.missing, wt: p.revisions?.[0]?.slots?.main?.content || '' });
  }
  return out;
}

/** Pages d'une catégorie (500 par requête). */
export async function categoryMembers(category, max = 3000) {
  const titles = [];
  let cont;
  do {
    const json = await api({
      action: 'query', list: 'categorymembers', cmtitle: `Category:${category}`, cmlimit: '500', cmnamespace: '0',
      ...(cont ? { cmcontinue: cont } : {}),
    });
    for (const m of json.query?.categorymembers || []) titles.push(m.title);
    cont = json.continue?.cmcontinue;
  } while (cont && titles.length < max);
  return titles;
}

const find = (tpls, name) => tpls.find((t) => t.name === name);
const first = (...vals) => vals.map(plain).find((v) => v) || null;
const TIER = { 1: 'S', 2: 'A', 3: 'B', 4: 'C', 5: 'D' };
const TIER_NUM = { S: 1, A: 2, B: 3, C: 4, D: 5 };
// « S-Tier », « 1 », « Tier 1 » → 1
function tierOf(v) {
  const t = plain(v) || '';
  const d = t.match(/\d/);
  if (d) return Number(d[0]);
  return TIER_NUM[t.trim().charAt(0).toUpperCase()] || null;
}
const REGION_CODES = {
  eu: 'Europe', euw: 'Europe', emea: 'EMEA', na: 'North America', sa: 'South America', br: 'Brazil', latam: 'Latin America',
  las: 'Latin America South', lan: 'Latin America North', apac: 'Asia-Pacific', sea: 'Southeast Asia', oce: 'Oceania',
  cn: 'China', kr: 'Korea', jp: 'Japan', cis: 'CIS', mena: 'MENA', tr: 'Turkey', sas: 'South Asia', int: 'International',
};
export function regionName(v) {
  const t = plain(v);
  if (!t) return null;
  return REGION_CODES[t.toLowerCase()] || t;
}
// Région d'une compétition : infobox, sinon chemin (VCT/2027/EMEA/...) ou nom.
function tournamentRegion(page, a, name) {
  const direct = regionName(a.region);
  if (direct) return direct;
  const hay = `${page} ${name}`;
  for (const r of ['Americas', 'EMEA', 'Pacific', 'China']) if (new RegExp(`\\b${r}\\b`, 'i').test(hay)) return r;
  if (/champions|masters|international|world/i.test(hay)) return 'International';
  return plain(a.country);
}

// ---------- Compétitions ----------
export function parseTournament(page, wt) {
  const tpls = templates(wt);
  const ib = find(tpls, 'infobox league');
  if (!ib) return null;
  const a = ib.params;
  const tierNum = tierOf(a.liquipediatier);
  const tournament = {
    page,
    name: first(a.name) || page.split('/').pop(),
    short_name: first(a.tickername, a.shortname, a.abbreviation),
    series: first(a.series),
    organizer: first(a.organizer),
    tier: tierNum,
    tier_label: TIER[tierNum] || null,
    tier_type: first(a.liquipediatiertype),
    region: tournamentRegion(page, a, plain(a.name) || ''),
    location: first(a.city, a.location, a.country),
    country: first(a.country),
    venue: first(a.venuename, a.venue),
    mode: first(a.type),
    start_date: isoDate(a.sdate || a.date),
    end_date: isoDate(a.edate || a.date),
    prize_usd: money(a.prizepoolusd) || (/\$/.test(a.prizepool || '') ? money(a.prizepool) : null),
    team_count: Number(plain(a.team_number)) || null,
    description: description(wt, ['About', 'Overview', 'Format']),
    fetched_at: new Date().toISOString(),
  };

  // Équipes participantes (TeamCard) : effectif, staff, classement final
  const parts = new Map();
  for (const t of tpls) {
    if (t.name !== 'teamcard') continue;
    const p = t.params;
    const teamName = plain(p.team);
    const team_key = keyOf(p.link || teamName);
    if (!team_key) continue;
    const players = [];
    for (const prefix of ['p', 's']) {
      for (let i = 1; i <= 10; i++) {
        const id = plain(p[`${prefix}${i}`]);
        if (!id || /^tbd$/i.test(id)) continue;
        const pageName = plain(p[`${prefix}${i}link`]) || id;
        players.push({ id, key: keyOf(pageName), page: pageName, flag: plain(p[`${prefix}${i}flag`]), sub: prefix === 's' });
      }
    }
    const staff = [];
    for (const [k, v] of Object.entries(p)) {
      const m = k.match(/^(t\d+c\d+)$/);
      if (m && plain(v)) staff.push({ id: plain(v), role: plain(p[`${k}pos`]) });
    }
    const placement = plain(p.placement);
    parts.set(team_key, {
      tournament_page: page,
      team_key,
      team_name: teamName,
      team_page: plain(p.link) || teamName,
      placement,
      place_min: Number(String(placement || '').match(/\d+/)?.[0]) || null,
      players,
      staff,
    });
  }

  // Classement complété par le cashprize (Slot) si les TeamCards n'ont pas la place
  for (const t of tpls) {
    if (t.name !== 'slot') continue;
    const place = plain(t.params.place);
    const opp = templates(Object.values(t.params).join('|')).find((x) => /opponent$/.test(x.name));
    const teamName = plain(opp?.params[1] || t.params.team);
    const team_key = keyOf(teamName);
    if (!team_key || !place) continue;
    const prev = parts.get(team_key) || { tournament_page: page, team_key, team_name: teamName, team_page: teamName, players: [], staff: [] };
    prev.placement = prev.placement || place;
    prev.place_min = prev.place_min || Number(place.match(/\d+/)?.[0]) || null;
    prev.prize_usd = money(t.params.usdprize);
    parts.set(team_key, prev);
  }
  return { tournament, participations: [...parts.values()] };
}

// ---------- Équipes ----------
export function parseTeam(page, wt) {
  const ib = find(templates(wt), 'infobox team');
  if (!ib) return null;
  const a = ib.params;
  const name = first(a.name) || page;
  return {
    key: keyOf(page),
    page,
    name,
    region: regionName(a.region),
    location: first(a.location),
    created: isoDate(a.created) || first(a.created),
    disbanded: isoDate(a.disbanded) || first(a.disbanded),
    coach: first(a.coaches, a.coach),
    manager: first(a.manager),
    igl: first(a.igl, a.captain),
    description: description(wt, ['Overview', 'History']),
    fetched_at: new Date().toISOString(),
  };
}

// ---------- Joueurs ----------
export function parsePlayer(page, wt) {
  const ib = find(templates(wt), 'infobox player');
  if (!ib) return null;
  const a = ib.params;
  const agents = (plain(a.agents) || '').split(/\s*,\s*/).filter(Boolean);
  const agentTpls = templates(a.agents || '').map((t) => plain(t.params[1]) || t.name).filter(Boolean);
  return {
    key: keyOf(page),
    page,
    handle: first(a.id) || page,
    real_name: first(a.romanized_name, a.name),
    country: first(a.country),
    status: first(a.status),
    role: first(a.roles, a.role),
    agents: agentTpls.length ? agentTpls : agents,
    description: description(wt, ['Biography', 'Overview', 'History']),
    fetched_at: new Date().toISOString(),
  };
}
