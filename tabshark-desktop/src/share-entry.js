'use strict';
  /* Clear entry point: Toolbox > Session and notes > Share analytics by email. */
  (function () {
    var TB = window.TabSharkToolbox; if (!TB || !window.TabSharkShareSummary) return;
    TB.addAR({ 'Share analytics by email': 'مشاركة التحليلات بالبريد', 'Share with people you choose. Each person needs your approval before they can see anything.': 'شارك مع من تختاره. كل شخص يحتاج موافقتك قبل أن يرى أي شيء.', 'Open sharing': 'فتح المشاركة' });
    TB.register({ id: 'sharesum', g: 's', n: 'Share analytics by email', form: [], out: function () {
      if (!window.TabSharkInternals || !window.TabSharkInternals.state.packets || !window.TabSharkInternals.state.packets.length) return TB.needCap()();
      return '<p>' + TB.esc(TB.t('Share with people you choose. Each person needs your approval before they can see anything.')) + '</p><p><button class="btn primary" type="button" data-sharesum-open>' + TB.esc(TB.t('Open sharing')) + '</button></p>';
    } });
    /* A visible toolbar button next to Findings and the security report, shown once a capture is open. */
    /* 'Share' is also a column heading in the tools (a share of the traffic), and the Arabic table is shared:
       the last pack to load won and this button read "الحصة". The button carries its own two words. */
    (function wire() {
      var rep = document.getElementById('btn-report'), fi = document.getElementById('fileinfo'); if (!rep || document.getElementById('btn-sharesum')) return;
      var b = document.createElement('button'); b.className = 'btn'; b.id = 'btn-sharesum'; b.type = 'button'; b.hidden = true; b.innerHTML = '<span></span>'; b.setAttribute('data-sharesum-open', '');
      var label = function () { b.firstChild.textContent = document.documentElement.lang === 'ar' ? 'مشاركة' : 'Share'; }; label();
      rep.parentNode.insertBefore(b, document.getElementById('btn-secreport') || document.getElementById('btn-findings') || rep);
      new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
      if (fi) { var sync = function () { b.hidden = fi.hidden; }; sync(); new MutationObserver(sync).observe(fi, { attributes: true, attributeFilter: ['hidden'] }); }
    })();
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-sharesum-open]')) return;
      document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); });
      window.TabSharkShareSummary.open();
    });
  })();
