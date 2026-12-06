// PandaScore ne sert plus qu'à compléter les matchs Liquipedia :
// logos des équipes et liens de stream. Optionnel : sans jeton, on s'en passe.

const PS_BASE = 'https://api.pandascore.co/valorant/matches';

export const normName = (s) =>
  String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(e-?sports?|gaming|club)\b/g, '')
    .replace(/[^a-z0-9]/g, '');

async function get(kind, token, params) {
  const url = new URL(`${PS_BASE}/${kind}`);
  for (const [k, v] of Object.entries({ per_page: 100, ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`PandaScore HTTP ${res.status} sur ${kind}`);
  return res.json();
}

function pickStream(streams = []) {
  const s =
    streams.find((x) => x.language === 'fr' && x.official) ||
    streams.find((x) => x.main) ||
    streams.find((x) => x.official) ||
    streams[0];
  return s?.raw_url || null;
}

/** Renvoie { logos: Map(nomNormalisé → url), streams: [{pair, t, url}] } ou null si indisponible. */
export async function loadPandascoreExtras(token) {
  if (!token) return null;
  try {
    const lists = await Promise.all([
      get('running', token, {}),
      get('upcoming', token, { sort: 'begin_at' }),
      get('past', token, { 'filter[status]': 'finished', sort: '-begin_at' }),
    ]);
    const logos = new Map();
    const streams = [];
    for (const m of lists.flat()) {
      const teams = (m.opponents || []).map((o) => o.opponent).filter(Boolean);
      for (const t of teams) if (t.image_url && t.name) logos.set(normName(t.name), t.image_url);
      const url = pickStream(m.streams_list);
      const t = Date.parse(m.begin_at || m.scheduled_at || '');
      if (url && teams.length === 2 && Number.isFinite(t)) {
        streams.push({ pair: teams.map((x) => normName(x.name)).sort().join('|'), t, url });
      }
    }
    return { logos, streams };
  } catch (e) {
    console.warn(`PandaScore indisponible, on continue sans logos ni streams (${e.message})`);
    return null;
  }
}

export function enrich(rows, extras) {
  if (!extras) return 0;
  let hits = 0;
  for (const r of rows) {
    const n1 = normName(r.team1), n2 = normName(r.team2);
    r.team1_logo = (n1 && extras.logos.get(n1)) || null;
    r.team2_logo = (n2 && extras.logos.get(n2)) || null;
    if (r.team1_logo || r.team2_logo) hits++;
    if (r.status !== 'completed' && n1 && n2 && r.starts_at) {
      const pair = [n1, n2].sort().join('|');
      const t = Date.parse(r.starts_at);
      const s = extras.streams.find((x) => x.pair === pair && Math.abs(x.t - t) < 6 * 3600e3);
      if (s) r.stream_url = s.url;
    }
  }
  return hits;
}
