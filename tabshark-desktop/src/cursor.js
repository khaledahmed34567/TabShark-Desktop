/* TabShark's pointer: a shark seen from above, its nose is the point. One file for every TabShark site.
   It works only where there is a mouse. Precise pointers (resize, grab, crosshair, zoom) stay as the page set them. */
(function () {
  "use strict";
  if (window.__tsCursor || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  window.__tsCursor = 1;
  var d = document, still = matchMedia("(prefers-reduced-motion: reduce)");
  var BODY = "M0 0C2.4 2.3 3.7 5.4 3.9 8.7C5.6 10.6 8.8 13.2 10.9 16.4C11.4 17.3 10.8 17.9 9.9 17.5C7.8 16.6 5.6 16 3.5 16C3.3 19.2 2.4 21.9 1.3 24C3.3 25.2 5.2 27 5.9 29.4C4 28.6 1.8 28.1 0 27.2C-1.8 28.1-4 28.6-5.9 29.4C-5.2 27-3.3 25.2-1.3 24C-2.4 21.9-3.3 19.2-3.5 16C-5.6 16-7.8 16.6-9.9 17.5C-10.8 17.9-11.4 17.3-10.9 16.4C-8.8 13.2-5.6 10.6-3.9 8.7C-3.7 5.4-2.4 2.3 0 0Z";
  function shark(fill, back, extra) {
    return '<g transform="translate(3 2.6) rotate(-32) scale(.95)"><path d="' + BODY + '" fill="' + fill + '" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="' + BODY + '" fill="' + fill + '"/>' +
      '<path d="M0 8.6C1.5 11.4 1.3 15 0 18.4C-1.3 15-1.5 11.4 0 8.6Z" fill="' + back + '"/><path d="M2.5 9.4L3.1 11.6M-2.5 9.4L-3.1 11.6" stroke="' + back + '" stroke-width=".9" stroke-linecap="round"/></g>' + (extra || "");
  }
  function uri(inner, x, y, back) { return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' + inner + "</svg>") + '") ' + x + " " + y + ", " + back; }
  var bub = '<g fill="#FFC04D" stroke="#fff" stroke-width="1.2"><circle cx="24.6" cy="8.6" r="2.7"/><circle cx="29" cy="14.4" r="1.7"/></g>';
  var C = {
    "default": uri(shark("#14213F", "#5FA0FF"), 3, 3, "default"),
    pointer: uri(shark("#2563EB", "#CFE1FF", bub), 3, 3, "pointer"),
    text: uri('<g fill="none" stroke-linecap="round"><path id="b" d="M11.4 5.4C13.4 5.2 15.4 5.8 16 7.6C16.6 5.8 18.6 5.2 20.6 5.4M16 7.6V24.4M11.4 26.6C13.4 26.8 15.4 26.2 16 24.4C16.6 26.2 18.6 26.8 20.6 26.6" stroke="#fff" stroke-width="4.4"/><path d="M11.4 5.4C13.4 5.2 15.4 5.8 16 7.6C16.6 5.8 18.6 5.2 20.6 5.4M16 7.6V24.4M11.4 26.6C13.4 26.8 15.4 26.2 16 24.4C16.6 26.2 18.6 26.8 20.6 26.6" stroke="#2563EB" stroke-width="2"/></g>', 16, 16, "text"),
    "not-allowed": uri(shark("#7A8496", "#C4CBD8", '<path d="M21 7.6C23.4 9.6 26 12.2 28 15" stroke="#fff" stroke-width="5.4" stroke-linecap="round" fill="none"/><path d="M21 7.6C23.4 9.6 26 12.2 28 15" stroke="#DC2626" stroke-width="3" stroke-linecap="round" fill="none"/>'), 3, 3, "not-allowed"),
    progress: uri(shark("#14213F", "#5FA0FF", '<g fill="#5FA0FF" stroke="#fff" stroke-width="1.2"><circle cx="21.8" cy="5.6" r="1.7"/><circle cx="26.2" cy="8.2" r="2.3"/><circle cx="28.4" cy="13.2" r="2.9"/></g>'), 3, 3, "progress")
  };
  C.wait = C.progress.replace(/progress$/, "wait"); C.auto = C["default"];
  var st = d.createElement("style");
  st.textContent = "html{cursor:" + C["default"] + "}" +
    ":where(a[href],button,summary,select,option,label[for],[role=button],[role=tab],[role=link],input[type=button],input[type=submit],input[type=reset],input[type=checkbox],input[type=radio],input[type=file],input[type=color]){cursor:" + C.pointer + "}" +
    ":where(input:not([type]),input[type=text],input[type=email],input[type=password],input[type=search],input[type=url],input[type=tel],input[type=number],textarea,[contenteditable=true]){cursor:" + C.text + "}" +
    ":where(label){cursor:inherit}:where(label:has(input,select)){cursor:" + C.pointer + "}" +
    ":where(:disabled,[aria-disabled=true]){cursor:" + C["not-allowed"] + "}" +
    ".ts-rip{position:fixed;z-index:2147483600;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;color:#2E6BFF;animation:ts-rip .5s ease-out forwards}@keyframes ts-rip{from{transform:scale(.25);opacity:.95}to{transform:scale(1.15);opacity:0}}@media print{.ts-rip{display:none}}";
  (d.head || d.documentElement).insertBefore(st, (d.head || d.documentElement).firstChild);
  /* the hands and arrows the page's own styles ask for, in the same drawing */
  var seen = new WeakSet();
  function walk(rules) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.style && r.style.cursor && C[r.style.cursor]) r.style.setProperty("cursor", C[r.style.cursor], r.style.getPropertyPriority("cursor"));
      if (r.cssRules && r.cssRules.length) walk(r.cssRules);
    }
  }
  function own() { var l = d.querySelectorAll('[style*="cursor"]'); for (var i = 0; i < l.length; i++) { var v = l[i].style.cursor; if (C[v]) l[i].style.setProperty("cursor", C[v], l[i].style.getPropertyPriority("cursor")); } }
  function sweep() {
    own();
    for (var i = 0; i < d.styleSheets.length; i++) {
      var s = d.styleSheets[i]; if (seen.has(s) || s.ownerNode === st) continue;
      try { var r = s.cssRules; if (!r) continue; seen.add(s); walk(r); } catch (e) { /* not loaded yet, or another site's */ }
    }
  }
  var due = 0; function soon() { if (!due) due = setTimeout(function () { due = 0; sweep(); }, 60); }
  sweep(); d.addEventListener("DOMContentLoaded", sweep); addEventListener("load", sweep);
  new MutationObserver(function (list) { for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) { var n = list[i].addedNodes[j]; if (n.nodeName === "STYLE") soon(); else if (n.nodeName === "LINK") { n.addEventListener("load", soon); soon(); } } }).observe(d.documentElement, { childList: true, subtree: true });
  /* a press leaves a small ring on the water */
  addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button || still.matches || !d.body || d.documentElement.classList.contains("lite")) return;
    var s = d.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("class", "ts-rip"); s.setAttribute("viewBox", "0 0 34 34"); s.setAttribute("aria-hidden", "true"); s.style.left = e.clientX + "px"; s.style.top = e.clientY + "px";
    s.innerHTML = '<path d="M17 3.4C25 2.8 31 9 30.6 17.2C30.4 25.4 24.6 30.8 16.6 30.6C8.8 30.4 3 24.6 3.4 16.6C3.8 9 9.4 3.8 17 3.4Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M17 10.4C21 10.2 23.8 13 23.6 17.1C23.4 21 20.6 23.7 16.8 23.6C13 23.4 10.3 20.8 10.4 16.8C10.6 13 13.2 10.6 17 10.4Z" fill="none" stroke="#FFC04D" stroke-width="1.8"/>';
    d.body.appendChild(s); setTimeout(function () { s.remove(); }, 560);
  }, { passive: true, capture: true });
  window.__tsCursorSet = C;
})();
