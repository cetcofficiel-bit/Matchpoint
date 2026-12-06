// Historique complet : tous les matchs terminés d'une compétition, via le module
// MatchTicker de Liquipedia filtré par tournoi (sous-pages comprises).
// Plusieurs compétitions par requête « parse » (une toutes les 31 s au plus).

import { parse } from './palmares.mjs';
import { parseCards } from './liquipedia.mjs';

export const PER_PARSE = 6;

const ticker = (page, i) =>
  `<div id="mp-b${i}">{{#invoke:Lua|invoke|module=MatchTicker/Custom|fn=mainPage|type=recent|limit=300|queryByParent=true|tournament1=${page}}}</div>`;

// pages : titres de pages de compétitions. Renvoie { rows, done } : les matchs lus
// et les pages effectivement interrogées (à marquer comme faites).
export async function fetchTournamentMatches(pages, maxParses) {
  const rows = [];
  const done = [];
  for (let i = 0; i < maxParses && i * PER_PARSE < pages.length; i++) {
    const batch = pages.slice(i * PER_PARSE, i * PER_PARSE + PER_PARSE);
    let html;
    try {
      html = await parse(batch.map(ticker).join('\n'));
    } catch (e) {
      console.warn(`Historique illisible (${batch[0]}…) : ${e.message}`);
      if (/429/.test(e.message)) break;
      continue;
    }
    // Un ticker filtré par compétition n'affiche pas le nom du tournoi sur ses cartes :
    // on découpe la réponse par bloc pour rattacher chaque match à la compétition demandée.
    batch.forEach((page, k) => {
      const from = html.indexOf(`id="mp-b${k}"`);
      if (from < 0) return;
      const to = html.indexOf(`id="mp-b${k + 1}"`, from);
      for (const r of parseCards(html.slice(from, to > 0 ? to : undefined))) {
        if (r.status !== 'completed') continue;
        if (!r.tournament_page) r.tournament_page = page;
        rows.push(r);
      }
    });
    done.push(...batch);
  }
  return { rows, done };
}
