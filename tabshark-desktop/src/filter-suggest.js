/* TabShark display-filter autocomplete (web + desktop). Suggests field names, protocols and operators while typing in the filter box. */
(function () {
  'use strict';
  var FIELDS = ['frame.len', 'frame.cap_len', 'frame.number', 'frame.marked', 'frame.time_relative', 'eth.src', 'eth.dst', 'eth.addr', 'ip.src', 'ip.dst', 'ip.addr', 'ip.ttl', 'ipv6.src', 'ipv6.dst', 'ipv6.addr',
    'tcp.srcport', 'tcp.dstport', 'tcp.port', 'udp.srcport', 'udp.dstport', 'udp.port', 'port', 'srcport', 'dstport', 'tcp.len', 'tcp.seq', 'tcp.ack', 'tcp.window_size', 'tcp.flags.fin', 'tcp.flags.syn', 'tcp.flags.rst',
    'tcp.flags.psh', 'tcp.flags.ack', 'tcp.flags.urg', 'tcp.analysis.retransmission', 'dns.qry.name', 'http.request.method', 'http.host', 'http.response.code', 'tls.handshake.extensions_server_name'];
  var PROTOS = ['tcp', 'udp', 'dns', 'http', 'tls', 'arp', 'icmp', 'error'];
  var OPS = ['==', '!=', '>', '<', '>=', '<=', 'contains'];
  var VALUES = { 'http.request.method': ['"GET"', '"POST"', '"PUT"', '"DELETE"', '"HEAD"'], 'http.response.code': ['200', '301', '404', '500'], 'tcp.port': ['80', '443', '22', '53'], port: ['80', '443', '22', '53'], 'ip.ttl': ['64', '128', '255'] };
  var LOGIC = ['&&', '||'];
  /* returns { start, end, items } for the token ending at the caret */
  function suggest(text, caret) {
    text = String(text || ''); caret = caret === undefined ? text.length : caret;
    var left = text.slice(0, caret), m = /([A-Za-z0-9_.]+|[!<>=]+)?$/.exec(left), tok = m[1] || '', start = caret - tok.length;
    var before = left.slice(0, start), toks = before.match(/(&&|\|\||==|!=|>=|<=|[()!<>]|"[^"]*"|[^\s()!<>=&|"]+)/g) || [], prev = toks.length ? toks[toks.length - 1] : '', lp = prev.toLowerCase();
    var low = tok.toLowerCase(), items = [], isLogic = /^(&&|\|\||and|or|!|not|\()$/.test(lp);
    if (/^"/.test(tok) || (left.split('"').length % 2 === 0)) return { start: start, end: caret, items: [] };
    if (OPS.indexOf(lp) >= 0) {
      var pp = toks.length > 1 ? toks[toks.length - 2].toLowerCase() : '';
      items = (VALUES[pp] || []).filter(function (v) { return v.toLowerCase().indexOf(low) === 0; });
    } else if (FIELDS.indexOf(lp) >= 0) {
      items = OPS.filter(function (o) { return o.indexOf(low) === 0; });
    } else if (prev && !isLogic) {
      items = tok ? [] : LOGIC.slice();
    } else if (low) {
      items = PROTOS.concat(FIELDS).filter(function (f) { return f.indexOf(low) === 0 && f !== low; });
      if (!items.length) items = FIELDS.filter(function (f) { return f.indexOf(low) > 0; });
    } else {
      items = PROTOS.concat(['ip.addr', 'tcp.port', 'frame.len', 'dns.qry.name', 'http.host']);
    }
    return { start: start, end: caret, items: items.slice(0, 8) };
  }
  function apply(text, s, item) {
    var add = (OPS.indexOf(item) >= 0 || LOGIC.indexOf(item) >= 0 || FIELDS.indexOf(item) >= 0) ? ' ' : (PROTOS.indexOf(item) >= 0 ? ' ' : '');
    var next = text.slice(0, s.start) + item + add + text.slice(s.end);
    return { text: next, caret: s.start + item.length + add.length };
  }
  window.TabSharkFilterSuggest = { suggest: suggest, apply: apply, FIELDS: FIELDS };
  var input = document.getElementById('filter');
  if (!input) return;
  var box = document.createElement('div'); box.setAttribute('role', 'listbox'); box.setAttribute('dir', 'ltr'); box.id = 'filter-suggest';
  var st = box.style; st.position = 'absolute'; st.zIndex = '60'; st.display = 'none'; st.minWidth = '220px'; st.maxHeight = '260px'; st.overflowY = 'auto'; st.background = 'var(--panel, #2f2c45)'; st.border = '1px solid var(--border, #4a4668)'; st.borderRadius = '8px'; st.padding = '4px'; st.boxShadow = '0 8px 24px rgba(0,0,0,.4)'; st.font = '13px ui-monospace, Menlo, Consolas, monospace'; st.color = 'var(--text, #eee)';
  document.body.appendChild(box);
  var cur = null, active = 0, items = [];
  function close() { box.style.display = 'none'; items = []; }
  function render() {
    box.textContent = '';
    items.forEach(function (it, i) { var d = document.createElement('div'); d.setAttribute('role', 'option'); d.textContent = it; d.dataset.i = i; d.style.padding = '5px 9px'; d.style.borderRadius = '6px'; d.style.cursor = 'pointer'; if (i === active) { d.style.background = '#2563EB'; d.style.color = '#fff'; } box.appendChild(d); });
    var r = input.getBoundingClientRect(); box.style.left = (r.left + window.scrollX) + 'px'; box.style.top = (r.bottom + window.scrollY + 2) + 'px'; box.style.display = items.length ? 'block' : 'none';
  }
  function update() { cur = suggest(input.value, input.selectionStart); items = cur.items; active = 0; render(); }
  function accept(i) { var r = apply(input.value, cur, items[i]); input.value = r.text; input.setSelectionRange(r.caret, r.caret); close(); input.dispatchEvent(new Event('input', { bubbles: true })); update(); input.focus(); }
  input.addEventListener('input', update);
  input.addEventListener('focus', function () { if (!input.value) update(); });
  input.addEventListener('blur', function () { setTimeout(close, 150); });
  input.addEventListener('keydown', function (e) {
    if (box.style.display === 'none' || !items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active + items.length - 1) % items.length; render(); }
    else if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); accept(active); }
    else if (e.key === 'Escape') { close(); }
  }, true);
  box.addEventListener('mousedown', function (e) { var d = e.target.closest('[data-i]'); if (d) { e.preventDefault(); accept(Number(d.dataset.i)); } });
})();
