(() => {
  const { SUPABASE_URL, SUPABASE_KEY } = window.MP_CONFIG;
  const LP = 'https://liquipedia.net/valorant/';
  const view = document.getElementById('view');
  const $ = (id) => document.getElementById(id);

  // =============================================================== Données
  async function api(path, init) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  const q = encodeURIComponent;
  const inList = (vals) => `in.(${vals.map((v) => `"${String(v).replace(/["\\]/g, '\\$&')}"`).join(',')})`;
  const M_FIELDS = 'id,status,starts_at,best_of,team1,team2,team1_key,team2_key,team1_logo,team2_logo,team1_acronym,team2_acronym,score1,score2,winner,comp_name,comp_page,tournament_page,tier,region,serie_name,stream_url,has_details';

  // =============================================================== Formatage
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
  const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const usdFull = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
  const usdShort = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', notation: 'compact', maximumSignificantDigits: 3 });
  const usd = { format: (v) => (v >= 100000 ? usdShort : usdFull).format(v) };
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const fmtDate = (iso) => (iso ? dateFmt.format(new Date(`${iso.slice(0, 10)}T12:00:00`)) : '');
  function fmtRange(a, b) {
    if (!a) return 'Dates à confirmer';
    if (!b || a === b) return fmtDate(a);
    return a.slice(0, 4) === b.slice(0, 4) ? `${shortDay.format(new Date(`${a}T12:00:00`))} au ${fmtDate(b)}` : `${fmtDate(a)} au ${fmtDate(b)}`;
  }
  function dayLabel(d) {
    const diff = Math.round((new Date(d.toDateString()) - new Date(new Date().toDateString())) / 864e5);
    if (diff === 0) return "Aujourd'hui";
    if (diff === 1) return 'Demain';
    if (diff === -1) return 'Hier';
    return cap(dayFmt.format(d));
  }
  function whenShort(iso) {
    const d = new Date(iso);
    const diff = Math.round((new Date(d.toDateString()) - new Date(new Date().toDateString())) / 864e5);
    if (diff === 0) return timeFmt.format(d);
    if (diff === 1) return `Demain ${timeFmt.format(d)}`;
    if (diff === -1) return 'Hier';
    return shortDay.format(d);
  }
  function relative(date) {
    const mins = Math.round((date - Date.now()) / 60000);
    const abs = Math.abs(mins);
    const t = abs < 1 ? "moins d'une minute" : abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.floor(abs / 60)} h` : `${Math.round(abs / 1440)} j`;
    return mins >= 0 ? `dans ${t}` : `il y a ${t}`;
  }
  const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const num1 = (v) => (v == null ? '-' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 1 }));

  // Pays, régions, niveaux, phases
  const ISO = {
    Argentina: 'AR', Armenia: 'AM', Australia: 'AU', Austria: 'AT', Belgium: 'BE', Brazil: 'BR', Bulgaria: 'BG', Canada: 'CA', Chile: 'CL', China: 'CN',
    Colombia: 'CO', Croatia: 'HR', Cyprus: 'CY', 'Czech Republic': 'CZ', Czechia: 'CZ', Denmark: 'DK', Egypt: 'EG', Estonia: 'EE', Finland: 'FI', France: 'FR',
    Georgia: 'GE', Germany: 'DE', Greece: 'GR', 'Hong Kong': 'HK', Hungary: 'HU', India: 'IN', Indonesia: 'ID', Iran: 'IR', Ireland: 'IE', Israel: 'IL', Italy: 'IT',
    Japan: 'JP', Jordan: 'JO', Kazakhstan: 'KZ', Kuwait: 'KW', Latvia: 'LV', Lebanon: 'LB', Lithuania: 'LT', Macau: 'MO', Malaysia: 'MY', Mexico: 'MX',
    Mongolia: 'MN', Morocco: 'MA', Netherlands: 'NL', 'New Zealand': 'NZ', 'North Macedonia': 'MK', Norway: 'NO', Pakistan: 'PK', Peru: 'PE', Philippines: 'PH',
    Poland: 'PL', Portugal: 'PT', Qatar: 'QA', Romania: 'RO', Russia: 'RU', 'Saudi Arabia': 'SA', Serbia: 'RS', Singapore: 'SG', Slovakia: 'SK', Slovenia: 'SI',
    'South Africa': 'ZA', 'South Korea': 'KR', Korea: 'KR', Spain: 'ES', Sweden: 'SE', Switzerland: 'CH', Taiwan: 'TW', Thailand: 'TH', Tunisia: 'TN',
    Turkey: 'TR', 'Türkiye': 'TR', Ukraine: 'UA', 'United Arab Emirates': 'AE', 'United Kingdom': 'GB', England: 'GB', 'United States': 'US', USA: 'US',
    Uruguay: 'UY', Uzbekistan: 'UZ', Venezuela: 'VE', Vietnam: 'VN', 'Viet Nam': 'VN',
  };
  const REGION_FR = {
    International: 'International', Europe: 'Europe', EMEA: 'EMEA', Americas: 'Amériques', Pacific: 'Pacifique', China: 'Chine',
    'North America': 'Amérique du Nord', 'South America': 'Amérique du Sud', 'Latin America': 'Amérique latine', 'Asia-Pacific': 'Asie-Pacifique',
    Asia: 'Asie', 'Southeast Asia': 'Asie du Sud-Est', 'South Asia': 'Asie du Sud', Oceania: 'Océanie', CIS: 'CEI', MENA: 'Moyen-Orient',
  };
  let frNames;
  try { frNames = new Intl.DisplayNames(['fr'], { type: 'region' }); } catch { frNames = null; }
  const flagOf = (iso) => (iso ? String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '');
  function place(name, withFlag = true) {
    if (!name || name === 'Non-representing') return '';
    const iso = ISO[name];
    const fr = REGION_FR[name] || (iso && frNames ? frNames.of(iso) : null) || name;
    return `${withFlag && iso ? `${flagOf(iso)} ` : ''}${esc(fr)}`;
  }
  const TIER_NAMES = { S: 'Élite', A: 'Majeur', B: 'Régional', C: 'Amateur', D: 'Amateur' };
  const tierBadge = (t) => (t ? `<span class="tier tier-${esc(t.toLowerCase())}" title="Niveau ${esc(t)} : ${TIER_NAMES[t] || ''}">${esc(t)}</span>` : '');
  const STAGES = [
    [/^grand finals?$/i, 'Grande finale'], [/^finals?$/i, 'Finale'], [/^semi-?finals?$/i, 'Demi-finales'], [/^quarter-?finals?$/i, 'Quarts de finale'],
    [/^playoffs?$/i, 'Phase finale'], [/^upper bracket/i, 'Tableau haut'], [/^lower bracket/i, 'Tableau bas'], [/^group stage$/i, 'Phase de groupes'],
    [/^swiss stage$/i, 'Phase suisse'], [/^showmatch/i, 'Exhibition'], [/^group ([a-z0-9]+)$/i, 'Groupe $1'], [/^day (\d+)$/i, 'Jour $1'],
    [/^round (\d+)$/i, 'Tour $1'], [/^week (\d+)$/i, 'Semaine $1'], [/^qualifiers?$/i, 'Qualifications'], [/^overall series$/i, 'Série'],
  ];
  const stageFr = (st) => { if (!st) return ''; for (const [re, fr] of STAGES) if (re.test(st)) return st.replace(re, fr); return st; };
  const STAFF_FR = (r) => ({ 'head coach': 'coach principal', 'assistant coach': 'coach adjoint', coach: 'coach', analyst: 'analyste', manager: 'manager' }[(r || '').toLowerCase()] || (r || 'staff').toLowerCase());
  const shortComp = (n) => String(n || '').replace(/^VALORANT /, '').replace(/^VCT (\d{4}): /, 'VCT $1 ');
  const OFFICIAL = /\b(VCT|Champions Tour|VALORANT Champions|VALORANT Masters|Masters|Challengers|Game Changers|Ascension|Red Bull Home Ground|Esports World Cup)\b/i;
  const isImportantComp = (t) => (t.tier && t.tier <= 2) || (OFFICIAL.test(t.name) && !/(open|closed) qualifier/i.test(t.name) && t.tier && t.tier <= 3);

  // Régions regroupées comme sur le circuit officiel
  function bucket(m) {
    const s = `${m.region || ''} ${m.comp_name || ''}`;
    if (/china|chine/i.test(s)) return 'chine';
    if (/americas|america|brazil|latam|latin|argentina|chile|mexico/i.test(s)) return 'ameriques';
    if (/pacific|asia|korea|japan|sea\b|oceania|thailand|indonesia|philippines|vietnam|singapore|india/i.test(s)) return 'pacifique';
    if (/emea|europe|türkiye|turkey|mena|middle east|cis|dach|france|spain|germany|italy|poland|nordic|uk\b|portugal/i.test(s)) return 'emea';
    if (/international|champions|masters|world/i.test(s)) return 'international';
    return 'autres';
  }
  const BUCKETS = [['', 'Toutes'], ['international', 'International'], ['ameriques', 'Amériques'], ['emea', 'EMEA'], ['pacifique', 'Pacifique'], ['chine', 'Chine']];

  // Logos : tuile identique, image centrée, sinon sigle
  function initials(acr, name) {
    const a = String(acr || '').trim();
    if (a && a.length <= 4 && /^[\p{L}\p{N}.]+$/u.test(a)) return a.toUpperCase();
    const words = String(name || '?').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  }
  const logoTile = (src, label, size = '') =>
    `<span class="logo${size ? ` logo-${size}` : ''}" data-l="${esc(label)}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
  const teamName = (m, n) => m[`team${n}`] || 'À déterminer';
  const teamLogo = (m, n, size) => logoTile(m[`team${n}_logo`], initials(m[`team${n}_acronym`], m[`team${n}`]), size);
  const link = {
    team: (key, label) => (key ? `<a href="#/equipe/${q(key)}">${esc(label)}</a>` : esc(label)),
    player: (key, label) => (key ? `<a href="#/joueur/${q(key)}">${esc(label)}</a>` : esc(label)),
    comp: (page, label) => (page ? `<a href="#/competition/${q(page)}">${esc(label)}</a>` : esc(label)),
  };
  const lpLink = (page) => (page ? `<p class="small" style="margin-top:1.5rem"><a class="muted" href="${LP}${esc(page.replace(/ /g, '_'))}" rel="noopener" target="_blank">${icon('book')} Voir sur Liquipedia (en anglais)</a></p>` : '');
  const section = (ico, title, body, more = '') => (body ? `<section class="section"><div class="section-h"><h2>${icon(ico)}${title}</h2>${more}</div>${body}</section>` : '');
  const empty = (txt) => `<p class="empty">${txt}</p>`;
  const form = (arr) => (arr || []).map((r) => `<span class="pill ${r === 'V' ? 'ok' : ''}" style="padding:0.15rem 0.45rem">${r}</span>`).join(' ');

  // =============================================================== Carte de match
  function mcard(m, { big = false, comp = true, time = false } = {}) {
    const live = m.status === 'live', done = m.status === 'completed';
    const w1 = done && m.winner === 1, w2 = done && m.winner === 2;
    const noScore = m.score1 == null && m.score2 == null;
    const pending = done && m.winner == null;
    const right = live ? '<span class="live">EN DIRECT</span>'
      : pending ? '<span class="gold">Résultat en attente</span>'
      : m.starts_at ? `<span>${time ? timeFmt.format(new Date(m.starts_at)) : whenShort(m.starts_at)}</span>` : '';
    const stage = stageFr(m.serie_name);
    const topLeft = comp ? `${tierBadge(m.tier)}<span class="comp">${esc(shortComp(m.comp_name))}</span>` : `<span class="comp">${esc(stage)}</span>`;
    const foot = [comp ? stage : '', m.best_of ? `BO${m.best_of}` : ''].filter(Boolean).join(' • ');
    const footHtml = foot || m.has_details ? `<div class="mcard-foot"><span>${esc(foot)}</span><span class="right">${m.has_details ? `<span class="pill ok">${icon('chart')} Stats</span>` : ''}</span></div>` : '';
    if (big) {
      const score = (live || done) && !noScore
        ? `<span class="${w2 ? 'l' : ''}">${m.score1 ?? 0}</span><span class="sep">:</span><span class="${w1 ? 'l' : ''}">${m.score2 ?? 0}</span>`
        : `<span class="vs">${m.best_of ? `BO${m.best_of}` : 'VS'}</span>`;
      return `
        <a class="mcard big${live ? ' is-live' : ''}" href="#/match/${q(m.id)}">
          <div class="mcard-top">${topLeft}<span class="right">${right}</span></div>
          <div class="mcard-body">
            <div class="mteam${w2 ? ' lost' : ''}">${teamLogo(m, 1, 'l')}<span class="nm">${esc(teamName(m, 1))}</span></div>
            <div class="mscore">${score}</div>
            <div class="mteam r${w1 ? ' lost' : ''}">${teamLogo(m, 2, 'l')}<span class="nm">${esc(teamName(m, 2))}</span></div>
          </div>${footHtml}
        </a>`;
    }
    // Carte compacte : une ligne par équipe, score à droite (lisible même sur petit écran)
    const showScore = (live || done) && !noScore;
    const row = (n, won, lost) => `
      <div class="mrow${lost ? ' lost' : ''}">${teamLogo(m, n, 's')}<span class="nm">${esc(teamName(m, n))}</span>
        <span class="sc">${showScore ? (m[`score${n}`] ?? 0) : ''}${won ? '<span class="win-dot" aria-label="vainqueur"></span>' : ''}</span></div>`;
    return `
      <a class="mcard${live ? ' is-live' : ''}" href="#/match/${q(m.id)}">
        <div class="mcard-top">${topLeft}<span class="right">${right}</span></div>
        <div class="mrows">${row(1, w1, w2)}${row(2, w2, w1)}</div>
        ${footHtml}
      </a>`;
  }
  function byDay(rows) {
    const out = [];
    for (const m of rows) {
      const d = m.starts_at ? new Date(m.starts_at) : null;
      const k = d ? dayKey(d) : 'tbd';
      if (!out.length || out[out.length - 1].k !== k) out.push({ k, label: d ? dayLabel(d) : 'Date à confirmer', rows: [] });
      out[out.length - 1].rows.push(m);
    }
    return out.map((g) => `<h3 class="day-h">${esc(g.label)}</h3><div class="stack">${g.rows.map((m) => mcard(m, { time: g.k !== 'tbd' })).join('')}</div>`).join('');
  }
  const known = (m) => m.team1 || m.team2;

  // =============================================================== En-tête : direct et synchro
  let liveCache = [];
  async function refreshHeader() {
    try {
      const [live, last] = await Promise.all([
        api('mp_matches?select=id&featured=eq.true&status=eq.live'),
        api('rpc/mp_last_sync', { method: 'POST', body: '{}' }),
      ]);
      liveCache = live;
      $('count-live').textContent = live.length || '';
      $('sync').textContent = last ? `Mis à jour ${relative(new Date(last))}` : '';
    } catch { /* rien */ }
  }

  // =============================================================== Accueil
  async function homeView() {
    const since = new Date(Date.now() - 3 * 3600e3).toISOString();
    const today = todayISO();
    const [live, upcoming, results, comps] = await Promise.all([
      api(`mp_matches?select=${M_FIELDS}&featured=eq.true&status=eq.live&order=tier.asc.nullslast,starts_at.asc`),
      api(`mp_matches?select=${M_FIELDS}&featured=eq.true&status=eq.upcoming&starts_at=gte.${since}&order=starts_at.asc&limit=40`),
      api(`mp_matches?select=${M_FIELDS}&featured=eq.true&status=eq.completed&winner=not.is.null&order=starts_at.desc&limit=6`),
      api(`mp_tournaments?select=page,name,tier,tier_label,region,start_date,end_date,prize_usd&tier=lte.3&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,end_date.asc&limit=40`),
    ]);
    const next = upcoming.filter(known);
    const firstDay = next[0]?.starts_at ? dayKey(new Date(next[0].starts_at)) : null;
    const nextDay = next.filter((m) => m.starts_at && dayKey(new Date(m.starts_at)) === firstDay).slice(0, 8);
    const running = comps.filter(isImportantComp).slice(0, 10);

    view.innerHTML = `
      ${live.length ? section('swords', `<span class="live">EN DIRECT</span>`, `<div class="stack">${live.map((m) => mcard(m, { big: true })).join('')}</div>`) : ''}
      ${section('calendar', nextDay.length ? dayLabel(new Date(nextDay[0].starts_at)) : 'À venir',
        nextDay.length ? `<div class="stack">${nextDay.map((m) => mcard(m)).join('')}</div>` : empty('Aucun match prévu pour le moment.'),
        '<a href="#/matchs">Calendrier</a>')}
      ${section('history', 'Derniers résultats', results.length ? `<div class="stack">${results.map((m) => mcard(m)).join('')}</div>` : '', '<a href="#/matchs/resultats">Tout voir</a>')}
      ${section('trophy', 'Compétitions en cours', running.length ? `<div class="hscroll">${running.map((t) => `
        <a class="ccard" href="#/competition/${q(t.page)}">
          <span>${tierBadge(t.tier_label)}</span>
          <span class="t">${esc(shortComp(t.name))}</span>
          <span class="s">Jusqu'au ${fmtDate(t.end_date)}${t.prize_usd ? ` • <span class="prize">${usd.format(t.prize_usd)}</span>` : ''}</span>
        </a>`).join('')}</div>` : '', '<a href="#/competitions">Toutes</a>')}`;
  }

  // =============================================================== Matchs
  const matchState = { region: '' };
  async function matchesView(tab) {
    const since = new Date(Date.now() - 3 * 3600e3).toISOString();
    const isRes = tab === 'resultats';
    const rows = isRes
      ? await api(`mp_matches?select=${M_FIELDS}&featured=eq.true&status=eq.completed&order=starts_at.desc&limit=200`)
      : (await api(`mp_matches?select=${M_FIELDS}&featured=eq.true&status=in.(live,upcoming)&starts_at=gte.${new Date(Date.now() - 8 * 3600e3).toISOString()}&order=starts_at.asc&limit=300`))
        .filter((m) => known(m) && (m.status === 'live' || m.starts_at >= since));
    view.innerHTML = `
      <h1 class="page-title">Matchs</h1>
      <nav class="seg" aria-label="Période">
        <a href="#/matchs" ${!isRes ? 'aria-current="page"' : ''}>À venir</a>
        <a href="#/matchs/resultats" ${isRes ? 'aria-current="page"' : ''}>Résultats</a>
      </nav>
      <div class="chips" role="group" aria-label="Région">${BUCKETS.map(([k, l]) => `<button class="chip" data-r="${k}" aria-pressed="${matchState.region === k}">${l}</button>`).join('')}</div>
      <div id="list"></div>`;
    const draw = () => {
      const list = rows.filter((m) => !matchState.region || bucket(m) === matchState.region);
      const live = list.filter((m) => m.status === 'live');
      const rest = list.filter((m) => m.status !== 'live');
      $('list').innerHTML = list.length
        ? `${live.length ? `<h3 class="day-h"><span class="live">EN DIRECT</span></h3><div class="stack">${live.map((m) => mcard(m)).join('')}</div>` : ''}${byDay(rest)}`
        : empty(isRes ? 'Aucun résultat pour cette région.' : 'Aucun match prévu pour cette région.');
    };
    view.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
      matchState.region = b.dataset.r;
      view.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    }));
    draw();
  }

  // =============================================================== Page match
  function statsTable(players, side, teamKey, label, logo) {
    const rows = players.filter((p) => p.side === side).sort((a, b) => (b.acs ?? 0) - (a.acs ?? 0));
    if (!rows.length) return '';
    const best = Math.max(...players.map((p) => p.acs ?? 0));
    return `
      <div class="stats-wrap">
        <div class="stats-team">${logo}${link.team(teamKey, label)}</div>
        <div class="stats-scroll"><table class="st">
          <thead><tr><th>Joueur</th><th>ACS</th><th>K</th><th>D</th><th>A</th><th>+/-</th><th>KAST</th><th>ADR</th><th>HS%</th><th>FK</th><th>FD</th></tr></thead>
          <tbody>${rows.map((p) => {
            const diff = (p.k ?? 0) - (p.d ?? 0);
            return `<tr>
              <td>${link.player(p.key, p.id)}<span class="ag">${esc((p.agents || []).join(', '))}</span></td>
              <td class="${p.acs === best ? 'hi' : ''}">${p.acs ?? '-'}</td><td>${p.k ?? '-'}</td><td>${p.d ?? '-'}</td><td>${p.a ?? '-'}</td>
              <td class="${diff > 0 ? 'good' : diff < 0 ? 'bad' : ''}">${diff > 0 ? '+' : ''}${diff}</td>
              <td>${p.kast != null ? `${num1(p.kast)}%` : '-'}</td><td>${p.adr ?? '-'}</td><td>${p.hs != null ? `${num1(p.hs)}%` : '-'}</td>
              <td>${p.fk ?? '-'}</td><td>${p.fd ?? '-'}</td></tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>`;
  }

  async function matchView(id) {
    const [[m], [det], pstats] = await Promise.all([
      api(`mp_matches?select=*&id=eq.${q(id)}`),
      api(`mp_match_details?match_id=eq.${q(id)}`),
      api(`mp_player_stats?match_id=eq.${q(id)}`),
    ]);
    if (!m) { view.innerHTML = empty('Match introuvable.'); return; }
    document.title = `${teamName(m, 1)} - ${teamName(m, 2)} · Matchpoint`;
    const live = m.status === 'live', done = m.status === 'completed';
    const w1 = done && m.winner === 1, w2 = done && m.winner === 2;
    const hasScore = m.score1 != null || m.score2 != null;
    const maps = det?.maps || [];
    const overall = pstats.map((s) => ({ id: s.player_id, key: s.player_key, side: s.side, agents: s.agents, acs: s.acs, k: s.kills, d: s.deaths, a: s.assists, kast: s.kast, adr: s.adr, hs: s.hs, fk: s.fk, fd: s.fd }));
    const statusTxt = live ? '<span class="live">EN DIRECT</span>' : done ? (m.winner ? 'Terminé' : 'Résultat en attente') : m.starts_at ? `${dayLabel(new Date(m.starts_at))} à ${timeFmt.format(new Date(m.starts_at))}` : 'Date à confirmer';
    const pickBy = new Map((det?.veto || []).filter((v) => v.type === 'pick').map((v) => [v.map, v.team]));
    const vods = (det?.vods || []);

    // Forme récente des deux équipes (avant le match)
    let formHtml = '';
    if (!done && m.team1_key && m.team2_key) {
      const recent = await api(`mp_matches?select=${M_FIELDS}&status=eq.completed&winner=not.is.null&or=(team1_key.in.(${q(m.team1_key)},${q(m.team2_key)}),team2_key.in.(${q(m.team1_key)},${q(m.team2_key)}))&order=starts_at.desc&limit=30`);
      const formOf = (k) => recent.filter((x) => x.team1_key === k || x.team2_key === k).slice(0, 5).map((x) => ((x.team1_key === k) === (x.winner === 1) ? 'V' : 'D'));
      const f1 = formOf(m.team1_key), f2 = formOf(m.team2_key);
      if (f1.length || f2.length) {
        formHtml = section('history', 'Forme récente', `<div class="stack">
          <div class="rowlink">${teamLogo(m, 1, 's')}<span class="grow t">${esc(teamName(m, 1))}</span><span>${form(f1) || '<span class="muted small">-</span>'}</span></div>
          <div class="rowlink">${teamLogo(m, 2, 's')}<span class="grow t">${esc(teamName(m, 2))}</span><span>${form(f2) || '<span class="muted small">-</span>'}</span></div></div>`);
      }
    }

    view.innerHTML = `
      <div class="hero mhero">
        <div class="comp">${tierBadge(m.tier)}${link.comp(m.comp_page, shortComp(m.comp_name || 'Compétition'))}${m.serie_name ? `<span class="stg">${esc(stageFr(m.serie_name))}</span>` : ''}</div>
        <div class="teams">
          <a class="tm" href="${m.team1_key ? `#/equipe/${q(m.team1_key)}` : '#'}">${teamLogo(m, 1, 'xl')}<span>${esc(teamName(m, 1))}</span></a>
          <div class="sc">${hasScore && (live || done) ? `<span class="${w2 ? 'l' : ''}">${m.score1 ?? 0}</span><span class="sep"> : </span><span class="${w1 ? 'l' : ''}">${m.score2 ?? 0}</span>` : `<span class="l" style="font-size:1.4rem">${m.best_of ? `BO${m.best_of}` : 'VS'}</span>`}</div>
          <a class="tm" href="${m.team2_key ? `#/equipe/${q(m.team2_key)}` : '#'}">${teamLogo(m, 2, 'xl')}<span>${esc(teamName(m, 2))}</span></a>
        </div>
        <div class="meta">${statusTxt}${m.best_of && (live || done) ? ` • BO${m.best_of}` : ''}</div>
        <div class="btns">
          ${!done && m.stream_url ? `<a class="btn twitch" href="${esc(m.stream_url)}" target="_blank" rel="noopener">${icon('play')} Regarder</a>` : ''}
          ${vods.length ? `<a class="btn" href="${esc(vods[0].url)}" target="_blank" rel="noopener">${icon('play')} Revoir (VOD)</a>` : ''}
          ${det?.vlr_id ? `<a class="btn" href="https://www.vlr.gg/${esc(det.vlr_id)}" target="_blank" rel="noopener">${icon('chart')} VLR.gg</a>` : ''}
        </div>
      </div>
      ${maps.length ? section('stage', 'Maps', `<div class="maps">${maps.map((mp, i) => {
        const mw1 = (mp.score1 ?? 0) > (mp.score2 ?? 0);
        const by = pickBy.get(mp.map);
        return `<div class="map"><span class="n">${i + 1}</span>
          <span class="nm">${esc(mp.map)}<small>${by ? `Choix de ${esc(teamName(m, by))}` : i === maps.length - 1 && (det?.veto || []).some((v) => v.type === 'decider' && v.map === mp.map) ? 'Map décisive' : ''}${mp.length ? `${by || (det?.veto || []).some((v) => v.type === 'decider' && v.map === mp.map) ? ' • ' : ''}${esc(mp.length)}` : ''}</small></span>
          <span class="sc"><span class="${mw1 ? '' : 'l'}">${mp.score1 ?? '-'}</span> - <span class="${mw1 ? 'l' : ''}">${mp.score2 ?? '-'}</span></span></div>`;
      }).join('')}</div>
      ${det?.veto?.length ? `<div class="veto">${det.veto.map((v) => `<span class="${v.type}">${v.type === 'ban' ? `<s>${esc(v.map)}</s>` : esc(v.map)} ${v.type === 'decider' ? '(décisive)' : v.team ? `(${v.type === 'ban' ? 'ban' : 'pick'} ${esc(initials(m[`team${v.team}_acronym`], teamName(m, v.team)))})` : ''}</span>`).join('')}</div>` : ''}`) : ''}
      ${overall.length ? `<section class="section"><div class="section-h"><h2>${icon('chart')}Stats des joueurs</h2></div>
        <nav class="seg" id="map-tabs">${['Match complet', ...maps.map((mp, i) => `${i + 1}. ${mp.map}`)].map((l, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${esc(l)}</button>`).join('')}</nav>
        <div id="stats" style="margin-top:0.6rem"></div></section>`
        : done && m.winner ? section('chart', 'Stats des joueurs', empty('Les stats détaillées ne sont pas publiées pour ce match.')) : ''}
      ${formHtml}`;

    if (overall.length) {
      const draw = (i) => {
        const ps = i === 0 ? overall : maps[i - 1].players;
        $('stats').innerHTML = statsTable(ps, 1, m.team1_key, teamName(m, 1), teamLogo(m, 1, 's')) + statsTable(ps, 2, m.team2_key, teamName(m, 2), teamLogo(m, 2, 's'));
      };
      $('map-tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        $('map-tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        draw(Number(b.dataset.i));
      }));
      draw(0);
    }
  }

  // =============================================================== Compétitions
  const compState = { tab: 'en-cours' };
  async function competitionsView(tab) {
    compState.tab = tab || 'en-cours';
    const today = todayISO();
    const sel = 'select=page,name,tier,tier_label,region,start_date,end_date,prize_usd,location';
    const query = {
      'en-cours': `mp_tournaments?${sel}&tier=lte.3&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,end_date.asc&limit=300`,
      'a-venir': `mp_tournaments?${sel}&tier=lte.3&start_date=gt.${today}&order=start_date.asc&limit=300`,
      terminees: `mp_tournaments?${sel}&tier=lte.3&end_date=lt.${today}&order=end_date.desc&limit=400`,
    }[compState.tab];
    const rows = (await api(query)).filter(isImportantComp).slice(0, 80);
    view.innerHTML = `
      <h1 class="page-title">Compétitions</h1>
      <nav class="seg" aria-label="Période">
        <a href="#/competitions" ${compState.tab === 'en-cours' ? 'aria-current="page"' : ''}>En cours</a>
        <a href="#/competitions/a-venir" ${compState.tab === 'a-venir' ? 'aria-current="page"' : ''}>À venir</a>
        <a href="#/competitions/terminees" ${compState.tab === 'terminees' ? 'aria-current="page"' : ''}>Terminées</a>
      </nav>
      <div class="stack" style="margin-top:0.9rem">${rows.length ? rows.map((t) => `
        <a class="rowlink" href="#/competition/${q(t.page)}">
          ${tierBadge(t.tier_label)}
          <span class="grow"><span class="t" style="display:block">${esc(shortComp(t.name))}</span><span class="s" style="display:block">${fmtRange(t.start_date, t.end_date)}${t.region ? ` • ${place(t.region, false)}` : ''}</span></span>
          ${t.prize_usd ? `<span class="end prize">${usd.format(t.prize_usd)}</span>` : ''}
        </a>`).join('') : empty('Aucune compétition.')}</div>`;
  }

  // Classements de groupes à partir des matchs terminés (hors brackets)
  function standingsFrom(matches) {
    const groups = new Map();
    for (const m of matches) {
      if (m.status !== 'completed' || !m.winner || /_R\d+-M\d+$/.test(m.id) || !m.team1_key || !m.team2_key) continue;
      const g = m.serie_name || 'Classement';
      if (!groups.has(g)) groups.set(g, new Map());
      const tbl = groups.get(g);
      for (const side of [1, 2]) {
        const k = m[`team${side}_key`];
        const r = tbl.get(k) || { key: k, name: m[`team${side}`], logo: m[`team${side}_logo`], acr: m[`team${side}_acronym`], w: 0, l: 0, mw: 0, ml: 0 };
        const won = m.winner === side;
        r.w += won ? 1 : 0; r.l += won ? 0 : 1;
        r.mw += (side === 1 ? m.score1 : m.score2) || 0; r.ml += (side === 1 ? m.score2 : m.score1) || 0;
        tbl.set(k, r);
      }
    }
    return [...groups].filter(([, t]) => t.size >= 3).sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true })).map(([g, t]) => {
      const rows = [...t.values()].sort((a, b) => b.w - a.w || a.l - b.l || (b.mw - b.ml) - (a.mw - a.ml));
      return `<div class="table-card"><h3>${esc(stageFr(g))}</h3><table class="std">
        <thead><tr><th>#</th><th>Équipe</th><th>V</th><th>D</th><th>Maps</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td><span class="tm">${logoTile(r.logo, initials(r.acr, r.name), 's')}${link.team(r.key, r.name)}</span></td>
          <td class="good">${r.w}</td><td class="bad">${r.l}</td><td>${r.mw}-${r.ml}</td></tr>`).join('')}</tbody></table></div>`;
    }).join('');
  }
  // Brackets : identifiants Liquipedia « <bracket>_R<tour>-M<match> ».
  // Double élimination : un match est « tableau bas » si une des équipes a déjà perdu dans ce bracket.
  const ROUND_FR = { 2: 'Demi-finales', 4: 'Quarts de finale', 8: 'Huitièmes de finale' };
  function bmCard(m) {
    const row = (n) => {
      const won = m.status === 'completed' && m.winner === n, lost = m.status === 'completed' && m.winner && m.winner !== n;
      return `<div class="r${won ? ' w' : ''}${lost ? ' l' : ''}">${teamLogo(m, n, 's')}<span class="n">${esc(teamName(m, n))}</span><span class="sc">${m[`score${n}`] ?? ''}</span></div>`;
    };
    return `<a class="bm${m.status === 'live' ? ' is-live' : ''}" href="#/match/${q(m.id)}">${row(1)}${row(2)}</a>`;
  }
  function columns(rounds, kind) {
    // rounds : [[numéro, matchs]] déjà triés
    return `<div class="bracket">${rounds.map(([, ms], i) => {
      const next = rounds[i + 1]?.[1];
      const last = i === rounds.length - 1;
      const label = kind === 'lower' ? (last ? 'Finale basse' : `Tour ${i + 1}`)
        : last && ms.length === 1 ? (kind === 'upper' ? 'Finale haute' : 'Finale')
        : next && next.length * 2 === ms.length && ROUND_FR[ms.length] ? ROUND_FR[ms.length] : `Tour ${i + 1}`;
      return `<div class="round"><h4>${esc(label)}</h4><div class="round-ms">${ms.map(bmCard).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  function bracketsFrom(matches) {
    const brackets = new Map();
    for (const m of matches) {
      const r = m.id.match(/^lp:(.+)_R(\d+)-M(\d+)$/);
      if (!r) continue;
      if (!brackets.has(r[1])) brackets.set(r[1], []);
      brackets.get(r[1]).push({ ...m, _round: +r[2], _idx: +r[3] });
    }
    return [...brackets.values()].filter((all) => all.length >= 3).map((all) => {
      const names = new Map();
      for (const m of all) if (m.serie_name) names.set(m.serie_name, (names.get(m.serie_name) || 0) + 1);
      const title = [...names].sort((x, y) => y[1] - x[1])[0]?.[0];
      const maxRound = Math.max(...all.map((m) => m._round));
      const lastMs = all.filter((m) => m._round === maxRound);
      const grandFinal = lastMs.length === 1 ? lastMs[0] : null;
      // Première défaite de chaque équipe dans ce bracket
      const lostAt = new Map();
      for (const m of all) {
        if (m.status !== 'completed' || !m.winner || !m.starts_at) continue;
        const loser = m[`team${m.winner === 1 ? 2 : 1}_key`];
        if (loser && (!lostAt.has(loser) || m.starts_at < lostAt.get(loser))) lostAt.set(loser, m.starts_at);
      }
      const isLower = (m) => m !== grandFinal && m.starts_at && [m.team1_key, m.team2_key].some((k) => k && lostAt.has(k) && lostAt.get(k) < m.starts_at);
      const group = (ms) => {
        const by = new Map();
        for (const m of ms) { if (!by.has(m._round)) by.set(m._round, []); by.get(m._round).push(m); }
        return [...by].sort((a, b) => a[0] - b[0]).map(([rn, list]) => [rn, list.sort((x, y) => x._idx - y._idx)]);
      };
      const lower = all.filter(isLower);
      const head = title ? `<h3 class="day-h">${esc(stageFr(title))}</h3>` : '';
      // Simple élimination (avec éventuelle petite finale)
      if (lower.length <= 1) {
        const third = lower.length === 1 && lower[0]._round === maxRound ? lower[0] : null;
        const main = all.filter((m) => m !== third);
        return `${head}${columns(group(main), 'single')}${third ? `<h4 class="sub-h">Petite finale</h4><div class="bracket"><div class="round"><div class="round-ms">${bmCard(third)}</div></div></div>` : ''}`;
      }
      const upper = all.filter((m) => m !== grandFinal && !isLower(m));
      return `${head}
        <h4 class="sub-h">Tableau haut</h4>${columns(group(upper), 'upper')}
        <h4 class="sub-h">Tableau bas</h4>${columns(group(lower), 'lower')}
        ${grandFinal ? `<h4 class="sub-h gold">${icon('trophy')} Grande finale</h4><div class="bracket"><div class="round"><div class="round-ms">${bmCard(grandFinal)}</div></div></div>` : ''}`;
    }).join('');
  }

  async function competitionView(page, tab) {
    const [[t], parts, matches] = await Promise.all([
      api(`mp_tournaments?page=eq.${q(page)}`),
      api(`mp_participations?tournament_page=eq.${q(page)}&order=place_min.asc.nullslast,team_name.asc`),
      api(`mp_matches?select=${M_FIELDS}&or=(comp_page.eq.${q(`"${page}"`)},tournament_page.eq.${q(`"${page}"`)},tournament_page.like.${q(`"${page}/*"`)})&order=starts_at.asc&limit=500`),
    ]);
    if (!t) { view.innerHTML = empty('Cette compétition n\'est pas encore dans la base.'); return; }
    document.title = `${t.name} · Matchpoint`;
    const today = todayISO();
    const status = t.start_date > today ? `Commence le ${fmtDate(t.start_date)}` : t.end_date && t.end_date < today ? 'Terminée' : '<span class="live">EN COURS</span>';
    // Gagnants des finales de chaque bracket (une qualification peut en avoir plusieurs)
    const finalsWon = [];
    {
      const last = new Map();
      for (const m of matches) {
        const r = m.id.match(/^lp:(.+)_R(\d+)-M(\d+)$/);
        if (!r) continue;
        const cur = last.get(r[1]);
        if (!cur || +r[2] > cur.round) last.set(r[1], { round: +r[2], ms: [m] });
        else if (+r[2] === cur.round) cur.ms.push(m);
      }
      for (const { ms } of last.values()) {
        const f = ms.length === 1 ? ms[0] : null;
        if (f && f.status === 'completed' && f.winner) finalsWon.push({ team_key: f[`team${f.winner}_key`], team_name: f[`team${f.winner}`] });
      }
    }
    const multi = finalsWon.length > 1;
    const winner = multi ? null : parts.find((p) => p.place_min === 1), finalist = multi ? null : parts.find((p) => p.place_min === 2);
    const live = matches.filter((m) => m.status === 'live');
    const upcoming = matches.filter((m) => m.status === 'upcoming' && known(m));
    const done = matches.filter((m) => m.status === 'completed').reverse();
    const standings = standingsFrom(matches);
    const brackets = bracketsFrom(matches);
    const rostered = parts.filter((p) => (p.players || []).length);
    const tabs = [
      ['matchs', 'Matchs', live.length + upcoming.length + done.length],
      ['classement', 'Classement', standings ? 1 : 0],
      ['bracket', 'Bracket', brackets ? 1 : 0],
      ['equipes', 'Équipes', rostered.length],
    ].filter((x) => x[2]);
    const cur = tabs.find((x) => x[0] === tab)?.[0] || tabs[0]?.[0];
    const base = `#/competition/${q(page)}`;
    let body = '';
    if (cur === 'matchs') {
      body = `${live.length ? `<h3 class="day-h"><span class="live">EN DIRECT</span></h3><div class="stack">${live.map((m) => mcard(m)).join('')}</div>` : ''}
        ${upcoming.length ? `<h3 class="day-h">À venir</h3><div class="stack">${upcoming.slice(0, 30).map((m) => mcard(m, { comp: false })).join('')}</div>` : ''}
        ${done.length ? `<h3 class="day-h">Résultats</h3><div class="stack">${done.slice(0, 40).map((m) => mcard(m, { comp: false })).join('')}</div>` : ''}`;
    } else if (cur === 'classement') body = standings;
    else if (cur === 'bracket') body = brackets;
    else if (cur === 'equipes') {
      body = `<div class="stack">${rostered.map((p) => `
        <div class="rowlink"><span class="grow"><span class="t" style="display:block">${link.team(p.team_key, p.team_name)}${p.place_min === 1 ? ` <span class="gold">${icon('trophy')}</span>` : ''}</span>
          <span class="s" style="display:block">${(p.players || []).filter((pl) => !pl.sub).map((pl) => link.player(pl.key, pl.id)).join(', ')}</span></span></div>`).join('')}</div>`;
    }

    view.innerHTML = `
      <div class="hero">
        <div class="sub" style="margin:0 0 0.4rem">${tierBadge(t.tier_label)} ${TIER_NAMES[t.tier_label] || ''}${t.region ? ` • ${place(t.region, false)}` : ''}</div>
        <h1>${esc(t.name)}</h1>
        <div class="sub">${status}<span>${icon('calendar')} ${fmtRange(t.start_date, t.end_date)}</span>${t.location ? `<span>${icon('pin')} ${esc(t.location)}</span>` : ''}</div>
        <div class="kpis">
          ${t.prize_usd ? `<div class="kpi"><div class="v gold">${usd.format(t.prize_usd)}</div><div class="k">Cashprize</div></div>` : ''}
          ${t.team_count || parts.length ? `<div class="kpi"><div class="v">${t.team_count || parts.length}</div><div class="k">Équipes</div></div>` : ''}
          ${winner ? `<div class="kpi"><div class="v" style="font-size:1.15rem">${link.team(winner.team_key, winner.team_name)}</div><div class="k">${icon('trophy')} Vainqueur</div></div>` : ''}
          ${finalist ? `<div class="kpi"><div class="v" style="font-size:1.15rem">${link.team(finalist.team_key, finalist.team_name)}</div><div class="k">Finaliste</div></div>` : ''}
          ${multi ? `<div class="kpi"><div class="v" style="font-size:1.15rem">${finalsWon.map((w) => link.team(w.team_key, w.team_name)).join(', ')}</div><div class="k">${icon('trophy')} Qualifiés</div></div>` : ''}
        </div>
      </div>
      ${tabs.length > 1 ? `<nav class="seg" style="margin-top:1rem">${tabs.map(([k, l]) => `<a href="${base}/${k}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>` : ''}
      <div style="margin-top:0.5rem">${body || empty('Pas encore de matchs pour cette compétition.')}</div>
      ${lpLink(page)}`;
  }

  // =============================================================== Équipes
  const teamState = { region: '' };
  async function teamsView() {
    const big = await api('mp_big_teams?select=team_key');
    const keys = big.map((b) => b.team_key);
    const [teams, stats] = await Promise.all([
      keys.length ? api(`mp_teams?select=key,name,region,location,logo&key=${q(inList(keys))}&order=name.asc`) : [],
      keys.length ? api(`mp_team_stats?select=key,form&key=${q(inList(keys))}`) : [],
    ]);
    const formBy = new Map(stats.map((s) => [s.key, s.form]));
    view.innerHTML = `
      <h1 class="page-title">Équipes</h1>
      <label class="search">${icon('search')}<span class="sr">Chercher</span><input id="t-q" type="search" placeholder="Chercher une équipe" autocomplete="off"></label>
      <div id="list"></div>`;
    const card = (t) => `<a class="rowlink" href="#/equipe/${q(t.key)}">${logoTile(t.logo, initials(null, t.name))}
      <span class="grow"><span class="t" style="display:block">${esc(t.name)}</span><span class="s" style="display:block">${place(t.location) || place(t.region, false)}</span></span>
      <span class="end">${form((formBy.get(t.key) || []).slice(0, 5))}</span></a>`;
    const draw = (rows) => { $('list').innerHTML = rows.length ? `<div class="stack">${rows.map(card).join('')}</div>` : empty('Aucune équipe trouvée.'); };
    let timer;
    $('t-q').addEventListener('input', (e) => {
      clearTimeout(timer);
      const s = e.target.value.trim();
      if (s.length < 2) { draw(teams); return; }
      timer = setTimeout(async () => draw(await api(`mp_teams?select=key,name,region,location,logo&name=ilike.${q(`*${s}*`)}&order=name.asc&limit=40`)), 250);
    });
    draw(teams);
  }

  async function teamView(key) {
    const since = new Date(Date.now() - 120 * 864e5).toISOString();
    const [[team], parts, matches] = await Promise.all([
      api(`mp_teams?key=eq.${q(key)}`),
      api(`mp_participations?team_key=eq.${q(key)}&place_min=lte.2&select=place_min,placement,t:mp_tournaments(page,name,tier,tier_label,start_date,end_date)`),
      api(`mp_matches?select=${M_FIELDS}&or=(team1_key.eq.${q(key)},team2_key.eq.${q(key)})&order=starts_at.desc&limit=60`),
    ]);
    const name = team?.name || (matches[0] ? (matches[0].team1_key === key ? matches[0].team1 : matches[0].team2) : key);
    document.title = `${name} · Matchpoint`;
    const logoSrc = team?.logo || matches.map((m) => (m.team1_key === key ? m.team1_logo : m.team2_logo)).find(Boolean);
    const roster = team?.roster || [];
    const players = roster.filter((p) => (p.kind || 'player') === 'player');
    const subs = roster.filter((p) => p.kind === 'sub');
    const staff = roster.filter((p) => p.kind === 'staff');
    const avg = players.length || subs.length ? await api(`mp_player_averages?player_key=${q(inList([...players, ...subs].map((p) => p.key)))}`) : [];
    const avgBy = new Map(avg.map((a) => [a.player_key, a]));
    const iglKey = team?.igl ? [...players, ...subs].find((p) => (p.id || '').toLowerCase() === team.igl.toLowerCase())?.key : null;
    const recent = matches.filter((m) => m.status === 'completed' && m.winner && m.starts_at >= since);
    const wins = recent.filter((m) => (m.team1_key === key) === (m.winner === 1)).length;
    const next = matches.filter((m) => m.status === 'upcoming' || m.status === 'live').reverse();
    const realComp = (t) => t && t.tier && t.tier <= 3 && !/qualifier|qualification/i.test(t.name || '');
    const titles = parts.filter((p) => realComp(p.t) && p.place_min === 1).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const finals = parts.filter((p) => realComp(p.t) && p.place_min === 2);
    const palmares = [...titles, ...finals].sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const headCoach = staff.find((p) => /head coach/i.test(p.role || '')) || staff.find((p) => /coach/i.test(p.role || ''));

    view.innerHTML = `
      <div class="hero">
        <div class="hero-top">${logoTile(logoSrc, initials(null, name), 'xl')}
          <div><h1>${esc(name)}</h1>
            <div class="sub">${place(team?.location) || ''}${team?.region && team.region !== team.location ? `<span>${place(team.region, false)}</span>` : ''}${headCoach ? `<span>Coach : ${link.player(headCoach.key, headCoach.id)}</span>` : ''}</div></div>
        </div>
        <div class="kpis">
          <div class="kpi"><div class="v"><span class="good">${wins}</span>-<span class="bad">${recent.length - wins}</span></div><div class="k">V-D (4 derniers mois)</div></div>
          ${recent.length >= 5 ? `<div class="kpi"><div class="v">${Math.round((100 * wins) / recent.length)} %</div><div class="k">Victoires</div></div>` : ''}
          <div class="kpi"><div class="v gold">${titles.length}</div><div class="k">Titres</div></div>
          <div class="kpi"><div class="v">${finals.length + titles.length}</div><div class="k">Finales</div></div>
        </div>
      </div>
      ${next.length ? section('calendar', next[0].status === 'live' ? '<span class="live">EN DIRECT</span>' : 'Prochain match', `<div class="stack">${next.slice(0, 3).map((m) => mcard(m)).join('')}</div>`) : ''}
      ${section('users', 'Effectif', players.length || subs.length ? `<div class="roster">${[...players, ...subs].map((p) => {
        const a = avgBy.get(p.key);
        return `<a class="pcard" href="#/joueur/${q(p.key)}">
          <span class="n">${p.country && ISO[p.country] ? flagOf(ISO[p.country]) : ''} ${esc(p.id)}</span>
          <span class="m">${p.key === iglKey ? '<span class="tag">IGL</span>' : ''}${p.kind === 'sub' ? 'Remplaçant' : ''}${a ? `<span class="acs">${a.acs} ACS</span><span>K/D ${num1(a.kd)}</span>` : ''}</span></a>`;
      }).join('')}</div>${staff.length ? `<p class="staff">Staff : ${staff.map((p) => `${link.player(p.key, p.id)} (${esc(STAFF_FR(p.role))})`).join(', ')}</p>` : ''}`
        : empty(team?.roster_at ? 'Effectif non renseigné.' : 'Effectif bientôt disponible.'))}
      ${section('history', 'Derniers résultats', recent.length ? `<div class="stack">${recent.slice(0, 6).map((m) => mcard(m)).join('')}</div>` : '')}
      ${section('trophy', 'Palmarès', palmares.length ? `<div class="stack">${palmares.slice(0, 15).map((p) => `
        <a class="rowlink" href="#/competition/${q(p.t.page)}"><span class="${p.place_min === 1 ? 'gold' : 'muted'}">${icon('trophy')}</span>${tierBadge(p.t.tier_label)}
          <span class="grow"><span class="t" style="display:block">${esc(shortComp(p.t.name))}</span><span class="s" style="display:block">${p.place_min === 1 ? 'Vainqueur' : 'Finaliste'}</span></span>
          <span class="end">${fmtDate(p.t.end_date || p.t.start_date)}</span></a>`).join('')}</div>` : '')}
      ${lpLink(team?.page)}`;
  }

  // =============================================================== Joueurs
  async function playersView() {
    // Classement par ACS moyen : 3 matchs minimum (moins tant que la base se remplit)
    let minMatches = 3;
    let top = await api('mp_player_averages?matches=gte.3&order=acs.desc&limit=40');
    if (top.length < 10) { minMatches = 1; top = await api('mp_player_averages?order=acs.desc&limit=40'); }
    const teamKeys = [...new Set(top.map((p) => p.team_key).filter(Boolean))];
    const teams = teamKeys.length ? await api(`mp_teams?select=key,name&key=${q(inList(teamKeys))}`) : [];
    const teamBy = new Map(teams.map((t) => [t.key, t.name]));
    view.innerHTML = `
      <h1 class="page-title">Joueurs</h1>
      <label class="search">${icon('search')}<span class="sr">Chercher</span><input id="p-q" type="search" placeholder="Chercher un joueur" autocomplete="off"></label>
      <div id="list"></div>`;
    const board = () => (top.length ? `
      <div class="section-h"><h2>${icon('chart')}Meilleurs joueurs <span class="muted small">(ACS moyen${minMatches > 1 ? `, ${minMatches} matchs min.` : ''})</span></h2></div>
      <div class="lb">${top.map((p, i) => `<a href="#/joueur/${q(p.player_key)}"><span class="rk">${i + 1}</span>
        <span class="nm">${esc(p.player_id)}<span class="s">${esc(teamBy.get(p.team_key) || '')} • ${p.matches} matchs</span></span>
        <span class="v">${p.acs}<small>ACS</small></span><span class="v">${num1(p.kd)}<small>K/D</small></span></a>`).join('')}</div>`
      : empty('Les stats des joueurs arrivent au fil des matchs.'));
    $('list').innerHTML = board();
    let timer;
    $('p-q').addEventListener('input', (e) => {
      clearTimeout(timer);
      const s = e.target.value.trim();
      if (s.length < 2) { $('list').innerHTML = board(); return; }
      timer = setTimeout(async () => {
        const rows = await api(`mp_players?select=key,handle,real_name,country&or=(handle.ilike.${q(`*${s}*`)},real_name.ilike.${q(`*${s}*`)})&order=handle.asc&limit=40`);
        $('list').innerHTML = rows.length ? `<div class="stack">${rows.map((p) => `<a class="rowlink" href="#/joueur/${q(p.key)}">
          <span class="grow"><span class="t" style="display:block">${esc(p.handle)}</span><span class="s" style="display:block">${esc(p.real_name || '')}</span></span><span class="end">${place(p.country)}</span></a>`).join('')}</div>` : empty('Aucun joueur trouvé.');
      }, 250);
    });
  }

  async function playerView(key) {
    const [[p], [avg], rows, teamsNow, parts] = await Promise.all([
      api(`mp_players?key=eq.${q(key)}`),
      api(`mp_player_averages?player_key=eq.${q(key)}`),
      api(`mp_player_stats?player_key=eq.${q(key)}&order=played_at.desc&limit=20`),
      api(`mp_teams?select=key,name,logo,roster&roster=cs.${q(JSON.stringify([{ key }]))}&limit=3`),
      api(`mp_participations?players=cs.${q(JSON.stringify([{ key }]))}&place_min=lte.2&select=place_min,team_name,t:mp_tournaments(page,name,tier,tier_label,start_date,end_date)`),
    ]);
    const handle = p?.handle || avg?.player_id || rows[0]?.player_id || key;
    document.title = `${handle} · Matchpoint`;
    const entry = (t) => (t.roster || []).find((x) => x.key === key);
    const team = teamsNow.find((t) => ['player', 'sub', undefined].includes(entry(t)?.kind)) || teamsNow[0];
    const me = team ? entry(team) : null;
    const role = me?.kind === 'staff' ? cap(STAFF_FR(me.role)) : me?.kind === 'sub' ? 'Remplaçant' : team ? 'Joueur' : '';
    const country = p?.country || me?.country;
    const ids = rows.map((r) => r.match_id);
    const ms = ids.length ? await api(`mp_matches?select=${M_FIELDS}&id=${q(inList(ids))}`) : [];
    const mBy = new Map(ms.map((m) => [m.id, m]));
    const agentCount = new Map();
    for (const r of rows) for (const a of r.agents || []) agentCount.set(a, (agentCount.get(a) || 0) + 1);
    const agents = [...agentCount].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const palmares = parts.filter((x) => x.t && x.t.tier && x.t.tier <= 3 && !/qualifier|qualification/i.test(x.t.name || '')).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));

    view.innerHTML = `
      <div class="hero">
        <h1>${esc(handle)}</h1>
        <div class="sub">${p?.real_name ? `<span>${esc(p.real_name)}</span>` : ''}${country ? `<span>${place(country)}</span>` : ''}${team ? `<span>${link.team(team.key, team.name)}${role && role !== 'Joueur' ? ` (${esc(role)})` : ''}</span>` : '<span>Sans équipe</span>'}</div>
        ${avg ? `<div class="kpis">
          <div class="kpi"><div class="v good">${avg.acs}</div><div class="k">ACS moyen</div></div>
          <div class="kpi"><div class="v">${num1(avg.kd)}</div><div class="k">K/D</div></div>
          <div class="kpi"><div class="v">${avg.kast != null ? `${num1(avg.kast)}%` : '-'}</div><div class="k">KAST</div></div>
          <div class="kpi"><div class="v">${avg.adr ?? '-'}</div><div class="k">ADR</div></div>
          <div class="kpi"><div class="v">${avg.hs != null ? `${num1(avg.hs)}%` : '-'}</div><div class="k">HS%</div></div>
          <div class="kpi"><div class="v">${avg.matches}</div><div class="k">Matchs analysés</div></div>
        </div>` : ''}
      </div>
      ${agents.length ? section('user', 'Agents joués', `<div class="agents">${agents.map(([a, n]) => `<span>${esc(a)}<b>${n}</b></span>`).join('')}</div>`) : ''}
      ${section('history', 'Derniers matchs', rows.length ? `<div class="stack">${rows.map((r) => {
        const m = mBy.get(r.match_id);
        if (!m) return '';
        const mySide = r.side;
        const opp = mySide === 1 ? 2 : 1;
        const won = m.winner === mySide;
        return `<a class="rowlink" href="#/match/${q(m.id)}">${teamLogo(m, opp, 's')}
          <span class="grow"><span class="t" style="display:block">vs ${esc(teamName(m, opp))} <span class="${won ? 'good' : 'bad'}">${won ? 'V' : 'D'} ${m[`score${mySide}`] ?? ''}-${m[`score${opp}`] ?? ''}</span></span>
          <span class="s" style="display:block">${esc((r.agents || []).join(', '))} • K/D/A ${r.kills}/${r.deaths}/${r.assists}</span></span>
          <span class="end"><b class="good" style="font-size:1rem">${r.acs ?? '-'}</b><br>ACS</span></a>`;
      }).join('')}</div>` : empty('Pas encore de stats de match pour ce joueur.'))}
      ${section('trophy', 'Palmarès', palmares.length ? `<div class="stack">${palmares.slice(0, 12).map((x) => `
        <a class="rowlink" href="#/competition/${q(x.t.page)}"><span class="${x.place_min === 1 ? 'gold' : 'muted'}">${icon('trophy')}</span>${tierBadge(x.t.tier_label)}
          <span class="grow"><span class="t" style="display:block">${esc(shortComp(x.t.name))}</span><span class="s" style="display:block">${x.place_min === 1 ? 'Vainqueur' : 'Finaliste'} avec ${esc(x.team_name)}</span></span>
          <span class="end">${fmtDate(x.t.end_date || x.t.start_date)}</span></a>`).join('')}</div>` : '')}
      ${lpLink(p?.page)}`;
  }

  // =============================================================== Routeur
  const routes = [
    [/^\/?$/, () => homeView(), 'home'],
    [/^\/matchs(?:\/(resultats))?$/, (m) => matchesView(m[1]), 'matchs'],
    [/^\/match\/(.+)$/, (m) => matchView(decodeURIComponent(m[1])), 'matchs'],
    [/^\/competitions(?:\/(a-venir|terminees))?$/, (m) => competitionsView(m[1]), 'competitions'],
    [/^\/competition\/(.+?)(?:\/(matchs|classement|bracket|equipes))?$/, (m) => competitionView(decodeURIComponent(m[1]), m[2]), 'competitions'],
    [/^\/equipes$/, () => teamsView(), 'equipes'],
    [/^\/equipe\/(.+)$/, (m) => teamView(decodeURIComponent(m[1])), 'equipes'],
    [/^\/joueurs$/, () => playersView(), 'joueurs'],
    [/^\/joueur\/(.+)$/, (m) => playerView(decodeURIComponent(m[1])), 'joueurs'],
  ];
  let current = '';
  async function route() {
    const path = location.hash.replace(/^#/, '') || '/';
    current = path;
    document.title = 'Matchpoint · E-sport Valorant';
    for (const [re, fn, nav] of routes) {
      const m = path.match(re);
      if (!m) continue;
      document.querySelectorAll('[data-nav]').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === nav ? 'page' : 'false'));
      view.innerHTML = '<p class="loading">Chargement…</p>';
      window.scrollTo(0, 0);
      try { await fn(m); } catch (e) { if (current === path) view.innerHTML = empty('Les données n\'ont pas pu être chargées. Réessaie dans un instant.'); console.error(e); }
      if (current === path) view.focus({ preventScroll: true });
      return;
    }
    view.innerHTML = empty('Page introuvable. <a href="#/">Retour à l\'accueil</a>');
  }
  window.addEventListener('hashchange', route);
  refreshHeader().then(route);
  setInterval(refreshHeader, 60_000);
})();
