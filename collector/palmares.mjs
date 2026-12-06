// Vainqueurs et finalistes des compétitions de Tier S, A et B, par année,
// via le module officiel « TournamentsListing » de Liquipedia (requête « parse »,
// une toutes les 31 secondes au plus).

import { decode, pageFromHref } from './liquipedia.mjs';
import { keyOf } from './wikitext.mjs';

const API = 'https://liquipedia.net/valorant/api.php';
const USER_AGENT = 'Matchpoint/1.0 (site de fans non commercial; https://github.com/cetcofficiel-bit/Matchpoint)';
let lastParse = 0;
export const markParse = () => { lastParse = Date.now(); };

export async function parse(wikitext) {
  const wait = lastParse + 31_000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastParse = Date.now();
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      action: 'parse', format: 'json', formatversion: '2', prop: 'text', contentmodel: 'wikitext',
      disablelimitreport: '1', title: 'Liquipedia:Matches', text: wikitext,
    }),
  });
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`Liquipedia : ${json.error.info}`);
  return json.parse?.text || '';
}

function cells(rowHtml) {
  const out = [];
  const re = /<td\b[^>]*>/gi;
  const starts = [...rowHtml.matchAll(re)];
  for (let i = 0; i < starts.length; i++) {
    out.push(rowHtml.slice(starts[i].index, i + 1 < starts.length ? starts[i + 1].index : rowHtml.length));
  }
  return out;
}

function teamsIn(cell) {
  const teams = new Map();
  for (const a of cell.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const page = pageFromHref(a[1]);
    if (!page || /^(File|Special|Category|Help):/i.test(page)) continue;
    const label = decode(a[2].replace(/<[^>]+>/g, '')).trim();
    const title = decode(a[0].match(/title="([^"]*)"/)?.[1] || '').replace(/\s*\(page does not exist\)$/, '');
    const name = label || title || page;
    const key = keyOf(page);
    if (key && !teams.has(key)) teams.set(key, { key, page, name });
  }
  // Une même équipe a souvent deux liens (logo et nom) : on garde celui qui a un texte.
  return [...teams.values()];
}

export function parseListing(html) {
  const out = [];
  const rows = html.split(/<tr\b/i).slice(1);
  for (const row of rows) {
    const tds = cells(row);
    if (tds.length < 4) continue;
    const tourCell = tds.find((c) => /data-sort-value=/.test(c) && /<a\b/.test(c));
    const tourHref = tourCell?.match(/<a\b[^>]*href="([^"]+)"/)?.[1];
    const tournament_page = pageFromHref(tourHref);
    if (!tournament_page || /Cancelled/.test(row)) continue;
    const [winCell, runCell] = tds.slice(-2);
    for (const [cell, place] of [[winCell, '1'], [runCell, '2']]) {
      for (const t of teamsIn(cell)) {
        if (/^tbd$/i.test(t.name)) continue;
        out.push({ tournament_page, team_key: t.key, alt_key: keyOf(t.name), team_name: t.name, team_page: t.page, placement: place, place_min: Number(place) });
      }
    }
  }
  return out;
}

/** Palmarès d'une année (Tier S, A, B). */
export async function fetchYear(year) {
  const html = await parse(
    `{{#invoke:Lua|invoke|module=TournamentsListing/CardList/Custom|fn=run|tier1=1|tier2=2|tier3=3|year=${year}|limit=2000|showTier=false}}`,
  );
  return parseListing(html);
}
