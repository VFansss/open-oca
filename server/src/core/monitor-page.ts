// The monitor's page (ADR-0013 decision 5): one HTML file with no data in it. It asks for the
// token once (kept in this browser), then reads /monitor/api/*. Tabs: Live, Rooms, Challenges
// (ADR-0015 decision 16: everything the server keeps), Today, 7 days, 30 days; under them the
// last events. A room, a challenge and a ghost can be taken away, with a second press (decision 17). Plain HTML, CSS and script, no dependencies. The script is a file of its own
// (`/monitor/app.js`), so the page's policy can refuse any script written inside it.

export const MONITOR_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Open Oca · server monitor</title>
<style>
:root { color-scheme: light dark; --ink: #2b2733; --muted: #6d6878; --line: #d9d3c4; --bg: #fbf8f1; --card: #fff; --accent: #d9667a; --ok: #3f9b6b; --warn: #d08a1c; --bad: #b23a48; }
@media (prefers-color-scheme: dark) { :root { --ink: #ece8f2; --muted: #a49fb0; --line: #3b3746; --bg: #1c1a22; --card: #26232e; } }
* { box-sizing: border-box; } [hidden] { display: none !important; } body { margin: 0; font: 15px/1.4 system-ui, sans-serif; color: var(--ink); background: var(--bg); }
main { max-width: 1240px; margin: 0 auto; padding: 16px; } h1 { font-size: 20px; margin: 0 0 12px; }
nav { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; } nav button, form button { font: inherit; padding: 6px 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
nav button[aria-selected="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; } .card b { display: block; font-size: 24px; overflow-wrap: anywhere; } .card b.text { font-size: 16px; line-height: 1.5; } .when { white-space: nowrap; } .card span { color: var(--muted); font-size: 13px; }
.meter { height: 10px; border-radius: 5px; background: var(--line); overflow: hidden; margin-top: 6px; } .meter i { display: block; height: 100%; background: var(--ok); }
.chart { display: flex; align-items: flex-end; gap: 2px; height: 120px; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 8px; margin-bottom: 12px; }
.chart i { flex: 1; background: var(--accent); border-radius: 3px 3px 0 0; min-height: 1px; }
table { width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; margin-bottom: 12px; }
td, th { text-align: left; padding: 5px 10px; border-bottom: 1px solid var(--line); font-size: 14px; } th { color: var(--muted); font-weight: 600; } td.n { text-align: right; font-variant-numeric: tabular-nums; }
.scroll { overflow-x: auto; } tr[data-ghost] { cursor: pointer; } tr[data-ghost]:hover td { background: var(--bg); } a { color: var(--accent); }
.chips { display: flex; flex-wrap: wrap; gap: 4px; } .chips span { border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; font-size: 12px; font-variant-numeric: tabular-nums; } .chips .yes { border-color: var(--ok); } .chips .no { border-color: var(--bad); }
.del { font: inherit; font-size: 13px; padding: 4px 12px; min-height: 32px; white-space: nowrap; border-radius: 999px; border: 1px solid var(--bad); background: none; color: var(--bad); cursor: pointer; } .del.sure { background: var(--bad); color: #fff; } .del:disabled { opacity: .5; } td .del { display: block; margin-top: 4px; }
.vis { font: inherit; font-size: 13px; padding: 4px 12px; min-height: 32px; white-space: nowrap; border-radius: 999px; border: 1px solid var(--line); background: none; color: var(--ink); cursor: pointer; display: block; margin-top: 4px; } .vis:disabled { opacity: .5; }
.bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 0; }
.muted { color: var(--muted); } .bad { color: var(--bad); } form { display: flex; gap: 8px; margin: 40px 0; } form input { flex: 1; font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
</style></head><body><main>
<h1>Open Oca · server monitor</h1>
<form id="login" hidden><input id="token" type="password" placeholder="Monitor token" autocomplete="current-password"><button>Open</button></form>
<div id="app" hidden>
<nav><button data-tab="live">Live</button><button data-tab="rooms">Rooms</button><button data-tab="ghosts">Challenges</button><button data-tab="day">Today</button><button data-tab="7d">7 days</button><button data-tab="30d">30 days</button><button id="logout">Forget token</button></nav>
<section id="view"></section>
<h2 style="font-size:16px">Last events</h2><table id="events"></table>
<p class="muted" id="stamp"></p>
</div>
<script src="/monitor/app.js"></script></main></body></html>`;

/** The page's script, served as `/monitor/app.js`. Every text from the server passes `esc` before it becomes HTML. */
export const MONITOR_SCRIPT = `const KEY = 'oca-monitor-token';
let tab = 'live', ghost = null, timer = null;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (n || 0).toLocaleString('en');
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' kB';
async function api(path, method = 'GET') {
  const r = await fetch('/monitor/api/' + path, { method, headers: { Authorization: 'Bearer ' + localStorage.getItem(KEY) } });
  if (r.status === 401) { localStorage.removeItem(KEY); start(); throw new Error('token'); }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('the server answered ' + r.status);
  return r.json();
}
/** A button that takes away what is at path; the first press only asks. */
const del = (path, label, sure) => '<button class="del" data-del="' + esc(path) + '" data-label="' + esc(label) + '" data-sure="' + esc(sure) + '">' + esc(label) + '</button>';
/** A button that hides or shows a ghost on the leaderboard. */
const vis = (path, label) => '<button class="vis" data-vis="' + esc(path) + '">' + esc(label) + '</button>';
const text = (label, value) => '<div class="card"><b class="text">' + value + '</b><span>' + label + '</span></div>';
const card = (label, value, extra = '') => '<div class="card"><b>' + value + '</b><span>' + label + '</span>' + extra + '</div>';
function meter(used, soft, limit) {
  const p = Math.min(100, used / limit * 100), color = used >= soft ? 'var(--bad)' : p > 50 ? 'var(--warn)' : 'var(--ok)';
  return '<div class="meter"><i style="width:' + p + '%;background:' + color + '"></i></div>';
}
function renderLive(l) {
  const share = l.guests ? Math.round(l.direct / l.guests * 100) + '%' : '—';
  return '<div class="cards">' + card('rooms open', num(l.rooms)) + card('guests connected', num(l.guests)) + card('direct now', num(l.direct) + ' <small class="muted">(' + share + ')</small>')
    + card('relay now', num(l.relay)) + card('requests today · ' + Math.round(l.requestsToday / l.providerLimit * 100) + '% of ' + num(l.providerLimit) + ' · new rooms stop at ' + num(l.softLimit), num(l.requestsToday), meter(l.requestsToday, l.softLimit, l.providerLimit)) + card('challenges alive', num(l.ghosts)) + card('database', l.storage === null ? '—' : kb(l.storage)) + '</div>';
}
const when = t => '<span class="when">' + new Date(t).toISOString().replace('T', ' ').slice(0, 16) + '</span>';
const secs = ms => (ms / 1000).toFixed(1) + ' s';
const table = (heads, rows, none) => rows.length ? '<div class="scroll"><table><tr>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr>' + rows.join('') + '</table></div>' : '<p class="muted">' + none + '</p>';
const cells = list => list.map(c => '<td>' + c + '</td>').join('');
function renderRooms(rooms) {
  return table(['Code', 'Guests', 'Direct', 'Relay', 'Last report (UTC)', 'Public', 'Host', 'Playing', 'Seats', 'In a match'], rooms.map(r => {
    const l = r.listing;
    return '<tr>' + cells([esc(r.room) + del('rooms/' + r.room, 'Close', 'Close it for everyone?'), num(r.guests), num(r.direct), num(r.relay), when(r.at), l ? 'yes' : 'no'].concat(l ? [esc(l.host), esc(l.title), num(l.players) + ' taken, ' + num(l.free) + ' free', l.inMatch ? 'yes' : 'no'] : ['', '', '', ''])) + '</tr>';
  }), 'No room is open.');
}
/** A setup code, "pack@version:mode:ruleset:theme:p1~fingerprint", in its parts. */
function setupOf(code) { const p = String(code).split(':'); return { pack: p[0] || '', ruleset: p[2] || '', theme: p[3] || '' }; }
function renderGhosts(list) {
  return '<p class="muted">Newest first; choose one to see its ghosts.</p>' + table(['Code', 'By', 'Ruleset', 'Theme', 'Pack', 'Game', 'Questions', 'Started', 'Finished', 'Created (UTC)', 'Expires (UTC)'], list.map(g => {
    const s = setupOf(g.setup);
    return '<tr data-ghost="' + esc(g.code) + '" tabindex="0">' + cells([esc(g.code), esc(g.by), esc(s.ruleset), esc(s.theme), esc(s.pack), esc(g.game), num(g.questions), num(g.started), num(g.finished), when(g.created), when(g.expires)]) + '</tr>';
  }), 'No challenge is alive.');
}
function renderGhost(g) {
  const back = '<a href="#" id="back">← All the challenges</a>';
  if (!g) return '<p>' + back + '</p><p class="muted">This challenge is gone.</p>';
  const s = setupOf(g.setup), place = i => 'ABCD'[i] || '?', sum = list => list.reduce((a, b) => a + b, 0);
  const right = r => r.ok.split('1').length - 1;
  // Not finished last, then more right answers, then less time (GDD 33, G1).
  const runs = g.runs.slice().sort((a, b) => b.done - a.done || right(b) - right(a) || sum(a.ms) - sum(b.ms));
  return '<div class="bar">' + back + del('ghosts/' + g.code, 'Delete the challenge', 'Delete it with all its ghosts?') + '</div><div class="cards">' + card('code', esc(g.code)) + text('ruleset · theme', esc(s.ruleset) + ' · ' + esc(s.theme)) + text('pack', esc(s.pack)) + text('game', esc(g.game))
    + text('created (UTC)', when(g.created)) + text('expires (UTC)', when(g.expires)) + '</div>'
    + table(['Ghost', 'Figure', 'State', 'Right', 'Time declared', 'Time on the server', 'Started (UTC)', 'Answers'], runs.map(r => '<tr>' + cells([
      esc(r.name) + (r.by ? ' <span class="muted">(launched it)</span>' : '') + (r.hidden ? ' <span class="muted">(hidden)</span>' : '')
        + vis('ghosts/' + g.code + '/runs/' + r.id + '/' + (r.hidden ? 'show' : 'hide'), r.hidden ? 'Show' : 'Hide')
        + (r.by ? '' : del('ghosts/' + g.code + '/runs/' + r.id, 'Delete', 'Delete this ghost?')), esc(r.figure), r.done ? 'finished' : 'not finished', r.done ? right(r) + ' of ' + g.questions.length : '',
      r.done ? secs(sum(r.ms)) : '', r.elapsed === null ? '' : secs(r.elapsed), when(r.started),
      '<div class="chips">' + r.ms.map((t, i) => '<span class="' + (r.ok[i] === '1' ? 'yes' : 'no') + '">' + (i + 1) + ' ' + (r.ok[i] === '1' ? '✓' : '✗') + ' ' + (r.moves[i] === '-' ? 'no answer' : place(r.moves[i])) + ' ' + secs(t) + '</span>').join('') + '</div>',
    ]) + '</tr>'), 'No ghost.')
    + table(['#', 'Question', 'Right answer at'], g.questions.map((q, i) => '<tr>' + cells([i + 1, esc(q.id), place(q.order.indexOf(0))]) + '</tr>'), 'No question.')
    + '<p class="muted">Setup ' + esc(g.setup) + ' · questions ' + esc(g.check) + '</p>';
}
function renderSummary(s) {
  const t = s.totals, paths = (t.path_direct || 0) + (t.path_relay || 0);
  const rows = Object.keys(t).sort().map(k => '<tr><td>' + esc(k) + '</td><td class="n">' + (k === 'bytes' ? kb(t[k]) : num(t[k])) + '</td></tr>').join('');
  const max = Math.max(1, ...s.series.map(b => b.totals.requests || 0));
  const bars = s.series.map(b => '<i title="' + new Date(b.at).toISOString().slice(0, s.range === 'day' ? 16 : 10).replace('T', ' ') + ' · ' + num(b.totals.requests) + ' requests" style="height:' + ((b.totals.requests || 0) / max * 100) + '%"></i>').join('');
  return '<div class="cards">' + card('rooms opened', num(t.room_open)) + card('guests joined', num(t.guest_join)) + card('matches started', num(t.match_start))
    + card('matches finished', num(t.match_end)) + card('late joins', num(t.late_join)) + card('links direct', paths ? Math.round((t.path_direct || 0) / paths * 100) + '%' : '—')
    + card('fell back to relay', num(t.path_fallback)) + card('frames relayed', num(t.relayed)) + card('relayed', kb(t.bytes || 0)) + card('requests', num(t.requests))
    + card('challenges created', num(t.ghost_new)) + card('attempts started', num(t.ghost_start)) + card('attempts finished', num(t.ghost_finish)) + card('challenges refused', num(t.ghost_refused))
    + card('limits hit', '<span class="' + (t.limit ? 'bad' : '') + '">' + num(t.limit) + '</span>') + card('errors', '<span class="' + (t.error ? 'bad' : '') + '">' + num(t.error) + '</span>') + '</div>'
    + '<p class="muted">Requests per ' + (s.range === 'day' ? 'hour (UTC)' : 'day (UTC)') + '</p><div class="chart">' + bars + '</div>'
    + '<table><tr><th>Counter</th><th class="n">Total</th></tr>' + rows + '</table>';
}
async function refresh() {
  try {
    const at = tab + ghost;
    const view = tab === 'live' ? renderLive(await api('live')) : tab === 'rooms' ? renderRooms(await api('rooms'))
      : tab === 'ghosts' ? (ghost ? renderGhost(await api('ghosts/' + ghost)) : renderGhosts(await api('ghosts'))) : renderSummary(await api('summary?range=' + tab));
    if (at !== tab + ghost) return; // another tab was chosen while this one loaded
    $('view').innerHTML = view;
    const ev = await api('events?n=50');
    $('events').innerHTML = '<tr><th>When (UTC)</th><th>What</th><th>Detail</th></tr>' + ev.map(e => '<tr><td>' + new Date(e.at).toISOString().replace('T', ' ').slice(0, 19) + '</td><td>' + esc(e.kind) + '</td><td>' + esc(e.detail || '') + '</td></tr>').join('');
    $('stamp').textContent = 'Updated ' + new Date().toLocaleTimeString() + (tab === 'live' ? ' · every 10 s' : '');
  } catch (e) { $('stamp').textContent = 'Could not read the monitor: ' + e.message; }
}
function show(next, code = null) {
  tab = next;
  ghost = code;
  document.querySelectorAll('nav [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  clearInterval(timer);
  refresh();
  if (tab === 'live') timer = setInterval(refresh, 10000);
}
function start() {
  const has = !!localStorage.getItem(KEY);
  $('login').hidden = has; $('app').hidden = !has;
  if (has) show(tab); else clearInterval(timer);
}
$('login').addEventListener('submit', e => { e.preventDefault(); localStorage.setItem(KEY, $('token').value.trim()); start(); });
$('logout').addEventListener('click', () => { localStorage.removeItem(KEY); start(); });
document.querySelectorAll('nav [data-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
function calm() { document.querySelectorAll('.del.sure').forEach(b => { b.classList.remove('sure'); b.textContent = b.dataset.label; }); }
async function take(b) {
  if (!b.classList.contains('sure')) { calm(); b.classList.add('sure'); b.textContent = b.dataset.sure; return; }
  b.disabled = true;
  try {
    await api(b.dataset.del, 'DELETE'); // already gone (404) is as good as deleted
    if (b.dataset.del === 'ghosts/' + ghost) show('ghosts'); else await refresh();
  } catch (e) { b.disabled = false; calm(); $('stamp').textContent = 'Could not delete: ' + e.message; }
}
async function toggleVis(b) {
  b.disabled = true;
  try {
    await api(b.dataset.vis, 'PATCH');
    await refresh();
  } catch (e) { b.disabled = false; $('stamp').textContent = 'Could not update: ' + e.message; }
}
const opened = e => e.target.closest('[data-ghost]');
$('view').addEventListener('click', e => { const b = e.target.closest('[data-del]'), v = e.target.closest('[data-vis]'), row = opened(e); if (b) take(b); else if (v) toggleVis(v); else if (row) show('ghosts', row.dataset.ghost); else if (e.target.id === 'back') { e.preventDefault(); show('ghosts'); } });
$('view').addEventListener('keydown', e => { const row = opened(e); if (row && e.key === 'Enter') show('ghosts', row.dataset.ghost); });
start();
`;
