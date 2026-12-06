// Détails d'un match officiel : maps, scores par map, veto, VOD et stats de chaque joueur.
// Source : les pages « Match:ID_… » de Liquipedia (données de l'API Riot pour la VCT).
//  - le wikitext (requête « query », 50 pages d'un coup) donne le veto, les VOD et l'identifiant VLR ;
//  - le rendu (requête « parse », 4 matchs d'un coup, une toutes les 31 s) donne maps et stats.

import { parse } from './palmares.mjs';
import { decode, pageFromHref } from './liquipedia.mjs';
import { fetchPages } from './entities.mjs';
import { templates, plain, keyOf } from './wikitext.mjs';

const txt = (h) => decode(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const num = (s) => {
  const n = Number(String(s || '').replace(/[^\d.-]/g, ''));
  return s != null && /\d/.test(String(s)) && Number.isFinite(n) ? n : null;
};
export const matchPageTitle = (id) => `Match:ID_${id.replace(/^lp:/, '')}`;

// ---------- Rendu : maps et joueurs ----------
function parsePlayers(area) {
  const blocks = area.split(/class="match-bm-players-player match-bm-players-player--col-\d+"/).slice(1);
  return blocks.map((b) => {
    const nameBlock = b.match(/match-bm-players-player-name">([\s\S]*?)<\/div>/)?.[1] || '';
    const a = nameBlock.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const id = (txt(a?.[2]) || txt(nameBlock.replace(/<i>[\s\S]*?<\/i>/g, ''))).replace(/\s*\([^)]*\)$/, '');
    const page = pageFromHref(a?.[1]) || id;
    const charBlock = b.split('match-bm-players-player-stats-container')[0];
    const agents = [...new Set([...charBlock.matchAll(/<img\b[^>]*alt="([^"]+)"/g)].map((m) => decode(m[1])))];
    const stats = {};
    for (const s of b.matchAll(/match-bm-players-player-stat-title">([\s\S]*?)<\/div>\s*<div class="match-bm-players-player-stat-data">([\s\S]*?)<\/div>/g)) {
      stats[txt(s[1]).toUpperCase()] = txt(s[2]);
    }
    const [k, d, as] = (stats.KDA || '').split('/').map(num);
    const [fk, fd] = (stats['FK / FD'] || stats['FK/FD'] || '').split('/').map(num);
    return {
      id, key: keyOf(page), page, agents,
      acs: num(stats.ACS), k: k ?? null, d: d ?? null, a: as ?? null,
      kast: num(stats.KAST), adr: num(stats.ADR), hs: num(stats['HS%']), fk: fk ?? null, fd: fd ?? null,
    };
  }).filter((p) => p.id);
}

function splitTeams(players) {
  const half = Math.ceil(players.length / 2);
  return players.map((p, i) => ({ ...p, side: i < half ? 1 : 2 }));
}

export function parseMatchRender(html) {
  html = html.replace(/&#95;/g, '_');
  const header = html.split('data-toggle-area-content=')[0];
  const names = [...header.matchAll(/match-bm-match-header-team-long">([\s\S]*?)<\/div>/g)].map((m) => txt(m[1]));
  const areas = {};
  for (const part of html.split('data-toggle-area-content="').slice(1)) {
    const n = Number(part.match(/^(\d+)/)?.[1]);
    if (n) areas[n] = (areas[n] || '') + part;
  }
  const maps = [];
  for (const n of Object.keys(areas).map(Number).sort((a, b) => a - b)) {
    if (n === 1) continue;
    const area = areas[n];
    const score = txt(area.match(/match-bm-lol-game-summary-score">([\s\S]*?)<\/div>/)?.[1]);
    const map = txt(area.match(/match-bm-lol-game-summary-map">([\s\S]*?)<\/div>/)?.[1]);
    const length = txt(area.match(/match-bm-lol-game-summary-length">([\s\S]*?)<\/div>/)?.[1]) || null;
    const [s1, s2] = score.split(/[^\d]+/).filter(Boolean).map(Number);
    if (!map) continue;
    maps.push({ map, score1: s1 ?? null, score2: s2 ?? null, length, players: splitTeams(parsePlayers(area)) });
  }
  return { names, maps, overall: aggregate(maps) };
}

// Stats du match entier = somme des maps (moyennes pondérées par le nombre de rounds),
// comme le fait Liquipedia.
export function aggregate(maps) {
  const by = new Map();
  for (const mp of maps) {
    const rounds = (mp.score1 || 0) + (mp.score2 || 0);
    for (const p of mp.players) {
      if (!p.key) continue;
      const o = by.get(p.key) || { ...p, agents: [], rounds: 0, k: 0, d: 0, a: 0, fk: 0, fd: 0, acsR: 0, kastR: 0, adrR: 0, hsR: 0, rAcs: 0, rKast: 0, rAdr: 0, rHs: 0 };
      for (const ag of p.agents || []) if (!o.agents.includes(ag)) o.agents.push(ag);
      o.k += p.k || 0; o.d += p.d || 0; o.a += p.a || 0; o.fk += p.fk || 0; o.fd += p.fd || 0;
      if (p.acs != null) { o.acsR += p.acs * rounds; o.rAcs += rounds; }
      if (p.kast != null) { o.kastR += p.kast * rounds; o.rKast += rounds; }
      if (p.adr != null) { o.adrR += p.adr * rounds; o.rAdr += rounds; }
      if (p.hs != null) { o.hsR += p.hs * rounds; o.rHs += rounds; }
      by.set(p.key, o);
    }
  }
  return [...by.values()].map((o) => ({
    id: o.id, key: o.key, page: o.page, side: o.side, agents: o.agents,
    k: o.k, d: o.d, a: o.a, fk: o.fk, fd: o.fd,
    acs: o.rAcs ? Math.round(o.acsR / o.rAcs) : null,
    kast: o.rKast ? Math.round((o.kastR / o.rKast) * 10) / 10 : null,
    adr: o.rAdr ? Math.round(o.adrR / o.rAdr) : null,
    hs: o.rHs ? Math.round((o.hsR / o.rHs) * 10) / 10 : null,
  }));
}

// ---------- Wikitext : veto, VOD, VLR ----------
export function parseMatchWikitext(wt) {
  const tpls = templates(wt);
  const mp = tpls.find((t) => t.name === 'matchpage' || t.name === 'match');
  if (!mp) return {};
  const vetoT = tpls.find((t) => t.name === 'mapveto');
  let veto = null;
  if (vetoT) {
    const v = vetoT.params;
    const types = (plain(v.types) || '').split(',').map((s) => s.trim());
    const first = Number(plain(v.firstpick)) || 1;
    veto = [];
    types.forEach((type, i) => {
      if (type === 'decider') { if (v.decider) veto.push({ type, map: plain(v.decider) }); return; }
      const order = first === 1 ? [1, 2] : [2, 1];
      for (const team of order) {
        const map = plain(v[`t${team}map${i + 1}`]);
        if (map) veto.push({ type, team, map });
      }
    });
  }
  const vods = [];
  for (let i = 1; i <= 7; i++) {
    const m = mp.params[`map${i}`];
    if (!m) continue;
    const vod = plain(templates(m)[0]?.params?.vod);
    if (vod) vods.push({ map: i, url: vod });
  }
  if (plain(mp.params.vod)) vods.unshift({ map: 0, url: plain(mp.params.vod) });
  return { veto, vods: vods.length ? vods : null, vlr_id: plain(mp.params.vlr) };
}

/** matches : [{id, team1, team2, starts_at, team1_key, team2_key}] → { details, stats } */
export async function fetchDetails(matches) {
  const titles = matches.map((m) => matchPageTitle(m.id));
  const pages = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    for (const [k, v] of await fetchPages(titles.slice(i, i + 50))) pages.set(k, v);
  }
  const existing = matches.filter((m) => {
    const p = pages.get(matchPageTitle(m.id));
    return p && !p.missing;
  });
  const details = [];
  const stats = [];
  // Pages absentes : on les note (sans maps) pour ne pas les redemander à chaque passage.
  for (const m of matches) if (!existing.includes(m)) details.push({ match_id: m.id, maps: [] });
  for (let i = 0; i < existing.length; i += 4) {
    const group = existing.slice(i, i + 4);
    const html = await parse(group.map((m, k) => `<div id="mp-m-${k}">{{:${matchPageTitle(m.id)}}}</div>`).join('\n'));
    group.forEach((m, k) => {
      const start = html.indexOf(`id="mp-m-${k}"`);
      const next = html.indexOf(`id="mp-m-${k + 1}"`, start);
      const r = parseMatchRender(html.slice(start, next > 0 ? next : undefined));
      // Liquipedia et nous avons-nous les équipes dans le même ordre ?
      const swapped = r.names.length === 2 && keyOf(r.names[0]) === m.team2_key && keyOf(r.names[1]) === m.team1_key;
      const flip = (p) => ({ ...p, side: swapped ? 3 - p.side : p.side });
      const maps = r.maps.map((mp) => ({
        ...mp,
        score1: swapped ? mp.score2 : mp.score1,
        score2: swapped ? mp.score1 : mp.score2,
        players: mp.players.map(flip),
      }));
      const w = parseMatchWikitext(pages.get(matchPageTitle(m.id)).wt);
      details.push({ match_id: m.id, maps, veto: w.veto || null, vods: w.vods || null, vlr_id: w.vlr_id || null });
      for (const p of r.overall.map(flip)) {
        if (!p.key) continue;
        stats.push({
          match_id: m.id, player_key: p.key, player_id: p.id, player_page: p.page,
          team_key: p.side === 1 ? m.team1_key : m.team2_key, side: p.side, agents: p.agents,
          acs: p.acs, kills: p.k, deaths: p.d, assists: p.a, kast: p.kast, adr: p.adr, hs: p.hs, fk: p.fk, fd: p.fd,
          played_at: m.starts_at,
        });
      }
    });
  }
  return { details, stats };
}
