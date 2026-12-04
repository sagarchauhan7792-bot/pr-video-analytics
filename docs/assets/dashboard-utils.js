(function (global) {
  'use strict';
  const hosts = ['facebook.com', 'fb.watch', 'instagram.com', 'youtube.com', 'youtu.be', 'drive.google.com'];
  const text = value => typeof value === 'string' ? value : '';
  function url(value) {
    try {
      const u = new URL(value);
      if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return '';
      return hosts.some(h => u.hostname === h || u.hostname.endsWith('.' + h)) ? u.href : '';
    } catch (e) { return ''; }
  }
  function thumbnail(value) { return /^thumbs\/VID-\d+(?:-r\d+)?\.jpg$/.test(value || '') ? value : ''; }
  function records(rows) {
    if (!Array.isArray(rows)) throw new Error('Invalid video response');
    return rows.filter(v => v && typeof v === 'object' && typeof v.video === 'string').map(v => {
      const out = Object.assign(Object.create(null), v);
      ['video', 'source', 'channel', 'account', 'payee', 'platform', 'title', 'status', 'last_error', 'sheet_row'].forEach(k => { out[k] = text(v[k]); });
      ['url', 'post_url', 'page', 'sheet_link'].forEach(k => { out[k] = url(v[k]); });
      out.thumb = thumbnail(v.thumb);
      out.published = /^\d{4}-\d{2}-\d{2}$/.test(v.published || '') ? v.published : null;
      ['views', 'likes', 'comments', 'shares', 'cost', 'promised', 'committed', 'tries',
        ...['d2', 'd7', 'd30'].flatMap(l => ['views', 'likes', 'comments', 'shares'].map(k => l + '_' + k))].forEach(k => {
        out[k] = typeof v[k] === 'number' && Number.isFinite(v[k]) && v[k] >= 0 ? v[k] : null;
      });
      return out;
    });
  }
  const sum = (a, f) => a.reduce((n, x) => n + (f(x) || 0), 0);
  const median = a => { if (!a.length) return null; const s = a.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2; };
  function stats(list) {
    const got = list.filter(v => v.views != null), views = sum(got, v => v.views);
    const paid = list.filter(v => v.cost != null), pv = paid.filter(v => v.views != null), pViews = sum(pv, v => v.views);
    const months = new Map();
    list.forEach(v => { if (v.committed != null) { const key = v.source + '|' + (v.published || '').slice(0, 7) + '|' + v.payee; if (!months.has(key)) months.set(key, {c:v.committed, p:v.promised || 0}); } });
    const ms = [...months.values()];
    return {n:list.length, got:got.length, views, avg:got.length ? views / got.length : null, med:median(got.map(v => v.views)),
      eng:views ? sum(got, v => (v.likes || 0) + (v.comments || 0) + (v.shares || 0)) / views : null,
      hit1k:got.length ? got.filter(v => v.views >= 1000).length / got.length : null,
      spent:paid.length ? sum(paid, v => v.cost) : null, rate:paid.length ? sum(paid, v => v.cost) / paid.length : null,
      cpk:pViews ? sum(pv, v => v.cost) / pViews * 1000 : null, paidViews:pv.length,
      committed:ms.length ? sum(ms, x => x.c) : null, promised:ms.length ? sum(ms, x => x.p) : null,
      perVideo:paid.length > 0 && !ms.length, best:got.slice().sort((a,b) => b.views - a.views)[0] || null,
      pages:[...new Set(list.map(v => v.page).filter(Boolean))], plats:[...new Set(list.map(v => v.platform))],
      last:list.map(v => v.published).filter(Boolean).sort().pop()};
  }
  function csvCell(value) {
    let s = value == null ? '' : String(value);
    if (/^[\s\u0000\ufeff]*[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function freshness(rows, now = Date.now()) {
    const dates = rows.map(v => v.alltime_at).filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && Date.parse(d) <= now);
    const latest = dates.sort().pop();
    if (!latest) return {level:'unknown', text:'Count freshness unavailable'};
    const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(now));
    const days = Math.max(0, Math.floor((Date.parse(today) - Date.parse(latest)) / 86400000));
    const date = new Date(latest + 'T00:00:00Z').toLocaleDateString('en-IN', {timeZone:'Asia/Kolkata', day:'numeric', month:'short', year:'numeric'});
    return {level:days <= 1 ? 'fresh' : days <= 3 ? 'aging' : 'stale', text:'Latest counts: ' + date + ' (' + days + ' days ago)'};
  }
  function showFreshness(rows) {
    const status = freshness(rows);
    let badge = document.getElementById('pvFreshness');
    if (!badge) {
      badge = document.createElement('p'); badge.id = 'pvFreshness'; badge.setAttribute('role', 'status');
      badge.style.cssText = 'padding:10px 24px;margin:0;font:500 14px/1.5 system-ui';
      document.body.prepend(badge);
    }
    badge.textContent = status.text; badge.dataset.health = status.level;
    badge.style.color = {fresh:'#137A4B', aging:'#805300', stale:'#a32c31', unknown:'#5F6480'}[status.level];
    badge.title = 'Newest available count, not a guarantee that every video was refreshed. Counts follow milestone and weekly schedules.';
    const footer = document.getElementById('admFoot');
    if (footer) footer.textContent = status.text + '. Public counts as shown on each platform.';
  }
  global.PV = Object.freeze({url, thumbnail, records, stats, csvCell, freshness, showFreshness});
})(window);
