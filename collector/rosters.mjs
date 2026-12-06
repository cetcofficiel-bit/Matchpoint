// Effectif ACTUEL des équipes : liste des joueurs actifs générée par le module
// officiel de Liquipedia (Features/Squad/Auto), plusieurs équipes par requête « parse ».

import { parse } from './palmares.mjs';
import { decode, pageFromHref } from './liquipedia.mjs';
import { keyOf } from './wikitext.mjs';

const ROLES = ['duelist', 'initiator', 'controller', 'sentinel', 'flex', 'igl', 'in-game leader'];
const text = (h) => decode(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function parseSquad(html) {
  const players = [];
  for (const row of html.split(/<tr\b/i).slice(1)) {
    const tds = row.split(/<td\b/i).slice(1).map((s) => s.slice(s.indexOf('>') + 1));
    if (!tds.length) continue;
    const first = tds[0];
    if (!/<b\b/i.test(first)) continue; // ligne d'en-tête
    const a = first.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const id = text(a?.[2]) || text(first);
    if (!id) continue;
    const page = pageFromHref(a?.[1]) || id;
    const country = decode(first.match(/<img\b[^>]*alt="([^"]+)"/i)?.[1] || first.match(/<span\b[^>]*class="flag"[^>]*title="([^"]+)"/i)?.[1] || '') || null;
    const cells = tds.slice(1).map(text);
    const role = cells.find((c) => ROLES.some((r) => c.toLowerCase().includes(r))) || null;
    players.push({ id, key: keyOf(page), page, country, role });
  }
  return players;
}

/** teams : [{key, page}] (20 max par appel) → [{key, roster}] */
export async function fetchRosters(teams) {
  const wikitext = teams
    .map((t, i) => `<div id="mp-squad-${i}">{{#invoke:Lua|invoke|module=Features/Squad/Auto|fn=run|team=${t.page.replace(/[|{}]/g, '')}|type=player|status=active}}</div>`)
    .join('\n');
  const html = await parse(wikitext);
  const out = [];
  teams.forEach((t, i) => {
    const start = html.indexOf(`id="mp-squad-${i}"`);
    if (start < 0) return;
    const next = html.indexOf(`id="mp-squad-${i + 1}"`, start);
    const block = html.slice(start, next > 0 ? next : undefined);
    out.push({ key: t.key, roster: parseSquad(block) });
  });
  return out;
}
