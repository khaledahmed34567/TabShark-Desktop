'use strict';
  /* Clear entry point: Toolbox > Session and notes > Share analytics by email. */
  (function () {
    var TB = window.TabSharkToolbox; if (!TB || !window.TabSharkShareSummary) return;
    TB.addAR({ 'Share analytics by email': 'مشاركة التحليلات بالبريد', 'Share with people you choose. Each person needs your approval before they can see anything.': 'شارك مع من تختاره. كل شخص يحتاج موافقتك قبل أن يرى أي شيء.', 'Open sharing': 'فتح المشاركة' });
    TB.register({ id: 'sharesum', g: 's', n: 'Share analytics by email', form: [], out: function () {
      if (!window.TabSharkInternals || !window.TabSharkInternals.state.packets || !window.TabSharkInternals.state.packets.length) return TB.needCap()();
      return '<p>' + TB.esc(TB.t('Share with people you choose. Each person needs your approval before they can see anything.')) + '</p><p><button class="btn primary" type="button" data-sharesum-open>' + TB.esc(TB.t('Open sharing')) + '</button></p>';
    } });
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-sharesum-open]')) return;
      document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); });
      window.TabSharkShareSummary.open();
    });
  })();
