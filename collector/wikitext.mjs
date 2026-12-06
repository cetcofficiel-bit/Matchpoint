// Petit lecteur de wikitext MediaWiki : modèles {{...}}, liens [[...]], texte brut.

function matchEnd(wt, i) {
  // i pointe sur « {{ » ; renvoie l'index juste après le « }} » correspondant.
  let depth = 0;
  for (let j = i; j < wt.length; ) {
    if (wt.startsWith('{{', j)) { depth++; j += 2; continue; }
    if (wt.startsWith('}}', j)) { depth--; j += 2; if (depth === 0) return j; continue; }
    j++;
  }
  return -1;
}

function splitTop(s) {
  const parts = [];
  let curly = 0, square = 0, last = 0;
  for (let j = 0; j < s.length; j++) {
    if (s.startsWith('{{', j)) { curly++; j++; continue; }
    if (s.startsWith('}}', j)) { curly--; j++; continue; }
    if (s.startsWith('[[', j)) { square++; j++; continue; }
    if (s.startsWith(']]', j)) { square--; j++; continue; }
    if (s[j] === '|' && curly === 0 && square === 0) { parts.push(s.slice(last, j)); last = j + 1; }
  }
  parts.push(s.slice(last));
  return parts;
}

/** Tous les modèles de la page, à toutes les profondeurs : [{name, params, raw}] */
export function templates(wt) {
  wt = stripComments(wt);
  const out = [];
  for (let i = wt.indexOf('{{'); i !== -1; i = wt.indexOf('{{', i + 2)) {
    if (wt.startsWith('{{{', i)) continue;
    const end = matchEnd(wt, i);
    if (end < 0) continue;
    const inner = wt.slice(i + 2, end - 2);
    const [head, ...rest] = splitTop(inner);
    const params = {};
    let pos = 1;
    for (const p of rest) {
      const eq = indexOfTopEquals(p);
      if (eq > 0) params[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
      else params[pos++] = p.trim();
    }
    out.push({ name: head.trim().toLowerCase().replace(/_/g, ' '), params, start: i, end });
  }
  return out;
}

function indexOfTopEquals(p) {
  let curly = 0, square = 0;
  for (let j = 0; j < p.length; j++) {
    if (p.startsWith('{{', j)) { curly++; j++; continue; }
    if (p.startsWith('}}', j)) { curly--; j++; continue; }
    if (p.startsWith('[[', j)) { square++; j++; continue; }
    if (p.startsWith(']]', j)) { square--; j++; continue; }
    if (p[j] === '=' && curly === 0 && square === 0) return j;
  }
  return -1;
}

export const stripComments = (s) => String(s || '').replace(/<!--[\s\S]*?-->/g, '');

/** Retire les modèles (imbriqués compris). */
export function stripTemplates(wt) {
  let out = '', i = 0;
  while (i < wt.length) {
    const k = wt.indexOf('{{', i);
    if (k === -1) { out += wt.slice(i); break; }
    out += wt.slice(i, k);
    const end = matchEnd(wt, k);
    if (end < 0) break;
    i = end;
  }
  return out;
}

/** Valeur de paramètre ou paragraphe → texte lisible. */
export function plain(s) {
  if (s == null) return null;
  let t = stripComments(String(s));
  t = t.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '');
  // quelques modèles utiles avant de retirer les autres
  t = t.replace(/\{\{\s*(?:abbr|tooltip)\s*\|[^|{}]*\|([^{}]*?)\}\}/gi, '$1');
  t = t.replace(/\{\{\s*(?:player|team|teamshort|teampart)\s*\|([^|{}]+)[^{}]*\}\}/gi, '$1');
  t = stripTemplates(t);
  t = t.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');
  t = t.replace(/\[https?:\/\/[^\s\]]+\s([^\]]+)\]/g, '$1').replace(/\[https?:\/\/[^\]]+\]/g, '');
  t = t.replace(/'''?/g, '').replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, '');
  t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return t || null;
}

/** Premier vrai paragraphe d'une des sections indiquées (ou de l'introduction). */
export function description(wt, sections = ['Overview', 'History', 'Biography', 'About']) {
  const clean = stripTemplates(stripComments(wt));
  const blocks = [];
  const lead = clean.split(/^==/m)[0];
  blocks.push(lead);
  for (const s of sections) {
    const m = clean.match(new RegExp(`^==+\\s*${s}\\s*==+\\s*$([\\s\\S]*?)(?=^==[^=]|$(?![\\s\\S]))`, 'mi'));
    if (m) blocks.push(m[1]);
  }
  for (const b of blocks) {
    for (const para of b.split(/\n\s*\n/)) {
      const lines = para.split('\n').filter((l) => !/^\s*(==|\*|#|:|;|\||\{\||!|\[\[(File|Image|Category):)/i.test(l));
      const txt = plain(lines.join(' '));
      if (txt && txt.length >= 80) return txt.length > 900 ? `${txt.slice(0, 880).replace(/\s+\S*$/, '')}…` : txt;
    }
  }
  return null;
}

/** Clé d'identification stable d'une équipe ou d'un joueur. */
export const keyOf = (s) =>
  String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/_/g, ' ').replace(/[^a-z0-9]/g, '') || null;

/** Date Liquipedia (2025-09-12, 2025-09-??, 2025) → AAAA-MM-JJ ou null. */
export function isoDate(s) {
  const t = plain(s);
  if (!t) return null;
  const m = t.match(/(\d{4})-(\d{2}|\?\?)-(\d{2}|\?\?)/);
  if (m) return `${m[1]}-${m[2] === '??' ? '01' : m[2]}-${m[3] === '??' ? '01' : m[3]}`;
  const y = t.match(/^(\d{4})$/);
  return y ? `${y[1]}-01-01` : null;
}

export function money(s) {
  const t = plain(s);
  if (!t) return null;
  const n = Number(t.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}
