// Effectif ACTUEL des équipes : liste des joueurs actifs générée par le module
// officiel de Liquipedia (Features/Squad/Auto), 20 équipes par requête « parse ».
// Sur le wiki Valorant, ce tableau mélange joueurs, remplaçants, staff et créateurs de
// contenu : la colonne « rôle » permet de les séparer.

import { parse } from './palmares.mjs';
import { decode, pageFromHref } from './liquipedia.mjs';
import { keyOf } from './wikitext.mjs';

const text = (h) => decode(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\[\s*\d+(\.\d+)?\s*\]/g, '').replace(/\s+/g, ' ').trim();

/** Catégorie d'une personne d'après son rôle dans l'équipe. */
export function kindOf(role) {
  const r = (role || '').toLowerCase();
  if (!r) return 'player';
  if (/content|creator|streamer|influencer|ambassador|caster|host/.test(r)) return 'creator';
  if (/coach|analyst|manager|director|performance|psycholog|strateg|owner|ceo|staff/.test(r)) return 'staff';
  if (/sub|stand-?in|reserve|bench/.test(r)) return 'sub';
  if (/inactive|loan/.test(r)) return 'inactive';
  if (/igl|captain|leader|duelist|initiator|controller|sentinel|flex|player/.test(r)) return 'player';
  return 'staff'; // rôle inconnu : la logique de Liquipedia le considère comme non-joueur
}

export function parseSquad(html) {
  html = html.replace(/&#95;/g, '_');
  const people = [];
  let header = null;
  for (const row of html.split(/<tr\b/i).slice(1)) {
    const cells = row.split(/<t[dh]\b/i).slice(1).map((s) => s.slice(s.indexOf('>') + 1));
    if (!cells.length) continue;
    const texts = cells.map(text);
    if (/^\s*ID\s*$/i.test(texts[0]) || !/<b\b/i.test(cells[0])) {
      header = texts.map((t) => t.toLowerCase());
      continue;
    }
    const first = cells[0];
    const a = first.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const id = text(a?.[2]) || texts[0];
    if (!id) continue;
    const page = pageFromHref(a?.[1]) || id;
    const country = decode(first.match(/<img\b[^>]*alt="([^"]+)"/i)?.[1] || first.match(/<span\b[^>]*class="flag"[^>]*title="([^"]+)"/i)?.[1] || '') || null;
    // Colonnes : ID, Nom, Rôle (sans titre), Date d'arrivée — on s'appuie sur l'en-tête quand il existe
    const nameIdx = header ? header.findIndex((h) => h === 'name') : 1;
    const joinIdx = header ? header.findIndex((h) => h.includes('join')) : -1;
    const roleIdx = header ? header.findIndex((h, i) => i > 0 && h === '' ) : 2;
    const role = roleIdx > 0 ? texts[roleIdx] || null : null;
    const joined = joinIdx > 0 ? (texts[joinIdx].match(/\d{4}-\d{2}-\d{2}/)?.[0] || null) : null;
    people.push({
      id, key: keyOf(page), page, country: country === 'Non-representing' ? null : country,
      name: nameIdx > 0 ? texts[nameIdx] || null : null,
      role, kind: kindOf(role), joined,
    });
  }
  return people;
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
    out.push({ key: t.key, roster: parseSquad(html.slice(start, next > 0 ? next : undefined)) });
  });
  return out;
}
