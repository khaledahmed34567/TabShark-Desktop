/* The analyzer and the training files. The analyzer lives in its own frame, is loaded once, and stays open while
   the student moves between pages. A training file is handed to it, and it says when the file is finished. */
(function () {
  'use strict';
  var S = window.S, L = S.L, box = S.$('#lab'), frame = null, ready = null, exam = 0;
  /* while a file is being solved nothing else in the app opens; the server's own record is what counts */
  S.busy = function () { return !!exam; };
  function engine() {
    if (ready) return ready;
    box.innerHTML = '<div class="lab-wait"><canvas class="word" data-word="PCAP"></canvas><p>' + L('Opening the analyzer', 'بنفتح المحلل') + '</p></div>'; S.words(box);
    frame = document.createElement('iframe'); frame.title = L('Analyzer', 'المحلل'); frame.allow = 'camera; fullscreen; clipboard-write'; frame.allowFullscreen = true; frame.src = 'engine/index.html';
    ready = new Promise(function (ok) { S.onEngine = ok; }); box.appendChild(frame);
    ready.then(function () { var w = S.$('.lab-wait', box); if (w) w.remove(); });
    return ready;
  }
  S.engine = engine;
  /* the frame calls this one: same address, so no messages in between */
  window.TabSharkShell = {
    ready: function () { S.onEngine(); },
    home: function () { S.go('home'); },
    go: function (id) { S.go(id); },
    exam: function (on) { exam = on; document.body.classList.toggle('exam', !!on); },
    done: function () { exam = 0; document.body.classList.remove('exam'); S.log('files'); S.go('files'); }
  };
  S.page({
    id: 'lab', name: ['Analyzer', 'المحلل'], icon: '<path d="M4 4h16v16H4zM4 10h16M10 10v10"/>',
    /* leaving before a file starts closes its window, and the camera with it */
    leave: function () { var w = frame && frame.contentDocument, x = w && w.querySelector('.tr-dlg .tr-x'); if (x) x.click(); },
    draw: function () { engine(); setTimeout(function () { if (frame) frame.focus(); }, 50); }
  });
  S.lab = async function (filter) { S.go('lab'); await engine(); var w = frame.contentWindow; if (filter && w.TabSharkStudents) w.TabSharkStudents.filter(filter); };
  /* one of the student tools, on the open capture or on the sample */
  S.tool = async function (id) { S.go('lab'); await engine(); frame.contentWindow.TabSharkStudents.tool(id); };
  S.solve = async function (n) { S.go('lab'); await engine(); frame.contentWindow.TabSharkTraining.begin(n); };

  S.page({
    id: 'files', name: ['Training files', 'ملفات التدريب'], icon: '<path d="M5 3h10l4 4v14H5zM9 12h6M9 16h6"/>',
    hidden: function () { return !(S.status && S.status.training); },
    draw: function (el) {
      el.innerHTML = S.head(S.track('files'), 'PCAP', L('Captures for', 'ملفات'), L('training', 'تدريبية'), 'Real packets. Not a simulation.', L('Read the guide, open the file, and answer from what you see.', 'اقرا الشرح، افتح الملف، وجاوب من اللي شايفه.')) + '<div class="tr-host" data-in></div>';
      S.words(el); window.TabSharkTraining.shelf(S.$('.tr-host', el));
    }
  });
})();
