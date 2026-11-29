/* TabShark auto-reply (Google Apps Script, free, runs inside the tabsharkapp Gmail account). NOT TESTED, NOT DEPLOYED.
   Sends the designed bilingual reply to people who email contact@tabshark.qd.je (and optionally contact@raqeem.qd.je).
   Setup: script.google.com while signed in as tabsharkapp@gmail.com > New project > paste this > paste the HTML of
   emails/autoreply.html into AUTOREPLY_HTML below (logo_url and action_url already filled) > Triggers > time-driven every 5 minutes.
   Loop and abuse protection: skips bulk/auto mail, no-reply and system senders, our own addresses, replies at most once per
   sender per 24 hours and at most DAILY_CAP replies per day, and marks every mail it answered. */
var ADDRESSES = ['contact@tabshark.qd.je'];          // add 'contact@raqeem.qd.je' with its own reply design
var DAILY_CAP = 40;                                   // Gmail consumer limit is about 100 recipients per day
var AUTOREPLY_HTML = '...paste emails/autoreply.html here with {{logo_url}} and {{action_url}} replaced...';
var SUBJECT = 'We got your message | وصلتنا رسالتك | TabShark';
var SKIP_SENDER = /(no-?reply|donotreply|mailer-daemon|postmaster|bounce|notification|noreply|alerts?@|newsletter)/i;

function autoReply() {
  var label = GmailApp.getUserLabelByName('autoreplied') || GmailApp.createLabel('autoreplied');
  var props = PropertiesService.getScriptProperties(), now = Date.now(), day = Math.floor(now / 86400000);
  var count = Number(props.getProperty('count-' + day) || 0);
  var query = ADDRESSES.map(function (a) { return 'to:' + a; }).join(' OR ');
  var threads = GmailApp.search('(' + query + ') in:inbox newer_than:1d -label:autoreplied -category:promotions -category:social -category:forums');
  for (var i = 0; i < threads.length && count < DAILY_CAP; i++) {
    var th = threads[i], msgs = th.getMessages(), m = msgs[msgs.length - 1];
    if (msgs.length > 1) { th.addLabel(label); continue; }                 // only a first message, never a conversation
    var from = m.getFrom(), addr = (from.match(/<([^>]+)>/) || [null, from])[1].toLowerCase();
    var mine = ADDRESSES.concat([Session.getActiveUser().getEmail().toLowerCase()]);
    var raw = m.getRawContent(), head = raw.split(/\r?\n\r?\n/)[0];
    var auto = /^(Auto-Submitted:\s*(?!no)|Precedence:\s*(bulk|junk|list)|List-Id:|List-Unsubscribe:|X-Autoreply:|X-Auto-Response-Suppress:)/mi.test(head);
    var last = Number(props.getProperty('last-' + addr) || 0);
    if (auto || SKIP_SENDER.test(addr) || mine.indexOf(addr) >= 0 || now - last < 86400000) { th.addLabel(label); continue; }
    var sendTo = ADDRESSES.filter(function (a) { return (m.getTo() + ',' + m.getCc()).toLowerCase().indexOf(a) >= 0; })[0] || ADDRESSES[0];
    GmailApp.sendEmail(addr, SUBJECT, 'We got your message. وصلتنا رسالتك.', { from: sendTo, name: 'TabShark', replyTo: sendTo, htmlBody: AUTOREPLY_HTML });
    props.setProperty('last-' + addr, String(now)); count++; props.setProperty('count-' + day, String(count));
    th.addLabel(label);
  }
}
