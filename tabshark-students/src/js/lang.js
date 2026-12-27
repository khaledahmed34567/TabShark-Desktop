/* The language, before anything else draws. The analyzer's frame reads the same keys. */
(function () {
  var l = 'ar'; try { l = localStorage.getItem('tabshark.lang') || (/^ar/i.test(navigator.language) ? 'ar' : 'en'); } catch (e) { }
  l = l === 'ar' ? 'ar' : 'en';
  try { localStorage.setItem('tabshark.lang', l); localStorage.setItem('ts.lang', l); localStorage.setItem('tabshark.theme', 'light'); localStorage.setItem('ts.theme', 'light'); } catch (e) { }
  document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  if (l === 'ar') document.documentElement.classList.add('ar');
  if (window.tabshark) window.tabshark.setLanguage(l);
})();
