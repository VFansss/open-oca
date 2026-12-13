// The monitor's page (ADR-0013 decision 5): one HTML file with no data in it. It asks for the
// token once (kept in this browser), then reads /monitor/api/*. Tabs: Live, Today, 7 days,
// 30 days; under them the last events. Plain HTML, CSS and script, no dependencies.

export const MONITOR_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Open Oca · server monitor</title>
<style>
:root { color-scheme: light dark; --ink: #2b2733; --muted: #6d6878; --line: #d9d3c4; --bg: #fbf8f1; --card: #fff; --accent: #d9667a; --ok: #3f9b6b; --warn: #d08a1c; --bad: #b23a48; }
@media (prefers-color-scheme: dark) { :root { --ink: #ece8f2; --muted: #a49fb0; --line: #3b3746; --bg: #1c1a22; --card: #26232e; } }
* { box-sizing: border-box; } body { margin: 0; font: 15px/1.4 system-ui, sans-serif; color: var(--ink); background: var(--bg); }
main { max-width: 1000px; margin: 0 auto; padding: 16px; } h1 { font-size: 20px; margin: 0 0 12px; }
nav { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; } nav button, form button { font: inherit; padding: 6px 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
nav button[aria-selected="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; } .card b { display: block; font-size: 24px; } .card span { color: var(--muted); font-size: 13px; }
.meter { height: 10px; border-radius: 5px; background: var(--line); overflow: hidden; margin-top: 6px; } .meter i { display: block; height: 100%; background: var(--ok); }
.chart { display: flex; align-items: flex-end; gap: 2px; height: 120px; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 8px; margin-bottom: 12px; }
.chart i { flex: 1; background: var(--accent); border-radius: 3px 3px 0 0; min-height: 1px; }
table { width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; margin-bottom: 12px; }
td, th { text-align: left; padding: 5px 10px; border-bottom: 1px solid var(--line); font-size: 14px; } th { color: var(--muted); font-weight: 600; } td.n { text-align: right; font-variant-numeric: tabular-nums; }
.muted { color: var(--muted); } .bad { color: var(--bad); } form { display: flex; gap: 8px; margin: 40px 0; } form input { flex: 1; font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
</style></head><body><main>
<h1>Open Oca · server monitor</h1>
<form id="login" hidden><input id="token" type="password" placeholder="Monitor token" autocomplete="current-password"><button>Open</button></form>
<div id="app" hidden>
<nav><button data-tab="live">Live</button><button data-tab="day">Today</button><button data-tab="7d">7 days</button><button data-tab="30d">30 days</button><button id="logout">Forget token</button></nav>
<section id="view"></section>
<h2 style="font-size:16px">Last events</h2><table id="events"></table>
<p class="muted" id="stamp"></p>
</div>
<script>
const KEY = 'oca-monitor-token';
let tab = 'live', timer = null;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = n => (n || 0).toLocaleString('en');
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' kB';
async function api(path) {
  const r = await fetch('/monitor/api/' + path, { headers: { Authorization: 'Bearer ' + localStorage.getItem(KEY) } });
  if (r.status === 401) { localStorage.removeItem(KEY); start(); throw new Error('token'); }
  return r.json();
}
const card = (label, value, extra = '') => '<div class="card"><b>' + value + '</b><span>' + label + '</span>' + extra + '</div>';
function meter(used, soft, limit) {
  const p = Math.min(100, used / limit * 100), color = used >= soft ? 'var(--bad)' : p > 50 ? 'var(--warn)' : 'var(--ok)';
  return '<div class="meter"><i style="width:' + p + '%;background:' + color + '"></i></div>';
}
function renderLive(l) {
  const share = l.guests ? Math.round(l.direct / l.guests * 100) + '%' : '—';
  return '<div class="cards">' + card('rooms open', num(l.rooms)) + card('guests connected', num(l.guests)) + card('direct now', num(l.direct) + ' <small class="muted">(' + share + ')</small>')
    + card('relay now', num(l.relay)) + card('requests today · ' + Math.round(l.requestsToday / l.providerLimit * 100) + '% of ' + num(l.providerLimit) + ' · new rooms stop at ' + num(l.softLimit), num(l.requestsToday), meter(l.requestsToday, l.softLimit, l.providerLimit)) + '</div>';
}
function renderSummary(s) {
  const t = s.totals, paths = (t.path_direct || 0) + (t.path_relay || 0);
  const rows = Object.keys(t).sort().map(k => '<tr><td>' + esc(k) + '</td><td class="n">' + (k === 'bytes' ? kb(t[k]) : num(t[k])) + '</td></tr>').join('');
  const max = Math.max(1, ...s.series.map(b => b.totals.requests || 0));
  const bars = s.series.map(b => '<i title="' + new Date(b.at).toISOString().slice(0, s.range === 'day' ? 16 : 10).replace('T', ' ') + ' · ' + num(b.totals.requests) + ' requests" style="height:' + ((b.totals.requests || 0) / max * 100) + '%"></i>').join('');
  return '<div class="cards">' + card('rooms opened', num(t.room_open)) + card('guests joined', num(t.guest_join)) + card('matches started', num(t.match_start))
    + card('matches finished', num(t.match_end)) + card('late joins', num(t.late_join)) + card('links direct', paths ? Math.round((t.path_direct || 0) / paths * 100) + '%' : '—')
    + card('fell back to relay', num(t.path_fallback)) + card('frames relayed', num(t.relayed)) + card('relayed', kb(t.bytes || 0)) + card('requests', num(t.requests))
    + card('limits hit', '<span class="' + (t.limit ? 'bad' : '') + '">' + num(t.limit) + '</span>') + card('errors', '<span class="' + (t.error ? 'bad' : '') + '">' + num(t.error) + '</span>') + '</div>'
    + '<p class="muted">Requests per ' + (s.range === 'day' ? 'hour (UTC)' : 'day (UTC)') + '</p><div class="chart">' + bars + '</div>'
    + '<table><tr><th>Counter</th><th class="n">Total</th></tr>' + rows + '</table>';
}
async function refresh() {
  try {
    const view = tab === 'live' ? renderLive(await api('live')) : renderSummary(await api('summary?range=' + tab));
    $('view').innerHTML = view;
    const ev = await api('events?n=50');
    $('events').innerHTML = '<tr><th>When (UTC)</th><th>What</th><th>Detail</th></tr>' + ev.map(e => '<tr><td>' + new Date(e.at).toISOString().replace('T', ' ').slice(0, 19) + '</td><td>' + esc(e.kind) + '</td><td>' + esc(e.detail || '') + '</td></tr>').join('');
    $('stamp').textContent = 'Updated ' + new Date().toLocaleTimeString() + (tab === 'live' ? ' · every 10 s' : '');
  } catch (e) { $('stamp').textContent = 'Could not read the monitor: ' + e.message; }
}
function show(next) {
  tab = next;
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
start();
</script></main></body></html>`;
