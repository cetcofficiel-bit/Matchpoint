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
  const TIER_NAMES = { S: 'Tier S', A: 'Tier A', B: 'Tier B', C: 'Tier C', D: 'Tier D' };
  const tierBadge = (t) => (t?.tier_label ? `<span class="tier tier-${t.tier_label.toLowerCase()}" title="${TIER_NAMES[t.tier_label]}">${t.tier_label}</span>` : '<span class="tier tier-none" title="Niveau inconnu">?</span>');

  const link = {
    team: (key, label) => (key ? `<a href="#/equipe/${q(key)}">${esc(label)}</a>` : esc(label)),
    player: (key, label) => (key ? `<a href="#/joueur/${q(key)}">${esc(label)}</a>` : esc(label)),
    comp: (page, label) => (page ? `<a href="#/competition/${q(page)}">${esc(label)}</a>` : esc(label)),
  };
  const teamName = (m, n) => m[`team${n}`] || 'À déterminer';
  function logo(m, n, size = 'sm') {
    const src = m[`team${n}_logo`] ?? m.logo;
    const label = (m[`team${n}_acronym`] || m[`team${n}`] || m.name || '?').slice(0, 4);
    return `<span class="logo ${size}" data-l="${esc(label)}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
  }
  const lpSource = (page) => `<p class="source">Texte et données : <a href="${LP}${esc(page.replace(/ /g, '_'))}" rel="noopener" target="_blank">page Liquipedia</a> (en anglais, CC BY-SA 3.0).</p>`;

  // ---------------------------------------------------------------- Composants
  function scoreboard(m, t) {
    const live = m.status === 'live';
    return `
      <article class="board${live ? ' is-live' : ''}">
        <p class="board-event">${live ? '<span class="pulse">En direct</span>' : ''}${link.comp(m.tournament_page, m.league_name || 'Compétition')}</p>
        <div class="board-teams">
          <div class="board-team">${logo(m, 1, 'lg')}${link.team(m.team1_key, teamName(m, 1))}</div>
          <div class="board-score">${live || m.status === 'completed'
            ? `<span>${m.score1 ?? 0}</span><span class="sep">:</span><span>${m.score2 ?? 0}</span>`
            : `<span class="vs">${m.starts_at ? timeFmt.format(new Date(m.starts_at)) : 'vs'}</span>`}</div>
          <div class="board-team">${logo(m, 2, 'lg')}${link.team(m.team2_key, teamName(m, 2))}</div>
        </div>
        <p class="board-meta">${t ? tierBadge(t) : ''}${m.best_of ? `<span>BO${m.best_of}</span>` : ''}${!live && m.starts_at ? `<span>${relative(new Date(m.starts_at))}</span>` : ''}
          ${m.stream_url ? `<a href="${esc(m.stream_url)}" target="_blank" rel="noopener">Regarder le stream</a>` : ''}</p>
      </article>`;
  }

  function matchRow(m, { showEvent = false, showDate = false } = {}) {
    const d = m.starts_at ? new Date(m.starts_at) : null;
    const done = m.status === 'completed', live = m.status === 'live';
    const w1 = done && m.winner === 1, w2 = done && m.winner === 2;
    const center = live || done
      ? `<span class="${w1 ? 'win' : ''}">${m.score1 ?? '-'}</span><span class="sep">:</span><span class="${w2 ? 'win' : ''}">${m.score2 ?? '-'}</span>`
      : `<span class="bo">${m.best_of ? `BO${m.best_of}` : 'vs'}</span>`;
    const when = live ? '<span class="pulse">Live</span>'
      : d ? `<time datetime="${esc(m.starts_at)}">${showDate ? `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ` : ''}${timeFmt.format(d)}</time>` : '';
    return `
      <li class="match${live ? ' is-live' : ''}${done ? ' is-done' : ''}">
        <div class="when">${when}</div>
        <div class="team home${w2 ? ' lost' : ''}"><span class="name">${link.team(m.team1_key, teamName(m, 1))}</span>${logo(m, 1)}</div>
        <div class="score">${center}</div>
        <div class="team away${w1 ? ' lost' : ''}">${logo(m, 2)}<span class="name">${link.team(m.team2_key, teamName(m, 2))}</span></div>
        <div class="event">${showEvent ? `<strong>${link.comp(m.tournament_page, m.league_name || '')}</strong><br>` : ''}${esc(m.serie_name || '')}</div>
        ${m.stream_url && !done ? `<a class="watch" href="${esc(m.stream_url)}" target="_blank" rel="noopener">Regarder</a>` : '<span class="watch"></span>'}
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
          <h2>${esc(day.label)}</h2>
          ${comps.map((c) => `
            <div class="comp-group">
              <h3>${tierBadge(c.t)}${link.comp(c.page, c.name)}${c.t?.region ? `<span class="muted">${esc(c.t.region)}</span>` : ''}</h3>
              <ol class="matches">${c.rows.map((m) => matchRow(m)).join('')}</ol>
            </div>`).join('')}
        </section>`;
    }).join('');
  }

  function tiles(items) {
    return `<dl class="tiles">${items.filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }
  function facts(items) {
    const rows = items.filter(([, v]) => v);
    return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
  }
  const form = (arr) => (arr || []).map((r) => `<span class="form form-${r === 'V' ? 'w' : 'l'}" title="${r === 'V' ? 'Victoire' : 'Défaite'}">${r}</span>`).join('');
  const loading = () => { view.innerHTML = '<p class="empty">Chargement…</p>'; };
  const failView = () => { view.innerHTML = '<p class="empty">Les données n\'ont pas pu être chargées. Réessaie dans un instant.</p>'; };
  const pageHead = (title, sub = '') => `<header class="page-head"><h1>${title}</h1>${sub ? `<p class="lede">${sub}</p>` : ''}</header>`;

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
    } catch { /* l'en-tête reste tel quel */ }
  }

  // ---------------------------------------------------------------- Accueil
  async function homeView() {
    const since = new Date(Date.now() - 6 * 3600e3).toISOString();
    const today = todayISO();
    const [live, upcoming, results, running] = await Promise.all([
      api('mp_matches?status=eq.live&order=starts_at.asc'),
      api(`mp_matches?status=eq.upcoming&starts_at=gte.${since}&order=starts_at.asc&limit=40`),
      api('mp_matches?status=eq.completed&order=starts_at.desc.nullslast&limit=12'),
      api(`mp_tournaments?select=page,name,short_name,tier,tier_label,region,start_date,end_date,prize_usd,location&tier=lte.3&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,start_date.asc&limit=12`),
    ]);
    const resolveT = await tournamentsFor([...live, ...upcoming, ...results].map((m) => m.tournament_page));
    const heroPool = live.length ? live : upcoming.slice(0, 1);
    const heroSorted = [...heroPool].sort((a, b) => (resolveT(a.tournament_page)?.tier || 9) - (resolveT(b.tournament_page)?.tier || 9)).slice(0, 3);
    const heroTitle = live.length ? (live.length > 1 ? `${live.length} matchs en direct` : 'Match en direct') : 'Prochain match';
    const known = upcoming.filter((m) => m.team1 || m.team2);
    upcoming.splice(0, upcoming.length, ...known);
    const nextDay = upcoming.filter((m) => m.starts_at && dayKey(new Date(m.starts_at)) === dayKey(new Date(upcoming[0]?.starts_at || Date.now())));

    view.innerHTML = `
      ${heroSorted.length ? `<section class="hero"><h1 class="hero-title">${heroTitle}</h1><div class="boards n${heroSorted.length}">${heroSorted.map((m) => scoreboard(m, resolveT(m.tournament_page))).join('')}</div></section>` : ''}
      <div class="home-grid">
        <section class="home-main">
          <div class="section-head"><h2>Prochains matchs</h2><a href="#/matchs">Tout le calendrier</a></div>
          ${groupedMatches(nextDay.length ? nextDay : upcoming.slice(0, 15), resolveT) || '<p class="empty">Aucun match programmé pour le moment.</p>'}
          <div class="section-head"><h2>Derniers résultats</h2><a href="#/matchs/resultats">Tous les résultats</a></div>
          <ol class="matches">${results.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol>
        </section>
        <aside class="home-side">
          <div class="section-head"><h2>Compétitions en cours</h2><a href="#/competitions">Toutes</a></div>
          ${running.length ? `<ul class="comp-cards">${running.map((t) => `
            <li>
              <a href="#/competition/${q(t.page)}">
                <span class="comp-card-top">${tierBadge(t)}<span class="muted">${esc(t.region || '')}</span></span>
                <strong>${esc(t.name)}</strong>
                <span class="muted">${fmtRange(t.start_date, t.end_date)}${t.prize_usd ? `, ${usd.format(t.prize_usd)}` : ''}</span>
              </a>
            </li>`).join('')}</ul>` : '<p class="empty small">Aucune grande compétition en cours.</p>'}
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
      ${pageHead('Matchs', 'Tous les matchs de la scène, classés par jour puis par compétition, des plus grandes aux plus petites.')}
      <nav class="tabs" aria-label="Type de matchs">
        <a href="#/matchs/live" ${matchState.tab === 'live' ? 'aria-current="page"' : ''}>En direct <span class="count">${liveCache.length || ''}</span></a>
        <a href="#/matchs" ${matchState.tab === 'a-venir' ? 'aria-current="page"' : ''}>À venir</a>
        <a href="#/matchs/resultats" ${matchState.tab === 'resultats' ? 'aria-current="page"' : ''}>Résultats</a>
      </nav>
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Niveau</span>
          <select id="f-tier">
            <option value="">Tous les niveaux</option>
            <option value="2">Tier S et A (les plus grands)</option>
            <option value="3">Jusqu'au Tier B</option>
            <option value="4">Jusqu'au Tier C</option>
          </select></label>
        <label class="field"><span class="sr">Région</span>
          <select id="f-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Équipe</span><input type="search" id="f-team" placeholder="Chercher une équipe" autocomplete="off"></label>
        <label class="toggle"><input type="checkbox" id="f-tbd"><span>Masquer les matchs sans équipes connues</span></label>
      </form>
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
        || `<p class="empty">${rows.length ? 'Aucun match ne correspond à ces filtres.' : matchState.tab === 'live' ? 'Aucun match en direct pour le moment.' : 'Aucun match pour le moment.'}</p>`;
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
    const sel = 'select=page,name,short_name,tier,tier_label,region,start_date,end_date,prize_usd,location,mode,team_count';
    const query = {
      'en-cours': `mp_tournaments?${sel}&tier=not.is.null&start_date=lte.${today}&end_date=gte.${today}&order=tier.asc,end_date.asc&limit=300`,
      'a-venir': `mp_tournaments?${sel}&tier=not.is.null&start_date=gt.${today}&order=start_date.asc&limit=300`,
      terminees: `mp_tournaments?${sel}&tier=not.is.null&end_date=lt.${today}&order=end_date.desc&limit=400`,
    }[compState.tab];
    const rows = await api(query);
    const regions = [...new Set(rows.map((t) => t.region).filter(Boolean))].sort();

    view.innerHTML = `
      ${pageHead('Compétitions', 'Du Tier S (VCT, Masters, Champions) aux tournois communautaires, avec leurs dates, leur cashprize et leurs résultats.')}
      <nav class="tabs" aria-label="Période">
        <a href="#/competitions" ${compState.tab === 'en-cours' ? 'aria-current="page"' : ''}>En cours</a>
        <a href="#/competitions/a-venir" ${compState.tab === 'a-venir' ? 'aria-current="page"' : ''}>À venir</a>
        <a href="#/competitions/terminees" ${compState.tab === 'terminees' ? 'aria-current="page"' : ''}>Terminées</a>
      </nav>
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Niveau</span>
          <select id="c-tier">
            <option value="2">Tier S et A</option>
            <option value="3">Jusqu'au Tier B</option>
            <option value="4">Jusqu'au Tier C</option>
            <option value="">Tous les niveaux</option>
          </select></label>
        <label class="field"><span class="sr">Région</span>
          <select id="c-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Nom</span><input type="search" id="c-search" placeholder="Chercher une compétition" autocomplete="off"></label>
      </form>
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
        <ol class="rows comp-rows">${list.map((t) => `
          <li>
            ${tierBadge(t)}
            <div class="grow"><a href="#/competition/${q(t.page)}"><strong>${esc(t.name)}</strong></a>
              <span class="muted">${esc([t.region, t.location, t.mode === 'Online' ? 'En ligne' : t.mode === 'Offline' ? 'LAN' : null].filter(Boolean).join(', '))}</span></div>
            <span class="muted nowrap">${fmtRange(t.start_date, t.end_date)}</span>
            <span class="prize">${t.prize_usd ? usd.format(t.prize_usd) : ''}</span>
          </li>`).join('')}</ol>`
        : '<p class="empty">Aucune compétition ne correspond. Essaie « Tous les niveaux ».</p>';
    };
    [fTier, fRegion].forEach((el) => el.addEventListener('change', draw));
    fSearch.addEventListener('input', draw);
    draw();
  }

  async function competitionView(page) {
    const [[t], parts, matches, children] = await Promise.all([
      api(`mp_tournaments?page=eq.${q(page)}`),
      api(`mp_participations?tournament_page=eq.${q(page)}&order=place_min.asc.nullslast,team_name.asc`),
      api(`mp_matches?or=(tournament_page.eq.${q(`"${page}"`)},tournament_page.like.${q(`"${page}/*"`)})&order=starts_at.asc&limit=400`),
      api(`mp_tournaments?select=page,name,tier,tier_label,start_date,end_date&page=like.${q(`${page}/*`)}&tier=not.is.null&order=start_date.asc&limit=50`),
    ]);
    if (!t) {
      view.innerHTML = `${pageHead(esc(page.split('/').pop()))}<p class="empty">Cette compétition n'est pas encore dans la base. Elle apparaîtra après une prochaine synchro.</p>`;
      return;
    }
    const ranked = parts.filter((p) => p.place_min);
    const live = matches.filter((m) => m.status === 'live');
    const upcoming = matches.filter((m) => m.status === 'upcoming' || m.status === 'postponed');
    const done = matches.filter((m) => m.status === 'completed').reverse();
    const resolveT = await tournamentsFor(matches.map((m) => m.tournament_page));
    document.title = `${t.name} · Matchpoint`;

    view.innerHTML = `
      <header class="page-head">
        <p class="crumbs"><a href="#/competitions">Compétitions</a></p>
        <h1>${esc(t.name)}</h1>
        <p class="lede">${tierBadge(t)} ${esc([t.region, fmtRange(t.start_date, t.end_date)].filter(Boolean).join(', '))}</p>
      </header>
      ${tiles([
        t.prize_usd && ['Cashprize', usd.format(t.prize_usd)],
        ['Équipes', String(t.team_count || parts.length || '?')],
        ['Format', t.mode === 'Online' ? 'En ligne' : t.mode === 'Offline' ? 'LAN' : esc(t.mode || '?')],
        ['Matchs suivis', String(matches.length)],
      ])}
      ${facts([['Lieu', esc([t.venue, t.location, t.country !== t.location ? t.country : null].filter(Boolean).join(', '))], ['Organisateur', esc(t.organizer)], ['Circuit', esc(t.series)]])}
      ${t.description ? `<section class="prose"><h2>Présentation</h2><p>${esc(t.description)}</p>${lpSource(page)}</section>` : ''}
      ${children.length ? `<section><h2>Étapes et qualifications</h2><ol class="rows">${children.map((c) => `<li>${tierBadge(c)}<a class="grow" href="#/competition/${q(c.page)}">${esc(c.name)}</a><span class="muted nowrap">${fmtRange(c.start_date, c.end_date)}</span></li>`).join('')}</ol></section>` : ''}
      ${ranked.length ? `<section><h2>Vainqueur et finaliste</h2><ol class="rows standings">${ranked.map((p) => `
        <li class="${p.place_min === 1 ? 'gold' : p.place_min === 2 ? 'silver' : p.place_min <= 4 ? 'bronze' : ''}">
          <span class="place">${PLACE(p.placement)}</span>
          <span class="grow">${link.team(p.team_key, p.team_name)}</span>
          <span class="prize">${p.prize_usd ? usd.format(p.prize_usd) : ''}</span>
        </li>`).join('')}</ol></section>` : ''}
      ${live.length ? `<section><h2>En direct</h2><ol class="matches">${live.map((m) => matchRow(m)).join('')}</ol></section>` : ''}
      ${upcoming.length ? `<section><h2>Matchs à venir</h2>${groupedMatches(upcoming, resolveT)}</section>` : ''}
      ${done.length ? `<section><h2>Résultats</h2>${groupedMatches(done, resolveT)}</section>` : ''}
      ${parts.length ? `<section><h2>Équipes participantes</h2><ul class="roster-cards">${parts.map((p) => `
        <li>
          <h3>${link.team(p.team_key, p.team_name)}${p.placement ? `<span class="muted">${PLACE(p.placement)}</span>` : ''}</h3>
          <ul class="players">${(p.players || []).map((pl) => `<li>${link.player(pl.key, pl.id)}${pl.sub ? ' <span class="muted">(remplaçant)</span>' : ''}</li>`).join('')}</ul>
          ${(p.staff || []).length ? `<p class="muted small">${p.staff.map((s) => `${esc(s.id)}${s.role ? ` (${esc(s.role)})` : ''}`).join(', ')}</p>` : ''}
        </li>`).join('')}</ul></section>` : ''}
      ${!t.description ? lpSource(page) : ''}`;
  }

  // ---------------------------------------------------------------- Équipes
  async function teamsView() {
    const stats = await api('mp_team_stats?order=last_match.desc&limit=300');
    const meta = new Map();
    for (let i = 0; i < stats.length; i += 100) {
      const rows = await api(`mp_teams?select=key,name,region,logo&key=${q(inList(stats.slice(i, i + 100).map((s) => s.key)))}`);
      rows.forEach((r) => meta.set(r.key, r));
    }
    const list = stats.map((s) => ({ ...s, ...(meta.get(s.key) || {}), name: meta.get(s.key)?.name || s.name }));
    const regions = [...new Set(list.map((t) => t.region).filter(Boolean))].sort();

    view.innerHTML = `
      ${pageHead('Équipes', 'Les équipes qui ont joué récemment, avec leur bilan sur les matchs suivis par Matchpoint. Cherche n\'importe quelle équipe par son nom.')}
      <form class="filters" onsubmit="return false">
        <label class="field"><span class="sr">Région</span>
          <select id="t-region"><option value="">Toutes les régions</option>${regions.map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>
        <label class="field grow"><span class="sr">Nom</span><input type="search" id="t-search" placeholder="Chercher une équipe (toute la base)" autocomplete="off"></label>
      </form>
      <div id="team-list"></div>`;

    let searchRows = null, timer;
    const draw = () => {
      const region = $('t-region').value;
      const src = searchRows || list;
      const rows = src.filter((t) => !region || t.region === region);
      $('team-list').innerHTML = rows.length ? `
        <div class="table-wrap"><table class="data">
          <thead><tr><th scope="col">Équipe</th><th scope="col">Région</th><th scope="col" class="num">Bilan</th><th scope="col" class="num">% victoires</th><th scope="col">Forme</th></tr></thead>
          <tbody>${rows.map((t) => `
            <tr>
              <td><span class="team-cell">${logo(t, 0)}${link.team(t.key, t.name)}</span></td>
              <td>${esc(t.region || '')}</td>
              <td class="num">${t.matches != null ? `${t.wins}-${t.losses}` : ''}</td>
              <td class="num">${t.win_rate != null ? `${t.win_rate} %` : ''}</td>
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
        const found = await api(`mp_teams?select=key,name,region,logo&name=ilike.${q(`*${s}*`)}&order=name.asc&limit=60`);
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
    const name = team?.name || stats?.name || matches[0]?.[matches[0]?.team1_key === key ? 'team1' : 'team2'] || key;
    document.title = `${name} · Matchpoint`;
    const sortedParts = parts.filter((p) => p.t).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const withRoster = sortedParts.find((p) => (p.players || []).length);
    const podiums = sortedParts.filter((p) => p.place_min && p.place_min <= 3 && p.t.tier && p.t.tier <= 3);
    const titles = podiums.filter((p) => p.place_min === 1);
    const upcoming = matches.filter((m) => m.status !== 'completed').reverse();
    const recent = matches.filter((m) => m.status === 'completed').slice(0, 15);
    const resolveT = await tournamentsFor([...upcoming, ...recent].map((m) => m.tournament_page));
    const sideLogo = matches.find((m) => (m.team1_key === key ? m.team1_logo : m.team2_logo));
    const logoSrc = team?.logo || (sideLogo ? (sideLogo.team1_key === key ? sideLogo.team1_logo : sideLogo.team2_logo) : null);

    let rosterHtml = '';
    if (withRoster) {
      const keys = withRoster.players.map((p) => p.key).filter(Boolean);
      const pm = new Map((keys.length ? await api(`mp_players?select=key,handle,real_name,country,role&key=${q(inList(keys))}`) : []).map((p) => [p.key, p]));
      rosterHtml = `
        <section>
          <h2>Effectif</h2>
          <p class="muted small">Lors de sa dernière compétition : ${link.comp(withRoster.t.page, withRoster.t.name)} (${fmtDate(withRoster.t.start_date)}).</p>
          <ul class="player-cards">${withRoster.players.map((pl) => {
            const p = pm.get(pl.key);
            return `<li><a href="#/joueur/${q(pl.key)}"><strong>${esc(p?.handle || pl.id)}</strong>
              <span class="muted">${esc([p?.real_name, p?.country, p?.role].filter(Boolean).join(', '))}${pl.sub ? ' (remplaçant)' : ''}</span></a></li>`;
          }).join('')}</ul>
          ${(withRoster.staff || []).length ? `<p class="muted small">Staff : ${withRoster.staff.map((s) => `${esc(s.id)}${s.role ? ` (${esc(s.role)})` : ''}`).join(', ')}</p>` : ''}
        </section>`;
    }

    view.innerHTML = `
      <header class="page-head with-logo">
        ${logoSrc ? `<span class="logo xl" aria-hidden="true"><img src="${esc(logoSrc)}" alt="" onerror="this.parentNode.remove()"></span>` : ''}
        <div>
          <p class="crumbs"><a href="#/equipes">Équipes</a></p>
          <h1>${esc(name)}</h1>
          <p class="lede">${esc([team?.region, team?.location].filter(Boolean).join(', ')) || ''}${team?.disbanded ? ' <span class="muted">(dissoute)</span>' : ''}</p>
        </div>
      </header>
      ${stats ? tiles([
        ['Matchs', String(stats.matches)],
        ['Bilan', `${stats.wins}-${stats.losses}`],
        ['% victoires', `${stats.win_rate} %`],
        ['Maps', `${stats.maps_won}-${stats.maps_lost}`],
        ['Titres', String(titles.length)],
        ['Forme', form((stats.form || []).slice(0, 5)) || '-'],
      ]) : ''}
      ${facts([['Coach', esc(team?.coach)], ['IGL', esc(team?.igl)], ['Manager', esc(team?.manager)], ['Création', esc(team?.created && /^\d{4}-/.test(team.created) ? fmtDate(team.created) : team?.created)]])}
      ${team?.description ? `<section class="prose"><h2>Histoire</h2><p>${esc(team.description)}</p>${lpSource(team.page)}</section>` : ''}
      ${rosterHtml}
      ${upcoming.length ? `<section><h2>Prochains matchs</h2><ol class="matches">${upcoming.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol></section>` : ''}
      ${recent.length ? `<section><h2>Derniers résultats</h2><ol class="matches">${recent.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol></section>` : ''}
      <section>
        <h2>Palmarès <span class="muted small">(titres et finales en Tier S, A et B)</span></h2>
        ${podiums.length ? `<ol class="rows standings">${podiums.map((p) => `
          <li class="${p.place_min === 1 ? 'gold' : p.place_min === 2 ? 'silver' : 'bronze'}">
            <span class="place">${PLACE(p.placement)}</span>${tierBadge(p.t)}
            <span class="grow">${link.comp(p.t.page, p.t.name)}</span>
            <span class="muted nowrap">${fmtDate(p.t.end_date || p.t.start_date)}</span>
          </li>`).join('')}</ol>` : '<p class="empty small">Aucune finale en Tier S, A ou B connue de Matchpoint.</p>'}
      </section>
      ${sortedParts.length ? `<section><h2>Compétitions jouées</h2><ol class="rows">${sortedParts.slice(0, 40).map((p) => `
        <li>${tierBadge(p.t)}<span class="grow">${link.comp(p.t.page, p.t.name)}</span>
          <span class="place">${PLACE(p.placement)}</span><span class="muted nowrap">${fmtDate(p.t.start_date)}</span></li>`).join('')}</ol></section>` : ''}
      <p class="source">Les statistiques sont calculées sur les matchs suivis par Matchpoint, elles s'enrichissent à chaque synchronisation.</p>`;
  }

  // ---------------------------------------------------------------- Joueurs
  async function playersView() {
    const initial = await api('mp_players?select=key,handle,real_name,country,role,status&status=eq.Active&order=handle.asc&limit=300');
    view.innerHTML = `
      ${pageHead('Joueurs', 'Pseudo, vrai nom, pays, rôle et parcours de chaque joueur. Cherche par pseudo ou par nom.')}
      <form class="filters" onsubmit="return false">
        <label class="field grow"><span class="sr">Joueur</span><input type="search" id="p-search" placeholder="Chercher un joueur (pseudo ou nom)" autocomplete="off"></label>
      </form>
      <div id="player-list"></div>`;
    const draw = (rows) => {
      $('player-list').innerHTML = rows.length ? `
        <div class="table-wrap"><table class="data">
          <thead><tr><th scope="col">Joueur</th><th scope="col">Nom</th><th scope="col">Pays</th><th scope="col">Rôle</th></tr></thead>
          <tbody>${rows.map((p) => `<tr><td>${link.player(p.key, p.handle)}</td><td>${esc(p.real_name || '')}</td><td>${esc(p.country || '')}</td><td>${esc(p.role || '')}</td></tr>`).join('')}</tbody>
        </table></div>`
        : '<p class="empty">Aucun joueur trouvé. Les fiches arrivent au fil des synchronisations.</p>';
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
    const [[p], parts] = await Promise.all([
      api(`mp_players?key=eq.${q(key)}`),
      api(`mp_participations?players=cs.${q(JSON.stringify([{ key }]))}&select=*,t:mp_tournaments(page,name,tier,tier_label,start_date,end_date)`),
    ]);
    const sorted = parts.filter((x) => x.t).sort((a, b) => (b.t.start_date || '').localeCompare(a.t.start_date || ''));
    const current = sorted[0];
    const handle = p?.handle || current?.players.find((x) => x.key === key)?.id || key;
    document.title = `${handle} · Matchpoint`;
    const podiums = sorted.filter((x) => x.place_min && x.place_min <= 3 && x.t.tier && x.t.tier <= 3);
    let teamMatches = [];
    if (current) {
      teamMatches = await api(`mp_matches?or=(team1_key.eq.${q(current.team_key)},team2_key.eq.${q(current.team_key)})&order=starts_at.desc.nullslast&limit=10`);
    }

    view.innerHTML = `
      <header class="page-head">
        <p class="crumbs"><a href="#/joueurs">Joueurs</a></p>
        <h1>${esc(handle)}</h1>
        <p class="lede">${esc([p?.real_name, p?.country].filter(Boolean).join(', '))}</p>
      </header>
      ${tiles([
        current && ['Équipe', link.team(current.team_key, current.team_name)],
        p?.role && ['Rôle', esc(p.role)],
        ['Compétitions', String(sorted.length)],
        ['Titres', String(podiums.filter((x) => x.place_min === 1).length)],
        p?.status && ['Statut', esc(p.status === 'Active' ? 'En activité' : p.status === 'Retired' ? 'Retraité' : p.status === 'Inactive' ? 'Inactif' : p.status)],
      ])}
      ${p?.agents?.length ? facts([['Agents', esc(p.agents.join(', '))]]) : ''}
      ${p?.description ? `<section class="prose"><h2>Biographie</h2><p>${esc(p.description)}</p>${lpSource(p.page)}</section>` : ''}
      ${teamMatches.length ? `<section><h2>Matchs de ${esc(current.team_name)}</h2><ol class="matches">${teamMatches.map((m) => matchRow(m, { showEvent: true, showDate: true })).join('')}</ol></section>` : ''}
      <section>
        <h2>Palmarès <span class="muted small">(titres et finales en Tier S, A et B)</span></h2>
        ${podiums.length ? `<ol class="rows standings">${podiums.map((x) => `
          <li class="${x.place_min === 1 ? 'gold' : x.place_min === 2 ? 'silver' : 'bronze'}">
            <span class="place">${PLACE(x.placement)}</span>${tierBadge(x.t)}
            <span class="grow">${link.comp(x.t.page, x.t.name)} <span class="muted">avec ${esc(x.team_name)}</span></span>
            <span class="muted nowrap">${fmtDate(x.t.end_date || x.t.start_date)}</span>
          </li>`).join('')}</ol>` : '<p class="empty small">Aucune finale en Tier S, A ou B connue de Matchpoint.</p>'}
      </section>
      ${sorted.length ? `<section><h2>Parcours</h2><ol class="rows">${sorted.slice(0, 50).map((x) => `
        <li>${tierBadge(x.t)}<span class="grow">${link.comp(x.t.page, x.t.name)} <span class="muted">avec</span> ${link.team(x.team_key, x.team_name)}</span>
          <span class="place">${PLACE(x.placement)}</span><span class="muted nowrap">${fmtDate(x.t.start_date)}</span></li>`).join('')}</ol></section>` : ''}
      <p class="source">Statistiques détaillées par match (K/D, ACS, agents joués) : bientôt disponibles.</p>`;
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
    document.title = 'Matchpoint · E-sport Valorant : matchs, compétitions, équipes, joueurs';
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
