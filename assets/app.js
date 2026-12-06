(() => {
  const { SUPABASE_URL, SUPABASE_KEY } = window.MP_CONFIG;
  const MAJOR_TIERS = new Set(['s', 'a']);
  const REFRESH_MS = 60_000;

  const state = { live: [], upcoming: [], results: [], lastSync: null, tab: null, loaded: false, error: null };
  const $ = (id) => document.getElementById(id);
  const els = {
    hero: $('hero'), list: $('list'), sync: $('sync'), countLive: $('count-live'),
    major: $('f-major'), league: $('f-league'), team: $('f-team'),
  };

  // ---------- Données ----------
  async function api(path, init) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function load() {
    try {
      const since = new Date(Date.now() - 6 * 3600e3).toISOString();
      const [live, upcoming, results, lastSync] = await Promise.all([
        api('mp_matches?status=eq.live&order=starts_at.asc'),
        api(`mp_matches?status=in.(upcoming,postponed)&starts_at=gte.${since}&order=starts_at.asc&limit=400`),
        api('mp_matches?status=eq.completed&order=starts_at.desc.nullslast&limit=400'),
        api('rpc/mp_last_sync', { method: 'POST', body: '{}' }),
      ]);
      Object.assign(state, { live, upcoming, results, lastSync, loaded: true, error: null });
    } catch (e) {
      state.error = e;
    }
    // Les matchs en direct sont déjà en haut de page : l'onglet par défaut est « À venir ».
    if (!state.tab) state.tab = tabFromHash() || 'upcoming';
    fillLeagues();
    render();
  }

  // ---------- Formatage ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  function dayLabel(date) {
    const today = new Date();
    const diff = Math.round((new Date(date.toDateString()) - new Date(today.toDateString())) / 864e5);
    if (diff === 0) return "Aujourd'hui";
    if (diff === 1) return 'Demain';
    if (diff === -1) return 'Hier';
    const s = dayFmt.format(date);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function relative(date) {
    const mins = Math.round((date - Date.now()) / 60000);
    const abs = Math.abs(mins);
    const txt = abs < 1 ? "moins d'une minute" : abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')}` : `${Math.round(abs / 1440)} j`;
    return mins >= 0 ? `dans ${txt}` : `il y a ${txt}`;
  }

  function teamName(m, n) { return m[`team${n}`] || 'À déterminer'; }

  function logo(m, n, size = 'sm') {
    const src = m[`team${n}_logo`];
    const label = (m[`team${n}_acronym`] || m[`team${n}`] || '?').slice(0, 3);
    // Si le logo manque ou ne charge pas, le sigle de l'équipe s'affiche à la place (CSS).
    return `<span class="logo ${size}" data-l="${esc(label)}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
  }

  function eventLabel(m) {
    return [m.league_name, m.serie_name && m.serie_name !== m.league_name ? m.serie_name : null].filter(Boolean).join(', ');
  }

  // ---------- Filtres ----------
  function applyFilters(rows) {
    const major = els.major.checked;
    const league = els.league.value;
    const q = els.team.value.trim().toLowerCase();
    return rows.filter((m) =>
      (!major || MAJOR_TIERS.has(m.tier)) &&
      (!league || m.league_name === league) &&
      (!q || [m.team1, m.team2, m.team1_acronym, m.team2_acronym].some((t) => t && t.toLowerCase().includes(q))));
  }

  function fillLeagues() {
    const counts = new Map();
    for (const m of [...state.live, ...state.upcoming, ...state.results]) {
      if (m.league_name) counts.set(m.league_name, (counts.get(m.league_name) || 0) + 1);
    }
    const current = els.league.value;
    const opts = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    els.league.innerHTML = '<option value="">Toutes les compétitions</option>' +
      opts.map(([name]) => `<option${name === current ? ' selected' : ''}>${esc(name)}</option>`).join('');
  }

  // ---------- Rendu ----------
  function renderSync() {
    if (state.error) { els.sync.textContent = 'Connexion à la base impossible, nouvel essai dans une minute'; return; }
    els.sync.textContent = state.lastSync ? `Mis à jour ${relative(new Date(state.lastSync))}` : 'En attente de la première synchronisation';
  }

  function scoreboard(m) {
    const live = m.status === 'live';
    return `
      <article class="board${live ? ' is-live' : ''}">
        <p class="board-event">${live ? '<span class="pulse">En direct</span>' : ''}${esc(eventLabel(m))}</p>
        <div class="board-teams">
          <div class="board-team">${logo(m, 1, 'lg')}<span>${esc(teamName(m, 1))}</span></div>
          <div class="board-score">${live || m.status === 'completed'
            ? `<span>${m.score1 ?? 0}</span><span class="sep">:</span><span>${m.score2 ?? 0}</span>`
            : `<span class="vs">${m.starts_at ? timeFmt.format(new Date(m.starts_at)) : 'vs'}</span>`}</div>
          <div class="board-team away">${logo(m, 2, 'lg')}<span>${esc(teamName(m, 2))}</span></div>
        </div>
        <p class="board-meta">${m.best_of ? `BO${m.best_of}` : ''}${!live && m.starts_at ? ` ${relative(new Date(m.starts_at))}` : ''}
          ${m.stream_url ? `<a href="${esc(m.stream_url)}" target="_blank" rel="noopener">Regarder le stream</a>` : ''}</p>
      </article>`;
  }

  function renderHero() {
    const pool = state.live.length ? state.live : state.upcoming.filter((m) => m.status === 'upcoming').slice(0, 1);
    if (!state.loaded) { els.hero.innerHTML = ''; return; }
    if (!pool.length) {
      els.hero.innerHTML = '<p class="hero-empty">Aucun match programmé pour le moment.</p>';
      return;
    }
    const sorted = [...pool].sort((a, b) => MAJOR_TIERS.has(b.tier) - MAJOR_TIERS.has(a.tier)).slice(0, 3);
    const title = state.live.length ? (state.live.length > 1 ? `${state.live.length} matchs en direct` : 'Match en direct') : 'Prochain match';
    els.hero.innerHTML = `<h1 class="hero-title">${title}</h1><div class="boards n${sorted.length}">${sorted.map(scoreboard).join('')}</div>`;
  }

  function row(m) {
    const d = m.starts_at ? new Date(m.starts_at) : null;
    const done = m.status === 'completed';
    const live = m.status === 'live';
    const w1 = done && m.winner === 1, w2 = done && m.winner === 2;
    const center = live || done
      ? `<span class="${w1 ? 'win' : ''}">${m.score1 ?? 0}</span><span class="sep">:</span><span class="${w2 ? 'win' : ''}">${m.score2 ?? 0}</span>`
      : `<span class="bo">${m.best_of ? `BO${m.best_of}` : 'vs'}</span>`;
    const when = live ? '<span class="pulse">Live</span>'
      : m.status === 'postponed' ? '<span class="postponed">Reporté</span>'
      : d ? `<time datetime="${esc(m.starts_at)}">${timeFmt.format(d)}</time>` : '';
    return `
      <li class="match${live ? ' is-live' : ''}${done ? ' is-done' : ''}">
        <div class="when">${when}</div>
        <div class="team home${w2 ? ' lost' : ''}"><span class="name">${esc(teamName(m, 1))}</span>${logo(m, 1)}</div>
        <div class="score">${center}</div>
        <div class="team away${w1 ? ' lost' : ''}">${logo(m, 2)}<span class="name">${esc(teamName(m, 2))}</span></div>
        <div class="event">
          ${m.league_image ? `<img src="${esc(m.league_image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
          <span><strong>${esc(m.league_name || 'Compétition inconnue')}</strong>${m.serie_name || m.tournament_name ? `<br>${esc([m.serie_name, m.tournament_name].filter(Boolean).join(', '))}` : ''}</span>
        </div>
        ${m.stream_url && !done ? `<a class="watch" href="${esc(m.stream_url)}" target="_blank" rel="noopener" aria-label="Regarder ${esc(teamName(m, 1))} contre ${esc(teamName(m, 2))}">Regarder</a>` : '<span></span>'}
      </li>`;
  }

  function renderList() {
    if (!state.loaded) {
      els.list.innerHTML = state.error ? '<p class="empty">Les matchs n\'ont pas pu être chargés. La page réessaie toute seule dans une minute.</p>' : '<p class="empty">Chargement des matchs…</p>';
      return;
    }
    const source = state.tab === 'live' ? state.live : state.tab === 'results' ? state.results : state.upcoming;
    const rows = applyFilters(source);
    if (!rows.length) {
      const filtered = source.length > 0;
      const msg = filtered ? 'Aucun match ne correspond à ces filtres.'
        : state.tab === 'live' ? `Aucun match en direct pour le moment.${state.upcoming[0]?.starts_at ? ` Le prochain commence ${relative(new Date(state.upcoming[0].starts_at))}.` : ''}`
        : state.tab === 'results' ? 'Aucun résultat pour le moment.'
        : 'Aucun match programmé pour le moment.';
      els.list.innerHTML = `<p class="empty">${esc(msg)}${filtered ? ' <button type="button" id="reset">Effacer les filtres</button>' : ''}</p>`;
      $('reset')?.addEventListener('click', () => { els.major.checked = false; els.league.value = ''; els.team.value = ''; render(); });
      return;
    }
    const groups = [];
    for (const m of rows) {
      const d = m.starts_at ? new Date(m.starts_at) : null;
      const key = d ? dayKey(d) : 'tbd';
      let g = groups[groups.length - 1];
      if (!g || g.key !== key) groups.push((g = { key, label: d ? dayLabel(d) : 'Date à confirmer', rows: [] }));
      g.rows.push(m);
    }
    els.list.innerHTML = groups.map((g) => `
      <section class="day">
        <h2>${esc(g.label)}</h2>
        <ol class="matches">${g.rows.map(row).join('')}</ol>
      </section>`).join('');
  }

  function render() {
    document.querySelectorAll('.tabs a').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === state.tab ? 'page' : 'false'));
    els.countLive.textContent = state.live.length ? state.live.length : '';
    renderSync();
    renderHero();
    renderList();
  }

  // ---------- Événements ----------
  const tabFromHash = () => ({ '#live': 'live', '#upcoming': 'upcoming', '#results': 'results' }[location.hash] || null);
  window.addEventListener('hashchange', () => { state.tab = tabFromHash() || 'upcoming'; render(); });
  els.major.addEventListener('change', render);
  els.league.addEventListener('change', render);
  els.team.addEventListener('input', render);

  load();
  setInterval(load, REFRESH_MS);
})();
