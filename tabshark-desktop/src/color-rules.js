/* TabShark coloring rules (web + desktop): colour packet rows by your own rules. Rules: proto:dns, ip:10.0.0.5, port:443, info:login, error. First match wins. Saved on this device. */
(function () {
  'use strict';
  var KEY = 'tabshark.colorrules', COLORS = { red: '239,68,68', orange: '249,115,22', yellow: '234,179,8', green: '34,197,94', teal: '20,184,166', blue: '59,130,246', purple: '168,85,247', pink: '236,72,153' };
  function parseRule(s) {
    s = String(s || '').trim(); if (!s) return null; if (/^error$/i.test(s)) return { kind: 'error', value: '' };
    var m = /^(proto|ip|port|info):\s*(.+)$/i.exec(s); if (!m) return null; var k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'port' && !/^\d{1,5}$/.test(v)) return null; if (!v) return null; return { kind: k, value: k === 'port' ? String(Number(v)) : v };
  }
  function matches(r, p) {
    var m = (p && p.m) || {};
    if (r.kind === 'error') return !!m.error;
    if (r.kind === 'proto') return String(m.proto || '').toLowerCase() === r.value.toLowerCase();
    if (r.kind === 'ip') return [m.ipSrc, m.ipDst, m.src, m.dst].some(function (x) { return x && String(x).toLowerCase() === r.value.toLowerCase(); });
    if (r.kind === 'port') return Number(m.sp) === Number(r.value) || Number(m.dp) === Number(r.value);
    if (r.kind === 'info') return String(m.info || '').toLowerCase().indexOf(r.value.toLowerCase()) >= 0;
    return false;
  }
  function pick(rules, p) { for (var i = 0; i < rules.length; i++) if (COLORS[rules[i].color] && matches(rules[i], p)) return rules[i]; return null; }
  var api = { parseRule: parseRule, matches: matches, pick: pick, COLORS: COLORS };
  window.TabSharkColorRules = api;
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox, vrows = document.getElementById('vrows');
  if (!App || !TB || !vrows) return;
  var rules = []; try { rules = JSON.parse(localStorage.getItem(KEY) || '[]').filter(function (r) { return r && parseRule(label(r)) && COLORS[r.color]; }); } catch (e) { rules = []; }
  function label(r) { return r.kind === 'error' ? 'error' : r.kind + ':' + r.value; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rules)); } catch (e) { /* storage full */ } }
  function paint() {
    var rows = vrows.children, i;
    for (i = 0; i < rows.length; i++) {
      var row = rows[i], v = Number(row.getAttribute('data-v')), p = App.state.packets[App.state.view[v]], r = p && pick(rules, p);
      row.style.boxShadow = r ? 'inset 4px 0 0 rgb(' + COLORS[r.color] + ')' : ''; row.style.background = r ? 'rgba(' + COLORS[r.color] + ',.22)' : ''; if (r) row.setAttribute('data-color', r.color); else row.removeAttribute('data-color');
    }
  }
  new MutationObserver(paint).observe(vrows, { childList: true });
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Coloring rules': 'قواعد التلوين', 'Rule': 'القاعدة', 'Color': 'اللون', 'Add rule': 'أضف قاعدة', 'Delete': 'حذف', 'Move up': 'للأعلى', 'No rules yet.': 'لا توجد قواعد بعد.', 'Rows that match a rule get its color. The first matching rule wins. Examples: proto:dns, ip:192.168.1.10, port:443, info:login, error': 'الصفوف المطابقة لقاعدة تأخذ لونها. أول قاعدة مطابقة هي التي تُطبَّق. أمثلة: proto:dns و ip:192.168.1.10 و port:443 و info:login و error', 'Unknown rule. Use proto:, ip:, port:, info: or error.': 'قاعدة غير معروفة. استخدم proto: أو ip: أو port: أو info: أو error.', 'red': 'أحمر', 'orange': 'برتقالي', 'yellow': 'أصفر', 'green': 'أخضر', 'teal': 'تركوازي', 'blue': 'أزرق', 'purple': 'بنفسجي', 'pink': 'وردي' });
  TB.register({ id: 'colorrules', g: 'v', n: 'Coloring rules', form: [], out: function () {
    var list = rules.length ? '<table class="xtable"><tbody>' + rules.map(function (r, i) { return '<tr><td dir="ltr">' + esc(label(r)) + '</td><td><span data-color="' + r.color + '">' + esc(t(r.color)) + '</span></td><td><button class="btn ghost sm" type="button" data-xcr-up="' + i + '">' + esc(t('Move up')) + '</button> <button class="btn ghost sm" type="button" data-xcr-del="' + i + '">' + esc(t('Delete')) + '</button></td></tr>'; }).join('') + '</tbody></table>' : '<p>' + esc(t('No rules yet.')) + '</p>';
    return '<p>' + esc(t('Rows that match a rule get its color. The first matching rule wins. Examples: proto:dns, ip:192.168.1.10, port:443, info:login, error')) + '</p><div class="xactions"><input id="xcr-rule" type="text" dir="ltr" spellcheck="false" placeholder="proto:dns" aria-label="' + esc(t('Rule')) + '"> <select id="xcr-color" aria-label="' + esc(t('Color')) + '">' + Object.keys(COLORS).map(function (c) { return '<option value="' + c + '">' + esc(t(c)) + '</option>'; }).join('') + '</select> <button class="btn primary" type="button" data-xcr-add="1">' + esc(t('Add rule')) + '</button></div><div id="xcr-msg" class="xmsg err"></div>' + list;
  } });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-xcr-add]'), d = e.target.closest && e.target.closest('[data-xcr-del]'), u = e.target.closest && e.target.closest('[data-xcr-up]');
    if (a) {
      var r = parseRule(document.getElementById('xcr-rule').value), msg = document.getElementById('xcr-msg');
      if (!r) { msg.textContent = t('Unknown rule. Use proto:, ip:, port:, info: or error.'); return; }
      r.color = document.getElementById('xcr-color').value; rules.push(r); save(); paint(); rerender(a);
    }
    if (d) { rules.splice(Number(d.getAttribute('data-xcr-del')), 1); save(); paint(); rerender(d); }
    if (u) { var i = Number(u.getAttribute('data-xcr-up')); if (i > 0) { var x = rules[i]; rules[i] = rules[i - 1]; rules[i - 1] = x; save(); paint(); rerender(u); } }
  });
  function rerender(from) { var out = from.closest('.xtbout'), tool = TB.tools.filter(function (x) { return x.id === 'colorrules'; })[0]; if (out && tool) out.innerHTML = tool.out({}); }
  api.setRules = function (r) { rules = r; save(); paint(); }; api.getRules = function () { return rules.slice(); }; api.paint = paint;
})();
