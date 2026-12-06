import { keyOf } from './wikitext.mjs';

// Lecture des matchs Valorant sur Liquipedia, via leur API wiki publique.
// Règles de Liquipedia : User-Agent qui identifie le projet, gzip, et au plus
// une requête « parse » toutes les 30 secondes. On en fait UNE par heure.
// Données sous licence CC BY-SA 3.0 : Liquipedia est cité sur le site.

const API = 'https://liquipedia.net/valorant/api.php';
const USER_AGENT = 'Matchpoint/1.0 (site de fans non commercial; https://github.com/cetcofficiel-bit/Matchpoint)';

// Deux listes générées par le module officiel de Liquipedia (MatchTicker) :
// à venir + en cours (tous niveaux de tournois, TBD compris), et terminés récemment.
const WIKITEXT = [
  '<div id="mp-upcoming">{{#invoke:Lua|invoke|module=MatchTicker/Custom|fn=mainPage|type=upcoming|limit=400|showAllTbdMatches=true}}</div>',
  '<div id="mp-recent">{{#invoke:Lua|invoke|module=MatchTicker/Custom|fn=mainPage|type=recent|limit=250}}</div>',
].join('\n');
// Passage complet : en plus, les 400 derniers matchs des tournois de niveau S, A et B
// (historique du haut niveau, pour les classements, brackets et bilans).
const HISTORY = '<div id="mp-history">{{#invoke:Lua|invoke|module=MatchTicker/Custom|fn=mainPage|type=recent|tiers=1,2,3|limit=400}}</div>';

export async function fetchLiquipediaHtml({ history = false } = {}) {
  const body = new URLSearchParams({
    action: 'parse',
    format: 'json',
    formatversion: '2',
    prop: 'text',
    contentmodel: 'wikitext',
    disablelimitreport: '1',
    title: 'Liquipedia:Matches',
    text: history ? `${WIKITEXT}\n${HISTORY}` : WIKITEXT,
  });
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(API, {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Encoding': 'gzip',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    if (res.ok) {
      const json = await res.json();
      if (json.error) throw new Error(`Liquipedia : ${json.error.info || json.error.code}`);
      const html = json.parse?.text;
      if (typeof html !== 'string') throw new Error('Liquipedia : réponse sans contenu');
      return html;
    }
    if ((res.status === 429 || res.status >= 500) && attempt === 1) {
      // On respecte la limite de 30 s avant de réessayer une seule fois.
      await new Promise((r) => setTimeout(r, 90_000));
      continue;
    }
    throw new Error(`Liquipedia HTTP ${res.status}`);
  }
}

// ---------- Lecture du HTML ----------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
const text = (html) => decode(String(html ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Contenu interne du premier élément dont la classe contient `cls` (gère les balises imbriquées du même type).
function inner(html, cls) {
  const re = new RegExp(`<(div|span|a|s)\\b[^>]*class="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"[^>]*>`, 'i');
  const m = re.exec(html);
  if (!m) return null;
  const tag = m[1].toLowerCase();
  let depth = 1;
  const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = m.index + m[0].length;
  let t;
  while ((t = tagRe.exec(html))) {
    depth += t[1] ? -1 : t[0].endsWith('/>') ? 0 : 1;
    if (depth === 0) return html.slice(m.index + m[0].length, t.index);
  }
  return html.slice(m.index + m[0].length);
}

/** « /valorant/Team_Heretics » ou lien rouge « index.php?title=X&redlink=1 » → titre de page. */
export function pageFromHref(href) {
  if (!href) return null;
  const h = decode(href);
  let t = h.match(/[?&]title=([^&#]+)/)?.[1] || h.match(/^\/valorant\/([^?#]+)/)?.[1];
  if (!t) return null;
  try { t = decodeURIComponent(t); } catch {}
  return t.replace(/_/g, ' ').trim() || null;
}

function parseOpponent(seg) {
  if (!seg) return { name: null, short: null, score: null, winner: false, page: null };
  const winner = /^\s*winner\b/.test(seg.cls || '');
  const html = seg.html;
  const full = inner(html, 'team-name');
  const short = inner(html, 'team-shortname');
  const bracket = inner(html, 'team-bracketname');
  let name = text(full) || text(bracket) || text(short);
  if (!name) name = text(inner(html, 'brkts-opponent-block-literal')) || text(inner(html, 'name')) || null;
  if (name && /^tbd$/i.test(name)) name = null;
  const scoreTxt = text(inner(html, 'match-ticker-card__opponent-score'));
  const score = /^\d+$/.test(scoreTxt) ? Number(scoreTxt) : null;
  const shortName = name ? text(short) || null : null;
  const nameBlock = inner(html, 'name') || '';
  const page = name ? pageFromHref(nameBlock.match(/href="([^"]+)"/)?.[1]) : null;
  return { name, short: shortName, score, winner, page };
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export function parseCards(html, nowMs = Date.now()) {
  // MediaWiki encode les « _ » des classes (match-ticker-card&#95;&#95;opponent).
  html = html.replace(/&#95;/g, '_');
  const starts = [...html.matchAll(/<div\b[^>]*class="match-ticker-card"[^>]*>/g)];
  const rows = [];
  for (let i = 0; i < starts.length; i++) {
    const open = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1].index : html.length;
    const card = html.slice(open.index, end);

    const ts = Number(card.match(/data-timestamp="(\d+)"/)?.[1] || open[0].match(/data-match-timestamp="(\d+)"/)?.[1]);
    const finished = /data-finished="finished"/.test(card);

    const oppIdx = card.search(/match-ticker-card__opponents/);
    const header = oppIdx > 0 ? card.slice(0, card.lastIndexOf('<', oppIdx)) : card;
    const bo = Number(text(header).match(/\bBo(\d+)\b/i)?.[1]) || null;
    // L'en-tête contient la date (compte à rebours) puis « Phase - BoX » : on garde la phase.
    const countdownTxt = text(inner(header, 'match-info-countdown'));
    let sectionTxt = text(header);
    if (countdownTxt) sectionTxt = sectionTxt.replace(countdownTxt, '');
    sectionTxt = sectionTxt.replace(/\bBo\d+\b/i, '').replace(/^[\s-]+|[\s-]+$/g, '').trim();

    // Les deux équipes
    const tourIdx = card.search(/match-ticker-card-tournament/);
    const oppZone = card.slice(oppIdx > 0 ? oppIdx : 0, tourIdx > 0 ? tourIdx : undefined);
    const oppStarts = [...oppZone.matchAll(/class="match-ticker-card__opponent(\s[^"]*)?"/g)];
    if (oppStarts.length !== 2) continue; // FFA ou bloc inattendu : ignoré
    const segs = oppStarts.map((m, k) => ({
      cls: (m[1] || '').trim(),
      html: oppZone.slice(m.index, k + 1 < oppStarts.length ? oppStarts[k + 1].index : undefined),
    }));
    const [o1, o2] = segs.map(parseOpponent);

    // Tournoi
    const tourBlock = tourIdx > 0 ? card.slice(tourIdx) : '';
    const tourName = inner(tourBlock, 'match-ticker-card-tournament-name');
    const tourHref = tourName?.match(/href="([^"]+)"/)?.[1] || '';
    const tournament = text(tourName) || null;
    const highlighted = /match-ticker-card-tournament\s[^"]*tournament-highlighted-bg/.test(card);

    const matchId = card.match(/Match(?::|%3A)ID[_ ]([A-Za-z0-9_\-]+)/)?.[1];
    const id = `lp:${matchId || hash(`${tourHref}|${o1.name}|${o2.name}|${ts}`)}`;

    const startsAt = Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : null;
    // En direct : commencé, pas terminé, et dans une durée plausible (BO1 2 h, BO3 4 h, BO5 6 h).
    // Au-delà, le match est sûrement fini mais Liquipedia n'a pas encore le résultat :
    // on le range dans les résultats, « en attente », au lieu de le laisser « en direct ».
    const liveWindow = ((bo || 3) + 1) * 3600e3;
    const started = startsAt && ts * 1000 <= nowMs;
    const status = finished ? 'completed' : !started ? 'upcoming' : nowMs - ts * 1000 < liveWindow ? 'live' : 'completed';

    rows.push({
      id,
      status,
      starts_at: startsAt,
      ended_at: null,
      best_of: bo,
      team1: o1.name, team1_acronym: o1.short, team1_logo: null, team1_location: null,
      team2: o2.name, team2_acronym: o2.short, team2_logo: null, team2_location: null,
      score1: o1.score, score2: o2.score,
      winner: finished ? (o1.winner ? 1 : o2.winner ? 2 : null) : null,
      league_name: tournament,
      league_image: null,
      serie_name: sectionTxt || null,
      tournament_name: null,
      tier: highlighted ? 's' : null,
      stream_url: null,
      tournament_page: pageFromHref(tourHref),
      team1_key: keyOf(o1.page || o1.name), team2_key: keyOf(o2.page || o2.name),
      team1_page: o1.page, team2_page: o2.page,
    });
  }
  return rows;
}
