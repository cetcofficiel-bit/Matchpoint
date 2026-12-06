(() => {
  const { SUPABASE_URL, SUPABASE_KEY } = window.MP_CONFIG;
  const LP = 'https://liquipedia.net/valorant/';
  const view = document.getElementById('view');
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- Données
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

  // Compétitions liées à des matchs : on cherche la page et ses pages parentes.
  async function tournamentsFor(pages) {
    const wanted = new Set();
    for (const p of pages) {
      if (!p) continue;
      const parts = p.split('/');
      for (let i = parts.length; i >= 1; i--) wanted.add(parts.slice(0, i).join('/'));
    }
    const list = [...wanted];
    const out = new Map();
    for (let i = 0; i < list.length; i += 80) {
      const rows = await api(`mp_tournaments?select=page,name,short_name,tier,tier_label,region,start_date,end_date&page=${q(inList(list.slice(i, i + 80)))}`);
      for (const r of rows) out.set(r.page, r);
    }
    const resolve = (p) => {
      if (!p) return null;
      const parts = p.split('/');
      for (let i = parts.length; i >= 1; i--) {
        const t = out.get(parts.slice(0, i).join('/'));
        if (t && t.tier) return { ...t, exact: i === parts.length };
      }
      return null;
    };
    return resolve;
  }

  // ---------------------------------------------------------------- Formatage
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const usd = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const fmtDate = (iso) => (iso ? dateFmt.format(new Date(`${iso}T12:00:00`)) : '');
  function fmtRange(a, b) {
    if (!a) return 'Dates à confirmer';
    if (!b || a === b) return fmtDate(a);
    if (a.slice(0, 4) === b.slice(0, 4)) {
      const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(`${a}T12:00:00`));
      return `${short} au ${fmtDate(b)}`;
    }
    return `${fmtDate(a)} au ${fmtDate(b)}`;
  }
  function dayLabel(date) {
    const diff = Math.round((new Date(date.toDateString()) - new Date(new Date().toDateString())) / 864e5);
    if (diff === 0) return "Aujourd'hui";
    if (diff === 1) return 'Demain';
    if (diff === -1) return 'Hier';
    return cap(dayFmt.format(date));
  }
  function relative(date) {
    const mins = Math.round((date - Date.now()) / 60000);
    const abs = Math.abs(mins);
    const txt = abs < 1 ? "moins d'une minute" : abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')}` : `${Math.round(abs / 1440)} j`;
    return mins >= 0 ? `dans ${txt}` : `il y a ${txt}`;
  }
  const PLACE = (p) => {
    if (!p) return '';
    const n = String(p).match(/^(\d+)(?:-(\d+))?/);
    if (!n) return esc(p);
    return n[2] ? `${n[1]}e-${n[2]}e` : n[1] === '1' ? '1er' : `${n[1]}e`;
  };
  const TIER_NAMES = { S: 'Élite', A: 'Majeur', B: 'Régional', C: 'Amateur', D: 'Amateur' };
  const tierBadge = (t) => (t?.tier_label ? `<span class="tier tier-${t.tier_label.toLowerCase()}" title="Niveau ${t.tier_label} : ${TIER_NAMES[t.tier_label]}">${t.tier_label}</span>` : '<span class="tier tier-none" title="Niveau inconnu">?</span>');
  const tierLegend = () => `<p class="legend">${['S', 'A', 'B', 'C'].map((k) => `<span>${tierBadge({ tier_label: k })}${TIER_NAMES[k]}</span>`).join('')}</p>`;
  const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  // Pays et régions en français, avec drapeau
  const ISO = {
    Afghanistan: 'AF', Albania: 'AL', Algeria: 'DZ', Argentina: 'AR', Armenia: 'AM', Australia: 'AU', Austria: 'AT', Azerbaijan: 'AZ',
    Bahrain: 'BH', Belarus: 'BY', Belgium: 'BE', Bolivia: 'BO', 'Bosnia and Herzegovina': 'BA', Brazil: 'BR', Bulgaria: 'BG',
    Cambodia: 'KH', Canada: 'CA', Chile: 'CL', China: 'CN', Colombia: 'CO', 'Costa Rica': 'CR', Croatia: 'HR', Cyprus: 'CY',
    'Czech Republic': 'CZ', Czechia: 'CZ', Denmark: 'DK', 'Dominican Republic': 'DO', Ecuador: 'EC', Egypt: 'EG', Estonia: 'EE',
    Finland: 'FI', France: 'FR', Georgia: 'GE', Germany: 'DE', Greece: 'GR', Guatemala: 'GT', 'Hong Kong': 'HK', Hungary: 'HU',
    Iceland: 'IS', India: 'IN', Indonesia: 'ID', Iran: 'IR', Iraq: 'IQ', Ireland: 'IE', Israel: 'IL', Italy: 'IT', Japan: 'JP',
    Jordan: 'JO', Kazakhstan: 'KZ', Kuwait: 'KW', Kyrgyzstan: 'KG', Latvia: 'LV', Lebanon: 'LB', Lithuania: 'LT', Luxembourg: 'LU',
    Macau: 'MO', Malaysia: 'MY', Malta: 'MT', Mexico: 'MX', Moldova: 'MD', Mongolia: 'MN', Montenegro: 'ME', Morocco: 'MA',
    Netherlands: 'NL', 'New Zealand': 'NZ', 'North Macedonia': 'MK', Norway: 'NO', Oman: 'OM', Pakistan: 'PK', Panama: 'PA',
    Paraguay: 'PY', Peru: 'PE', Philippines: 'PH', Poland: 'PL', Portugal: 'PT', 'Puerto Rico': 'PR', Qatar: 'QA', Romania: 'RO',
    Russia: 'RU', 'Saudi Arabia': 'SA', Serbia: 'RS', Singapore: 'SG', Slovakia: 'SK', Slovenia: 'SI', 'South Africa': 'ZA',
    'South Korea': 'KR', Korea: 'KR', Spain: 'ES', 'Sri Lanka': 'LK', Sweden: 'SE', Switzerland: 'CH', Taiwan: 'TW', Thailand: 'TH',
    Tunisia: 'TN', Turkey: 'TR', 'Türkiye': 'TR', Ukraine: 'UA', 'United Arab Emirates': 'AE', 'United Kingdom': 'GB',
    England: 'GB', Scotland: 'GB', Wales: 'GB', 'United States': 'US', USA: 'US', Uruguay: 'UY', Uzbekistan: 'UZ', Venezuela: 'VE',
    Vietnam: 'VN', 'Viet Nam': 'VN',
  };
  const REGION_FR = {
    International: 'International', Europe: 'Europe', EMEA: 'EMEA', Americas: 'Amériques', Pacific: 'Pacifique', China: 'Chine',
    'North America': 'Amérique du Nord', 'South America': 'Amérique du Sud', 'Latin America': 'Amérique latine',
    'Latin America North': 'Amérique latine Nord', 'Latin America South': 'Amérique latine Sud', 'Asia-Pacific': 'Asie-Pacifique',
    Asia: 'Asie', 'Southeast Asia': 'Asie du Sud-Est', 'South Asia': 'Asie du Sud', Oceania: 'Océanie', CIS: 'CEI',
    MENA: 'Moyen-Orient', 'Middle East': 'Moyen-Orient', ap: 'Asie-Pacifique', 'Asia-pacific': 'Asie-Pacifique',
    'Non-representing': 'Sans nationalité', Korea: 'Corée', Japan: 'Japon', Brazil: 'Brésil', Turkey: 'Turquie',
  };
  let frNames;
  try { frNames = new Intl.DisplayNames(['fr'], { type: 'region' }); } catch { frNames = null; }
  const flagOf = (iso) => (iso ? String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '');
  function place(name, withFlag = true) {
    if (!name) return '';
    const iso = ISO[name];
    const fr = REGION_FR[name] || (iso && frNames ? frNames.of(iso) : null) || name;
    return `${withFlag && iso ? `${flagOf(iso)} ` : ''}${esc(fr)}`;
  }
  const ROLE_FR = { duelist: 'Duelliste', initiator: 'Initiateur', controller: 'Contrôleur', sentinel: 'Sentinelle', flex: 'Flex',
    igl: 'IGL', coach: 'Coach', streamer: 'Streameur', analyst: 'Analyste', caster: 'Commentateur' };
  const STAGES = [
    [/^grand finals?$/i, 'Grande finale'], [/^finals?$/i, 'Finale'], [/^semi-?finals?$/i, 'Demi-finales'], [/^quarter-?finals?$/i, 'Quarts de finale'],
    [/^playoffs?$/i, 'Phase finale'], [/^upper bracket/i, 'Tableau haut'], [/^lower bracket/i, 'Tableau bas'], [/^group stage$/i, 'Phase de groupes'],
    [/^swiss stage$/i, 'Phase suisse'], [/^showmatch/i, 'Match exhibition'], [/^group ([a-z0-9]+)$/i, 'Groupe $1'], [/^day (\d+)$/i, 'Jour $1'],
    [/^round (\d+)$/i, 'Tour $1'], [/^week (\d+)$/i, 'Semaine $1'], [/^qualifiers?$/i, 'Qualifications'], [/^overall series$/i, 'Série'],
  ];
  const stageFr = (st) => {
    if (!st) return '';
    for (const [re, fr] of STAGES) if (re.test(st)) return st.replace(re, fr);
    return st;
  };
  const STAFF_FR = (r) => ({ 'head coach': 'coach principal', 'assistant coach': 'coach adjoint', coach: 'coach', analyst: 'analyste',
    manager: 'manager', 'team manager': 'manager', 'general manager': 'directeur' }[(r || '').toLowerCase()] || (r || 'staff').toLowerCase());
  const roleFr = (r) => (r ? r.split(/\s*,\s*/).map((x) => ROLE_FR[x.toLowerCase()] || x).join(', ') : '');
  const chips = (items) => {
    const list = items.filter((x) => x && x[1]);
    return list.length ? `<ul class="chips">${list.map(([ico, html]) => `<li>${icon(ico)}${html}</li>`).join('')}</ul>` : '';
  };
  const title = (ico, text, extra = '') => `<h2 class="title">${icon(ico)}${text}${extra}</h2>`;
  const streamBtn = (url, live) => (url ? `<a class="btn-stream" href="${esc(url)}" target="_blank" rel="noopener" title="Ouvrir le stream">${icon('play')}${live ? 'Regarder' : 'Stream'}</a>` : '');
  const medal = (pm, placement) => (pm === 1 ? `<span class="medal gold">${icon('trophy')}1er</span>` : pm === 2 ? `<span class="medal silver">${icon('trophy')}2e</span>` : `<span class="medal">${PLACE(placement)}</span>`);

  const link = {
    team: (key, label) => (key ? `<a href="#/equipe/${q(key)}">${esc(label)}</a>` : esc(label)),
    player: (key, label) => (key ? `<a href="#/joueur/${q(key)}">${esc(label)}</a>` : esc(label)),
    comp: (page, label) => (page ? `<a href="#/competition/${q(page)}">${esc(label)}</a>` : esc(label)),
  };
  const teamName = (m, n) => m[`team${n}`] || 'À déterminer';
  // Sigle propre pour les équipes sans logo : « TH », « LEV », « AGL »…
  function initials(acr, name) {
    const a = String(acr || '').trim();
    if (a && a.length <= 4 && /^[\p{L}\p{N}.]+$/u.test(a)) return a.toUpperCase();
    const words = String(name || '?').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  }
  function logo(m, n, size = 'sm') {
    const src = m[`team${n}_logo`] ?? m.logo;
    const label = initials(m[`team${n}_acronym`], m[`team${n}`] || m.name);
    return `<span class="logo ${size}" data-l="${esc(label)}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
  }

  // ---------------------------------------------------------------- Composants
  function scoreboard(m, t) {
    const live = m.status === 'live';
    return `
      <article class="board${live ? ' is-live' : ''}">
        <p class="board-event">${live ? '<span class="pulse">En direct</span>' : ''}${link.comp(t?.page || m.tournament_page, t?.name || m.league_name || 'Compétition')}</p>
        <div class="board-teams">
          <div class="board-team">${logo(m, 1, 'lg')}${link.team(m.team1_key, teamName(m, 1))}</div>
          <div class="board-score">${(live || m.status === 'completed') && (m.score1 != null || m.score2 != null)
            ? `<span>${m.score1 ?? 0}</span><span class="sep">:</span><span>${m.score2 ?? 0}</span>`
            : `<span class="vs">${!live && m.starts_at ? timeFmt.format(new Date(m.starts_at)) : 'vs'}</span>`}</div>
          <div class="board-team">${logo(m, 2, 'lg')}${link.team(m.team2_key, teamName(m, 2))}</div>
        </div>
        <p class="board-meta">${t ? tierBadge(t) : ''}${m.best_of ? `<span>BO${m.best_of}</span>` : ''}${!live && m.starts_at ? `<span>${relative(new Date(m.starts_at))}</span>` : ''}${streamBtn(m.stream_url, live)}</p>
      </article>`;
  }

  function matchRow(m, { showEvent = false, showDate = false } = {}) {
    const d = m.starts_at ? new Date(m.starts_at) : null;
    const done = m.status === 'completed', live = m.status === 'live';
    const w1 = done && m.winner === 1, w2 = done && m.winner === 2;
    const noScore = m.score1 == null && m.score2 == null;
    const center = done && noScore ? '<span class="bo pending" title="Le résultat n\'est pas encore publié">En attente</span>'
      : live && noScore ? '<span class="bo live">vs</span>'
      : live || done
        ? `<span class="${w1 ? 'win' : ''}">${m.score1 ?? 0}</span><span class="sep">:</span><span class="${w2 ? 'win' : ''}">${m.score2 ?? 0}</span>`
        : `<span class="bo">${m.best_of ? `BO${m.best_of}` : 'vs'}</span>`;
    const when = live ? '<span class="pulse">Live</span>'
      : d ? `<time datetime="${esc(m.starts_at)}">${showDate ? `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ` : ''}${timeFmt.format(d)}</time>` : '';
    return `
      <li class="match${live ? ' is-live' : ''}${done ? ' is-done' : ''}">
        <div class="when">${when}</div>
        <div class="team home${w2 ? ' lost' : ''}${w1 ? ' won' : ''}"><span class="name">${link.team(m.team1_key, teamName(m, 1))}</span>${logo(m, 1)}</div>
        <div class="score">${center}</div>
        <div class="team away${w1 ? ' lost' : ''}${w2 ? ' won' : ''}">${logo(m, 2)}<span class="name">${link.team(m.team2_key, teamName(m, 2))}</span></div>
        <div class="event">${showEvent ? link.comp(m._t?.page || m.tournament_page, m._t?.name || m.league_name || '') : esc(stageFr(m.serie_name))}</div>
        <span class="watch">${!done ? streamBtn(m.stream_url, live) : ''}</span>
      </li>`;
  }

  /** Matchs regroupés par jour, puis par compétition. */
  function groupedMatches(rows, resolveT, { desc = false } = {}) {
    if (!rows.length) return '';
    const days = [];
    for (const m of rows) {
      const d = m.starts_at ? new Date(m.starts_at) : null;
      const key = d ? dayKey(d) : 'tbd';
      let day = days[days.length - 1];
      if (!day || day.key !== key) days.push((day = { key, label: d ? dayLabel(d) : 'Date à confirmer', comps: new Map() }));
      const t = resolveT(m.tournament_page);
      const ck = t?.page || m.league_name || '?';
      if (!day.comps.has(ck)) day.comps.set(ck, { t, page: t?.page || m.tournament_page, name: t?.name || m.league_name || 'Compétition', rows: [] });
      day.comps.get(ck).rows.push(m);
    }
    return days.map((day) => {
      const comps = [...day.comps.values()].sort((a, b) => (a.t?.tier || 9) - (b.t?.tier || 9));
      return `
        <section class="day">
          <h2>${icon('calendar')}${esc(day.label)}</h2>
          ${comps.map((c) => `
            <div class="comp-group">
              <h3>${tierBadge(c.t)}${link.comp(c.page, c.name)}${c.t?.region ? `<span class="muted">${place(c.t.region)}</span>` : ''}</h3>
              <ol class="matches">${c.rows.map((m) => matchRow(m)).join('')}</ol>
            </div>`).join('')}
        </section>`;
    }).join('');
  }

  function tiles(items) {
    return `<dl class="tiles">${items.filter(Boolean).map(([k, v, ico]) => `<div><dt>${ico ? icon(ico) : ''}${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }
  function facts(items) {
    const rows = items.filter(([, v]) => v);
    return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
  }
  const form = (arr) => (arr || []).map((r) => `<span class="form form-${r === 'V' ? 'w' : 'l'}" title="${r === 'V' ? 'Victoire' : 'Défaite'}">${r}</span>`).join('');
  const loading = () => { view.innerHTML = '<p class="loading">Chargement…</p>'; };
  const failView = () => { view.innerHTML = '<p class="empty">Les données n\'ont pas pu être chargées. Réessaie dans un instant.</p>'; };
  const pageHead = (text) => `<header class="page-head"><h1>${text}</h1></header>`;

  // ---------------------------------------------------------------- Sync / live
  let liveCache = [];
  async function refreshHeader() {
    try {
      const [live, last] = await Promise.all([
        api('mp_matches?status=eq.live&order=starts_at.asc'),
        api('rpc/mp_last_sync', { method: 'POST', body: '{}' }),
      ]);
      liveCache = live;
      $('count-live').textContent = live.length || '';
      $('sync').textContent = last ? `Mis à jour ${relative(new Date(last))}` : '';
      $('sync').title = 'Les données sont mises à jour toutes les heures';
    } catch { /* l'en-tête reste tel quel */ }
  }

  // ---------------------------------------------------------------- Accueil
  async function homeView() {
    const since = new Date(Date.now() - 6 * 3600e3).toISOString();
    const today = todayISO();
    const [live, upcomingAll, results, running] = await Promise.all([
      api('mp_matches?status=eq.live&order=starts_at.asc'),
      api(`mp_matches?status=eq.upcoming&starts_at=gte.${since}&order=starts_at.asc&limit=60`),
      api('mp_matches?status=eq.completed&order=starts_at.desc.nullslast&limit=10'),
      api(`mp_tournaments?select=page,name,short_name,tier,tier_label,region,start_date,end_date,prize_usd&tier=lte.3&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,end_date.asc&limit=6`),
    ]);
    const upcoming = upcomingAll.filter((m) => m.team1 || m.team2);
    const resolveT = await tournamentsFor([...live, ...upcoming, ...results].map((m) => m.tournament_page));
    results.forEach((m) => { m._t = resolveT(m.tournament_page); });
    const byTier = (a, b) => (resolveT(a.tournament_page)?.tier || 9) - (resolveT(b.tournament_page)?.tier || 9);
    const heroPool = live.length ? [...live].sort(byTier).slice(0, 3) : upcoming.slice(0, 1);
    const heroTitle = live.length ? `<span class="pulse">${live.length > 1 ? `${live.length} matchs en direct` : 'En direct'}</span>` : `${icon('calendar')}Prochain match`;
    const firstDay = upcoming[0]?.starts_at ? dayKey(new Date(upcoming[0].starts_at)) : null;
    const nextDay = upcoming.filter((m) => m.starts_at && dayKey(new Date(m.starts_at)) === firstDay);

    view.innerHTML = `
      ${heroPool.length ? `<section class="hero"><h2 class="title">${heroTitle}</h2><div class="boards n${heroPool.length}">${heroPool.map((m) => scoreboard(m, resolveT(m.tournament_page))).join('')}</div></section>` : ''}
      <div class="home-grid">
        <section>
          <div class="section-head">${title('swords', 'À venir')}<a class="more" href="#/matchs">Tout voir</a></div>
          ${groupedMatches((nextDay.length ? nextDay : upcoming).slice(0, 20), resolveT) || '<p class="empty small">Aucun match prévu.</p>'}
          <div class="section-head">${title('history', 'Résultats')}<a class="more" href="#/matchs/resultats">Tout voir</a></div>
          <ol class="matches boxed">${results.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol>
        </section>
        <aside>
          <div class="section-head">${title('trophy', 'En cours')}<a class="more" href="#/competitions">Tout voir</a></div>
          ${running.length ? `<ul class="comp-cards">${running.map((t) => `
            <li><a href="#/competition/${q(t.page)}">
              <span class="top-line">${tierBadge(t)}${place(t.region)}</span>
              <strong>${esc(t.name)}</strong>
              <span class="muted">${t.end_date ? `Jusqu'au ${fmtDate(t.end_date)}` : ''}${t.prize_usd ? ` <span class="prize">${usd.format(t.prize_usd)}</span>` : ''}</span>
            </a></li>`).join('')}</ul>` : '<p class="empty small">Aucune grande compétition en cours.</p>'}
        </aside>
      </div>`;
  }

  // ---------------------------------------------------------------- Matchs
  const matchState = { tab: 'a-venir', tier: '', region: '', team: '', tbd: true };
  async function matchesView(tab) {
    matchState.tab = tab || 'a-venir';
    const since = new Date(Date.now() - 6 * 3600e3).toISOString();
    const query = {
      live: 'mp_matches?status=eq.live&order=starts_at.asc',
      'a-venir': `mp_matches?status=in.(upcoming,postponed)&starts_at=gte.${since}&order=starts_at.asc&limit=500`,
      resultats: 'mp_matches?status=eq.completed&order=starts_at.desc.nullslast&limit=500',
    }[matchState.tab] || '';
    const rows = await api(query);
    const resolveT = await tournamentsFor(rows.map((m) => m.tournament_page));
    const regions = [...new Set(rows.map((m) => resolveT(m.tournament_page)?.region).filter(Boolean))].sort();

    view.innerHTML = `
      ${pageHead('Matchs')}
      <nav class="tabs" aria-label="Type de matchs">
        <a href="#/matchs/live" ${matchState.tab === 'live' ? 'aria-current="page"' : ''}><span class="pulse"></span>En direct <span class="count">${liveCache.length || ''}</span></a>
        <a href="#/matchs" ${matchState.tab === 'a-venir' ? 'aria-current="page"' : ''}>${icon('calendar')}À venir</a>
        <a href="#/matchs/resultats" ${matchState.tab === 'resultats' ? 'aria-current="page"' : ''}>${icon('history')}Résultats</a>
      </nav>
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Niveau</span>
          <select id="f-tier">
            <option value="">Tous les niveaux</option>
            <option value="2">S et A uniquement</option>
            <option value="3">S, A et B</option>
          </select></label>
        <label class="field"><span class="sr">Région</span>
          <select id="f-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option value="${esc(r)}">${place(r, false)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Équipe</span>${icon('search')}<input type="search" id="f-team" placeholder="Équipe" autocomplete="off"></label>
        <label class="toggle"><input type="checkbox" id="f-tbd"><span>Cacher « À déterminer »</span></label>
      </form>
      ${tierLegend()}
      <div id="match-list"></div>`;

    const fTier = $('f-tier'), fRegion = $('f-region'), fTeam = $('f-team'), fTbd = $('f-tbd');
    fTier.value = matchState.tier; fRegion.value = matchState.region; fTeam.value = matchState.team; fTbd.checked = matchState.tbd;
    const draw = () => {
      Object.assign(matchState, { tier: fTier.value, region: fRegion.value, team: fTeam.value, tbd: fTbd.checked });
      const qTeam = fTeam.value.trim().toLowerCase();
      const filtered = rows.filter((m) => {
        const t = resolveT(m.tournament_page);
        if (fTier.value && !(t?.tier && t.tier <= Number(fTier.value))) return false;
        if (fRegion.value && t?.region !== fRegion.value) return false;
        if (fTbd.checked && !m.team1 && !m.team2) return false;
        if (qTeam && ![m.team1, m.team2, m.team1_acronym, m.team2_acronym].some((x) => x && x.toLowerCase().includes(qTeam))) return false;
        return true;
      });
      $('match-list').innerHTML = groupedMatches(filtered, resolveT)
        || `<p class="empty">${rows.length ? 'Aucun match avec ces filtres.' : matchState.tab === 'live' ? 'Aucun match en direct.' : 'Aucun match.'}</p>`;
    };
    [fTier, fRegion, fTbd].forEach((el) => el.addEventListener('change', draw));
    fTeam.addEventListener('input', draw);
    draw();
  }

  // ---------------------------------------------------------------- Compétitions
  const compState = { tab: 'en-cours', tier: '3', region: '', search: '' };
  async function competitionsView(tab) {
    compState.tab = tab || 'en-cours';
    const today = todayISO();
    const sel = 'select=page,name,short_name,tier,tier_label,region,start_date,end_date,prize_usd,location,mode';
    const query = {
      'en-cours': `mp_tournaments?${sel}&tier=not.is.null&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,end_date.asc&limit=300`,
      'a-venir': `mp_tournaments?${sel}&tier=not.is.null&start_date=gt.${today}&order=start_date.asc&limit=300`,
      terminees: `mp_tournaments?${sel}&tier=not.is.null&end_date=lt.${today}&order=end_date.desc&limit=400`,
    }[compState.tab];
    const rows = await api(query);
    const regions = [...new Set(rows.map((t) => t.region).filter(Boolean))].sort();

    view.innerHTML = `
      ${pageHead('Compétitions')}
      <nav class="tabs" aria-label="Période">
        <a href="#/competitions" ${compState.tab === 'en-cours' ? 'aria-current="page"' : ''}><span class="pulse"></span>En cours</a>
        <a href="#/competitions/a-venir" ${compState.tab === 'a-venir' ? 'aria-current="page"' : ''}>${icon('calendar')}À venir</a>
        <a href="#/competitions/terminees" ${compState.tab === 'terminees' ? 'aria-current="page"' : ''}>${icon('history')}Terminées</a>
      </nav>
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Niveau</span>
          <select id="c-tier">
            <option value="2">S et A uniquement</option>
            <option value="3">S, A et B</option>
            <option value="">Tous les niveaux</option>
          </select></label>
        <label class="field"><span class="sr">Région</span>
          <select id="c-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option value="${esc(r)}">${place(r, false)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Nom</span>${icon('search')}<input type="search" id="c-search" placeholder="Compétition" autocomplete="off"></label>
      </form>
      ${tierLegend()}
      <div id="comp-list"></div>`;

    const fTier = $('c-tier'), fRegion = $('c-region'), fSearch = $('c-search');
    fTier.value = compState.tier; fRegion.value = compState.region; fSearch.value = compState.search;
    const draw = () => {
      Object.assign(compState, { tier: fTier.value, region: fRegion.value, search: fSearch.value });
      const s = fSearch.value.trim().toLowerCase();
      const list = rows.filter((t) => (!fTier.value || t.tier <= Number(fTier.value))
        && (!fRegion.value || t.region === fRegion.value)
        && (!s || `${t.name} ${t.short_name || ''}`.toLowerCase().includes(s)));
      $('comp-list').innerHTML = list.length ? `
        <ol class="rows">${list.map((t) => `
          <li>
            ${tierBadge(t)}
            <span class="grow"><a href="#/competition/${q(t.page)}"><strong>${esc(t.name)}</strong></a>
              <span class="sub">${[place(t.region), fmtRange(t.start_date, t.end_date)].filter(Boolean).join(' • ')}</span></span>
            ${t.prize_usd ? `<span class="prize">${usd.format(t.prize_usd)}</span>` : ''}
          </li>`).join('')}</ol>`
        : '<p class="empty">Aucune compétition. Essaie « Tous les niveaux ».</p>';
    };
    [fTier, fRegion].forEach((el) => el.addEventListener('change', draw));
    fSearch.addEventListener('input', draw);
    draw();
  }

  // ---------------------------------------------------------------- Fiches : helpers communs
  // Une fiche = un titre, un encadré « En bref » (label → valeur, une seule source par info),
  // puis toujours les mêmes rubriques dans le même ordre.
  const brief = (rows) => {
    const list = rows.filter((r) => r && r[1]);
    return list.length ? `<dl class="brief">${list.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '';
  };
  const lpLink = (page) => (page ? `<p class="lp-link"><a href="${LP}${esc(page.replace(/ /g, '_'))}" rel="noopener" target="_blank">${icon('book')}Plus de détails sur Liquipedia (en anglais)</a></p>` : '');
  async function attachTournaments(rows) {
    const resolve = await tournamentsFor(rows.map((m) => m.tournament_page));
    rows.forEach((m) => { m._t = resolve(m.tournament_page); });
    return resolve;
  }
  const whenText = (iso) => {
    const d = new Date(iso);
    return `${dayLabel(d).toLowerCase()} à ${timeFmt.format(d)}`;
  };
  const opponentOf = (m, key) => (m.team1_key === key ? { key: m.team2_key, name: teamName(m, 2) } : { key: m.team1_key, name: teamName(m, 1) });
  function compStatus(t) {
    const today = todayISO();
    if (!t.start_date) return '';
    if (t.start_date > today) return `À venir (début ${fmtDate(t.start_date)})`;
    if (!t.end_date || t.end_date >= today) return '<span class="pulse">En cours</span>';
    return 'Terminée';
  }
  const matchList = (rows) => `<ol class="matches boxed">${rows.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol>`;

  // ---------------------------------------------------------------- Compétition
  async function competitionView(page) {
    const [[t], parts, matches, children] = await Promise.all([
      api(`mp_tournaments?page=eq.${q(page)}`),
      api(`mp_participations?tournament_page=eq.${q(page)}&order=place_min.asc.nullslast,team_name.asc`),
      api(`mp_matches?or=(tournament_page.eq.${q(`"${page}"`)},tournament_page.like.${q(`"${page}/*"`)})&order=starts_at.asc&limit=400`),
      api(`mp_tournaments?select=page,name,tier,tier_label,start_date,end_date&page=like.${q(`${page}/*`)}&tier=not.is.null&order=start_date.asc&limit=50`),
    ]);
    if (!t) {
      view.innerHTML = `${pageHead(esc(page.split('/').pop()))}<p class="empty">Cette compétition n'est pas encore dans la base.</p>`;
      return;
    }
    document.title = `${t.name} · Matchpoint`;
    const winner = parts.find((p) => p.place_min === 1);
    const finalist = parts.find((p) => p.place_min === 2);
    const live = matches.filter((m) => m.status === 'live');
    const upcoming = matches.filter((m) => (m.status === 'upcoming' || m.status === 'postponed') && (m.team1 || m.team2));
    const done = matches.filter((m) => m.status === 'completed').reverse();
    const rostered = parts.filter((p) => (p.players || []).length);
    const resolveT = await attachTournaments(matches);
    const modeFr = t.mode === 'Online' ? 'en ligne' : t.mode === 'Offline' ? 'en LAN' : '';
    const where = [t.location, t.country && t.country !== t.location ? place(t.country) : null].filter(Boolean).join(', ');

    view.innerHTML = `
      <header class="page-head">
        <div>
          <p class="crumbs"><a href="#/competitions">${icon('trophy')} Compétitions</a></p>
          <h1>${esc(t.name)}</h1>
        </div>
      </header>
      ${brief([
        ['Statut', compStatus(t)],
        ['Niveau', t.tier_label ? `${tierBadge(t)} ${TIER_NAMES[t.tier_label]}` : ''],
        ['Région', place(t.region)],
        ['Dates', fmtRange(t.start_date, t.end_date)],
        ['Lieu', where ? `${where}${modeFr ? ` <span class="muted">(${modeFr.replace('en ', '')})</span>` : ''}` : modeFr ? cap(modeFr) : ''],
        ['Cashprize', t.prize_usd ? `<span class="prize">${usd.format(t.prize_usd)}</span>` : ''],
        ['Équipes', t.team_count || parts.length ? `<span class="big">${t.team_count || parts.length}</span>` : ''],
        ['Vainqueur', winner ? `${icon('trophy')} ${link.team(winner.team_key, winner.team_name)}` : ''],
        ['Finaliste', finalist ? link.team(finalist.team_key, finalist.team_name) : ''],
      ])}
      ${live.length ? `<section><h2 class="title"><span class="pulse">En direct</span></h2><ol class="matches boxed">${live.map((m) => matchRow(m)).join('')}</ol></section>` : ''}
      ${upcoming.length ? `<section>${title('calendar', 'Prochains matchs')}${groupedMatches(upcoming, resolveT)}</section>` : ''}
      ${done.length ? `<section>${title('history', 'Résultats')}${groupedMatches(done, resolveT)}</section>` : ''}
      ${children.length ? `<section>${title('stage', 'Étapes')}<ol class="rows">${children.map((c) => `<li>${tierBadge(c)}<span class="grow"><a href="#/competition/${q(c.page)}">${esc(c.name)}</a></span><span class="muted small nowrap">${fmtRange(c.start_date, c.end_date)}</span></li>`).join('')}</ol></section>` : ''}
      ${rostered.length ? `<section>${title('users', 'Équipes participantes')}<ul class="roster-cards">${rostered.map((p) => `
        <li>
          <h3>${link.team(p.team_key, p.team_name)}${p.place_min ? medal(p.place_min, p.placement) : ''}</h3>
          <ul class="players">${(p.players || []).filter((pl) => !pl.sub).map((pl) => `<li>${link.player(pl.key, pl.id)}</li>`).join('')}</ul>
        </li>`).join('')}</ul></section>` : ''}
      ${lpLink(page)}`;
  }

  // ---------------------------------------------------------------- Équipes
  const pct = (v) => (v == null ? '' : `<span class="${v >= 50 ? 'good' : 'bad'}">${v} %</span>`);
  async function teamsView() {
    const stats = await api('mp_team_stats?order=last_match.desc&limit=300');
    const meta = new Map();
    for (let i = 0; i < stats.length; i += 100) {
      const rows = await api(`mp_teams?select=key,name,region,location,logo&key=${q(inList(stats.slice(i, i + 100).map((s) => s.key)))}`);
      rows.forEach((r) => meta.set(r.key, r));
    }
    const list = stats.map((s) => ({ ...s, ...(meta.get(s.key) || {}), name: meta.get(s.key)?.name || s.name }));
    const regions = [...new Set(list.map((t) => t.region).filter(Boolean))].sort();

    view.innerHTML = `
      ${pageHead('Équipes')}
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Région</span>
          <select id="t-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option value="${esc(r)}">${place(r, false)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Nom</span>${icon('search')}<input type="search" id="t-search" placeholder="Chercher une équipe" autocomplete="off"></label>
      </form>
      <div id="team-list"></div>`;

    let searchRows = null, timer;
    const draw = () => {
      const region = $('t-region').value;
      const rows = (searchRows || list).filter((t) => !region || t.region === region);
      $('team-list').innerHTML = rows.length ? `
        <div class="table-wrap"><table class="data">
          <thead><tr><th scope="col">Équipe</th><th scope="col">Pays</th><th scope="col" class="num">Bilan récent</th><th scope="col">Forme</th></tr></thead>
          <tbody>${rows.map((t) => `
            <tr>
              <td><span class="team-cell">${logo(t, 0)}${link.team(t.key, t.name)}</span></td>
              <td>${place(t.location || t.region)}</td>
              <td class="num">${t.matches != null ? `<span class="good">${t.wins} V</span> - <span class="bad">${t.losses} D</span>` : ''}</td>
              <td>${form((t.form || []).slice(0, 5))}</td>
            </tr>`).join('')}</tbody>
        </table></div>`
        : '<p class="empty">Aucune équipe trouvée.</p>';
    };
    $('t-region').addEventListener('change', draw);
    $('t-search').addEventListener('input', (e) => {
      clearTimeout(timer);
      const s = e.target.value.trim();
      if (s.length < 2) { searchRows = null; draw(); return; }
      timer = setTimeout(async () => {
        const found = await api(`mp_teams?select=key,name,region,location,logo&name=ilike.${q(`*${s}*`)}&order=name.asc&limit=60`);
        const st = found.length ? await api(`mp_team_stats?key=${q(inList(found.map((f) => f.key)))}`) : [];
        const sm = new Map(st.map((x) => [x.key, x]));
        searchRows = found.map((f) => ({ ...(sm.get(f.key) || {}), ...f }));
        draw();
      }, 250);
    });
    draw();
  }

  async function teamView(key) {
    const [[team], [stats], parts, matches] = await Promise.all([
      api(`mp_teams?key=eq.${q(key)}`),
      api(`mp_team_stats?key=eq.${q(key)}`),
      api(`mp_participations?team_key=eq.${q(key)}&select=*,t:mp_tournaments(page,name,short_name,tier,tier_label,start_date,end_date,region)`),
      api(`mp_matches?or=(team1_key.eq.${q(key)},team2_key.eq.${q(key)})&order=starts_at.desc.nullslast&limit=80`),
    ]);
    const name = team?.name || stats?.name || (matches[0] ? (matches[0].team1_key === key ? matches[0].team1 : matches[0].team2) : key);
    document.title = `${name} · Matchpoint`;
    const sortedParts = parts.filter((p) => p.t).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const podiums = sortedParts.filter((p) => p.place_min && p.place_min <= 2 && p.t.tier && p.t.tier <= 3);
    const titles = podiums.filter((p) => p.place_min === 1);
    const upcoming = matches.filter((m) => m.status === 'upcoming' || m.status === 'live').reverse();
    const recent = matches.filter((m) => m.status === 'completed').slice(0, 8);
    await attachTournaments([...upcoming, ...recent]);
    const sideLogo = matches.find((m) => (m.team1_key === key ? m.team1_logo : m.team2_logo));
    const logoSrc = team?.logo || (sideLogo ? (sideLogo.team1_key === key ? sideLogo.team1_logo : sideLogo.team2_logo) : null);

    // Effectif actuel : joueurs / remplaçants / staff (créateurs de contenu exclus)
    const roster = team?.roster || [];
    const kind = (p) => p.kind || 'player';
    const starters = roster.filter((p) => kind(p) === 'player');
    const subs = roster.filter((p) => kind(p) === 'sub');
    const staff = roster.filter((p) => kind(p) === 'staff');
    const headCoach = staff.find((p) => /head coach/i.test(p.role || '')) || staff.find((p) => /coach/i.test(p.role || ''));
    // Une seule source par info : le coach et l'IGL doivent correspondre à l'effectif affiché.
    const coachHtml = headCoach ? link.player(headCoach.key, headCoach.id) : !roster.length && team?.coach ? esc(team.coach.split(',')[0]) : '';
    const iglEntry = team?.igl ? [...starters, ...subs].find((p) => (p.id || '').toLowerCase() === team.igl.toLowerCase()) : null;
    const iglHtml = iglEntry ? link.player(iglEntry.key, iglEntry.id) : !roster.length && team?.igl ? esc(team.igl) : '';

    let rosterHtml;
    if (starters.length || subs.length) {
      rosterHtml = `
        <ul class="player-cards">${starters.map((pl) => `
          <li><a href="#/joueur/${q(pl.key)}">
            <span class="pc-flag">${pl.country && ISO[pl.country] ? flagOf(ISO[pl.country]) : ''}</span>
            <strong>${esc(pl.id)}</strong>
            <span class="pc-sub">${pl === iglEntry ? '<span class="tag">IGL</span>' : ''}${pl.country ? place(pl.country, false) : ''}</span></a></li>`).join('')}</ul>
        ${subs.length || staff.length ? `<dl class="roster-extra">
          ${subs.length ? `<div><dt>Remplaçants</dt><dd>${subs.map((p) => link.player(p.key, p.id)).join(', ')}</dd></div>` : ''}
          ${staff.length ? `<div><dt>Staff</dt><dd>${staff.map((p) => `${link.player(p.key, p.id)} <span class="muted">(${esc(STAFF_FR(p.role))})</span>`).join(', ')}</dd></div>` : ''}
        </dl>` : ''}`;
    } else {
      const recentComp = sortedParts.find((p) => (p.players || []).length && p.t.start_date && Date.now() - Date.parse(p.t.start_date) < 60 * 864e5);
      rosterHtml = recentComp
        ? `<p class="note">Composition lors de ${link.comp(recentComp.t.page, recentComp.t.name)} (${fmtDate(recentComp.t.start_date)}) :</p>
           <ul class="player-cards">${recentComp.players.filter((pl) => !pl.sub).map((pl) => `<li><a href="#/joueur/${q(pl.key)}"><span class="pc-flag"></span><strong>${esc(pl.id)}</strong><span class="pc-sub"></span></a></li>`).join('')}</ul>`
        : `<p class="empty small">${team?.roster_at ? 'Effectif non renseigné.' : 'Effectif bientôt disponible.'}</p>`;
    }

    const next = upcoming.find((m) => m.status === 'upcoming');
    const nowLive = upcoming.find((m) => m.status === 'live');
    const nextHtml = nowLive
      ? `<span class="pulse">En direct</span> contre ${link.team(opponentOf(nowLive, key).key, opponentOf(nowLive, key).name)}`
      : next?.starts_at ? `Contre ${link.team(opponentOf(next, key).key, opponentOf(next, key).name)}, ${whenText(next.starts_at)}` : '';

    view.innerHTML = `
      <header class="page-head">
        <span class="logo xl" data-l="${esc(initials(null, name))}" aria-hidden="true">${logoSrc ? `<img src="${esc(logoSrc)}" alt="" onerror="this.remove()">` : ''}</span>
        <div>
          <p class="crumbs"><a href="#/equipes">${icon('shield')} Équipes</a></p>
          <h1>${esc(name)}</h1>
          ${team?.disbanded ? '<p class="muted">Équipe dissoute</p>' : ''}
        </div>
      </header>
      ${brief([
        ['Pays', place(team?.location)],
        ['Région', team?.region && team.region !== team.location ? place(team.region) : ''],
        ['Coach', coachHtml],
        ['IGL', iglHtml],
        ['Prochain match', nextHtml],
        ['Bilan récent', stats ? `<span class="good">${stats.wins} V</span> - <span class="bad">${stats.losses} D</span>` : ''],
        ['Forme', stats ? form((stats.form || []).slice(0, 5)) : ''],
        ['Titres', `<span class="big ${titles.length ? 'gold-txt' : ''}">${titles.length}</span>`],
        ['Finales jouées', `<span class="big">${podiums.length}</span>`],
      ])}
      <section>${title('users', 'Effectif')}${rosterHtml}</section>
      ${upcoming.length ? `<section>${title('calendar', 'Prochains matchs')}${matchList(upcoming)}</section>` : ''}
      ${recent.length ? `<section>${title('history', 'Derniers résultats')}${matchList(recent)}</section>` : ''}
      ${podiums.length ? `<section>${title('trophy', 'Palmarès')}<ol class="rows">${podiums.map((p) => `
          <li>${medal(p.place_min, p.placement)}${tierBadge(p.t)}
            <span class="grow">${link.comp(p.t.page, p.t.name)}</span>
            <span class="muted small nowrap">${fmtDate(p.t.end_date || p.t.start_date)}</span></li>`).join('')}</ol></section>` : ''}
      ${lpLink(team?.page)}`;
  }

  // ---------------------------------------------------------------- Joueurs
  async function playersView() {
    const initial = await api('mp_players?select=key,handle,real_name,country,role,status&status=eq.Active&order=handle.asc&limit=300');
    view.innerHTML = `
      ${pageHead('Joueurs')}
      <form class="filters" onsubmit="return false">
        <label class="field grow"><span class="sr">Joueur</span>${icon('search')}<input type="search" id="p-search" placeholder="Pseudo ou nom" autocomplete="off"></label>
      </form>
      <div id="player-list"></div>`;
    const draw = (rows) => {
      $('player-list').innerHTML = rows.length ? `
        <div class="table-wrap"><table class="data">
          <thead><tr><th scope="col">Joueur</th><th scope="col">Nom</th><th scope="col">Pays</th></tr></thead>
          <tbody>${rows.map((p) => `<tr><td>${link.player(p.key, p.handle)}</td><td class="muted">${esc(p.real_name || '')}</td><td>${place(p.country)}</td></tr>`).join('')}</tbody>
        </table></div>`
        : '<p class="empty">Aucun joueur trouvé.</p>';
    };
    let timer;
    $('p-search').addEventListener('input', (e) => {
      clearTimeout(timer);
      const s = e.target.value.trim();
      if (s.length < 2) { draw(initial); return; }
      timer = setTimeout(async () => {
        draw(await api(`mp_players?select=key,handle,real_name,country,role,status&or=(handle.ilike.${q(`*${s}*`)},real_name.ilike.${q(`*${s}*`)})&order=handle.asc&limit=80`));
      }, 250);
    });
    draw(initial);
  }

  async function playerView(key) {
    const [[p], parts, teamsNow] = await Promise.all([
      api(`mp_players?key=eq.${q(key)}`),
      api(`mp_participations?players=cs.${q(JSON.stringify([{ key }]))}&select=*,t:mp_tournaments(page,name,tier,tier_label,start_date,end_date)`),
      api(`mp_teams?select=key,name,roster&roster=cs.${q(JSON.stringify([{ key }]))}&limit=3`),
    ]);
    const sorted = parts.filter((x) => x.t).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const handle = p?.handle || sorted[0]?.players.find((x) => x.key === key)?.id || key;
    document.title = `${handle} · Matchpoint`;
    const entryIn = (t) => (t.roster || []).find((x) => x.key === key);
    const teamNow = teamsNow.find((t) => ['player', 'sub', undefined].includes(entryIn(t)?.kind)) || teamsNow[0];
    const me = teamNow ? entryIn(teamNow) : null;
    const roleNow = me?.kind === 'staff' ? cap(STAFF_FR(me.role)) : me?.kind === 'sub' ? 'Remplaçant' : 'Joueur';
    const podiums = sorted.filter((x) => x.place_min && x.place_min <= 2 && x.t.tier && x.t.tier <= 3);
    const titlesWon = podiums.filter((x) => x.place_min === 1);
    let upcoming = [], recent = [];
    if (teamNow) {
      const ms = await api(`mp_matches?or=(team1_key.eq.${q(teamNow.key)},team2_key.eq.${q(teamNow.key)})&order=starts_at.desc.nullslast&limit=20`);
      upcoming = ms.filter((m) => m.status === 'upcoming' || m.status === 'live').reverse();
      recent = ms.filter((m) => m.status === 'completed').slice(0, 5);
      await attachTournaments([...upcoming, ...recent]);
    }
    const statusFr = { Active: 'En activité', Retired: 'Retraité', Inactive: 'Inactif' }[p?.status] || p?.status;
    const country = p?.country || me?.country;

    view.innerHTML = `
      <header class="page-head">
        <div>
          <p class="crumbs"><a href="#/joueurs">${icon('user')} Joueurs</a></p>
          <h1>${esc(handle)}</h1>
        </div>
      </header>
      ${brief([
        ['Nom', esc(p?.real_name || me?.name)],
        ['Pays', place(country)],
        ['Équipe', teamNow ? `${link.team(teamNow.key, teamNow.name)} <span class="muted">(${esc(roleNow)})</span>` : 'Sans équipe'],
        ['Statut', !teamNow && statusFr ? esc(statusFr) : ''],
        ['Titres', `<span class="big ${titlesWon.length ? 'gold-txt' : ''}">${titlesWon.length}</span>`],
        ['Compétitions jouées', `<span class="big">${sorted.length}</span>`],
      ])}
      ${upcoming.length ? `<section>${title('calendar', `Prochains matchs de ${esc(teamNow.name)}`)}${matchList(upcoming)}</section>` : ''}
      ${recent.length ? `<section>${title('history', `Derniers résultats de ${esc(teamNow.name)}`)}${matchList(recent)}</section>` : ''}
      ${podiums.length ? `<section>${title('trophy', 'Palmarès')}<ol class="rows">${podiums.map((x) => `
          <li>${medal(x.place_min, x.placement)}${tierBadge(x.t)}
            <span class="grow">${link.comp(x.t.page, x.t.name)}<span class="sub">avec ${esc(x.team_name)}</span></span>
            <span class="muted small nowrap">${fmtDate(x.t.end_date || x.t.start_date)}</span></li>`).join('')}</ol></section>` : ''}
      ${sorted.length ? `<section>${title('history', 'Parcours')}<ol class="rows">${sorted.slice(0, 25).map((x) => `
        <li>${tierBadge(x.t)}<span class="grow">${link.comp(x.t.page, x.t.name)}<span class="sub">avec ${esc(x.team_name)}</span></span>
          <span class="muted small nowrap">${fmtDate(x.t.start_date)}</span></li>`).join('')}</ol></section>` : ''}
      ${lpLink(p?.page)}`;
  }

  // ---------------------------------------------------------------- Routeur
  const routes = [
    [/^\/?$/, () => homeView(), 'home'],
    [/^\/matchs(?:\/(live|resultats))?$/, (m) => matchesView(m[1] || 'a-venir'), 'matchs'],
    [/^\/competitions(?:\/(a-venir|terminees))?$/, (m) => competitionsView(m[1] || 'en-cours'), 'competitions'],
    [/^\/competition\/(.+)$/, (m) => competitionView(decodeURIComponent(m[1])), 'competitions'],
    [/^\/equipes$/, () => teamsView(), 'equipes'],
    [/^\/equipe\/(.+)$/, (m) => teamView(decodeURIComponent(m[1])), 'equipes'],
    [/^\/joueurs$/, () => playersView(), 'joueurs'],
    [/^\/joueur\/(.+)$/, (m) => playerView(decodeURIComponent(m[1])), 'joueurs'],
  ];
  let current = '';
  async function route() {
    const path = location.hash.replace(/^#/, '') || '/';
    if (['#live', '#upcoming', '#results'].includes(location.hash)) { location.hash = '#/matchs'; return; }
    current = path;
    document.title = 'Matchpoint · E-sport Valorant';
    for (const [re, fn, nav] of routes) {
      const m = path.match(re);
      if (!m) continue;
      document.querySelectorAll('[data-nav]').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === nav ? 'page' : 'false'));
      loading();
      window.scrollTo(0, 0);
      try { await fn(m); } catch (e) { if (current === path) failView(); console.error(e); }
      if (current === path) view.focus({ preventScroll: true });
      return;
    }
    view.innerHTML = `${pageHead('Page introuvable')}<p class="empty"><a href="#/">Retour à l'accueil</a></p>`;
  }
  window.addEventListener('hashchange', route);
  refreshHeader().then(route);
  setInterval(refreshHeader, 60_000);
})();
