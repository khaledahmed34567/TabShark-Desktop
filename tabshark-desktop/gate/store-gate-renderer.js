'use strict';
(() => {
  const api = window.storeGate;
  const el = id => document.getElementById(id);
  const store = el('store'), retry = el('retry'), exit = el('exit');
  const q = new URLSearchParams(location.search);
  const param = q.get('lang');
  /* the app defaults to dark, so the screen does too unless the user chose light */
  document.documentElement.setAttribute('data-theme', q.get('theme') === 'light' ? 'light' : 'dark');
  const lang = param === 'ar' || param === 'en' ? param : '';
  const T = {
    ar: {
      checking: ['جارٍ التحقق من التحديثات', 'نتأكد من متجر Microsoft قبل فتح TabShark.'],
      update_available: ['يرجى تحديث التطبيق', 'يتوفر إصدار أحدث من TabShark. يجب تحديث التطبيق قبل متابعة استخدامه.'],
      error: ['تعذّر التحقق من التحديث', 'تأكد من اتصالك بالإنترنت وأن متجر Microsoft يعمل، ثم أعد المحاولة. لن يفتح التطبيق قبل التحقق.'],
      openError: 'تعذّر فتح متجر Microsoft. افتحه من قائمة ابدأ ثم حدّث TabShark من المكتبة.',
      update: 'تحديث التطبيق', retry: 'إعادة الفحص', exit: 'خروج', dir: 'rtl'
    },
    en: {
      checking: ['Checking for updates', 'Confirming with Microsoft Store before opening TabShark.'],
      update_available: ['Please update the app', 'A newer version of TabShark is available. You must update before you can keep using it.'],
      error: ['Could not check for updates', 'Check your internet connection and that Microsoft Store works, then try again. The app stays closed until the check succeeds.'],
      openError: 'Could not open Microsoft Store. Open it from Start and update TabShark from Library.',
      update: 'Update now', retry: 'Check again', exit: 'Exit', dir: 'ltr'
    }
  };
  let last = null, openError = false;
  /* no saved language yet: show Arabic and English together */
  const primary = lang || 'ar';
  function render(state) {
    if (!state) return;
    last = state;
    const busy = state.status === 'checking';
    store.disabled = retry.disabled = busy;
    const key = state.status === 'update_available' || state.status === 'error' ? state.status : 'checking';
    const t = T[primary];
    document.documentElement.lang = primary;
    document.documentElement.dir = t.dir;
    el('symbol').textContent = busy ? '\u21BB' : key === 'update_available' ? '\u2191' : '!';
    el('heading').textContent = t[key][0];
    el('message').textContent = openError ? t.openError : t[key][1];
    store.textContent = t.update; retry.textContent = t.retry; exit.textContent = t.exit;
    document.title = 'TabShark';
    if (!lang) {
      const e = T.en;
      el('second').textContent = openError ? e.openError : e[key][0] + '. ' + e[key][1];
    } else el('second').textContent = '';
    el('detail').textContent = state.code || '';
  }
  store.addEventListener('click', () => api.openStore());
  retry.addEventListener('click', () => { openError = false; api.retry(); });
  exit.addEventListener('click', () => api.exit());
  api.onState(render);
  api.onOpenError(() => { openError = true; if (last) render(last); });
  api.state().then(render).catch(() => render({ status: 'error', code: 'gate_connection_error' }));
})();
