/* Orca on the page: programs to open, problems to solve, and the language on one sheet. The tests run every program and
   every answer here with the engine in src/orca. */
(function (root) {
  'use strict';
  var O = {};
  O.examples = [
    ['hello', 'Hello', 'أول برنامج', 'let name = "Orca"\nsay "Hello from ${name}"\nsay 7 // 2\n'],
    ['ports', 'What is this port?', 'البورت ده إيه؟', 'fn name(p: Int) -> Text\n    match p\n        22 then "SSH"\n        53 then "DNS"\n        80 then "HTTP"\n        443 then "HTTPS"\n        _ then "unknown"\n\nfor p in [22, 53, 443, 5000]\n    say "${p} is ${name(p)}"\n'],
    ['fizz', 'FizzBuzz', 'FizzBuzz', 'for i in 1..15\n    if i % 15 == 0\n        say "FizzBuzz"\n    else if i % 3 == 0\n        say "Fizz"\n    else if i % 5 == 0\n        say "Buzz"\n    else\n        say i\n'],
    ['sum', 'Add a list', 'جمع قايمة', 'let sizes = [60, 1500, 1500, 420]\nlet total = 0\nfor s in sizes\n    total += s\nsay "bytes: ${total}"\n'],
    ['steps', 'Halving', 'القسمة على 2', 'let n = 1000\nlet steps = 0\nwhile n > 1\n    n = n // 2\n    steps += 1\nsay "steps: ${steps}"\n'],
    ['fact', 'A function that calls itself', 'دالة بتنادي نفسها', 'fn fact(n: Int) -> Int = if n <= 1 then 1 else n * fact(n - 1)\n\nfor i in 1..6\n    say "${i}! = ${fact(i)}"\n']
  ];
  /* id, name, what to do, the start, what it must print, an answer */
  O.tasks = [
    ['even', ['Even numbers', 'الأرقام الزوجية'], ['Print the even numbers from 2 to 10, each on a line.', 'اطبع الأرقام الزوجية من 2 لـ 10، كل رقم في سطر.'], 'for i in 1..10\n    # print i only when it is even\n    say i\n', '2\n4\n6\n8\n10', 'for i in 1..10\n    if i % 2 == 0\n        say i\n'],
    ['down', ['Count down', 'عد تنازلي'], ['Count from 5 down to 1, then print Go.', 'عد من 5 لـ 1، وبعدها اطبع Go.'], 'let n = 5\n', '5\n4\n3\n2\n1\nGo', 'let n = 5\nwhile n > 0\n    say n\n    n -= 1\nsay "Go"\n'],
    ['hosts', ['Usable addresses', 'العناوين المتاحة'], ['Write hosts(bits) so that it gives the usable addresses of a network with that many host bits: 2 to that power, less 2.', 'اكتب hosts(bits) بحيث ترجع عدد العناوين المتاحة في شبكة فيها العدد ده من بتات الأجهزة: 2 أس العدد، ناقص 2.'], 'fn hosts(bits: Int) -> Int = 0\n\nsay hosts(8)\nsay hosts(6)\nsay hosts(2)\n', '254\n62\n2', 'fn hosts(bits: Int) -> Int = 2 ** bits - 2\n\nsay hosts(8)\nsay hosts(6)\nsay hosts(2)\n'],
    ['max', ['The largest packet', 'أكبر حزمة'], ['Print the largest number in the list, without a ready function.', 'اطبع أكبر رقم في القايمة، من غير دالة جاهزة.'], 'let sizes = [60, 1514, 90, 1200]\nlet top = 0\n', '1514', 'let sizes = [60, 1514, 90, 1200]\nlet top = 0\nfor s in sizes\n    if s > top\n        top = s\nsay top\n'],
    ['kind', ['Kind of port', 'نوع البورت'], ['For each port print well known below 1024, registered below 49152, and dynamic for the rest.', 'لكل بورت اطبع well known لو أقل من 1024، وregistered لو أقل من 49152، وdynamic للباقي.'], 'for p in [80, 3389, 60000]\n    say p\n', 'well known\nregistered\ndynamic', 'for p in [80, 3389, 60000]\n    if p < 1024\n        say "well known"\n    else if p < 49152\n        say "registered"\n    else\n        say "dynamic"\n'],
    ['count', ['Count the failures', 'عد المحاولات الفاشلة'], ['Count how many of these answers are 401, and print the number.', 'عد كام رد من دول 401، واطبع العدد.'], 'let codes = [200, 401, 401, 200, 404, 401]\nlet n = 0\n', '3', 'let codes = [200, 401, 401, 200, 404, 401]\nlet n = 0\nfor c in codes\n    if c == 401\n        n += 1\nsay n\n'],
    ['prime', ['Prime numbers', 'الأعداد الأولية'], ['Print the prime numbers up to 20.', 'اطبع الأعداد الأولية لحد 20.'], 'for n in 2..20\n    say n\n', '2\n3\n5\n7\n11\n13\n17\n19', 'for n in 2..20\n    let ok = true\n    let d = 2\n    while d * d <= n\n        if n % d == 0\n            ok = false\n        d += 1\n    if ok\n        say n\n'],
    ['fib', ['Fibonacci', 'فيبوناتشي'], ['Print the first 8 numbers of the series that starts 0, 1.', 'اطبع أول 8 أرقام من السلسلة اللي بتبدأ 0 و1.'], 'let a = 0\nlet b = 1\n', '0\n1\n1\n2\n3\n5\n8\n13', 'let a = 0\nlet b = 1\nfor i in 1..8\n    say a\n    let next = a + b\n    a = b\n    b = next\n'],
    ['bits', ['To binary', 'لنظام الـ binary'], ['Write bin(n) so that it gives the number in binary, as text.', 'اكتب bin(n) بحيث ترجع الرقم بنظام binary كنص.'], 'fn bin(n: Int) -> Text = ""\n\nsay bin(10)\nsay bin(192)\n', '1010\n11000000', 'fn bin(n: Int) -> Text = if n < 2 then "${n}" else "${bin(n // 2)}${n % 2}"\n\nsay bin(10)\nsay bin(192)\n'],
    ['gcd', ['Greatest common divisor', 'القاسم المشترك الأكبر'], ['Write gcd(a, b): while b is not zero, a becomes b and b becomes the remainder.', 'اكتب gcd(a, b): طول ما b مش صفر، a بتاخد b، وb بتاخد باقي القسمة.'], 'fn gcd(a: Int, b: Int) -> Int = 0\n\nsay gcd(48, 18)\nsay gcd(17, 5)\n', '6\n1', 'fn gcd(a: Int, b: Int) -> Int = if b == 0 then a else gcd(b, a % b)\n\nsay gcd(48, 18)\nsay gcd(17, 5)\n']
  ];
  O.sheet = [
    [['Print', 'الطباعة'], 'say "port ${port}"'], [['A name for a value', 'اسم لقيمة'], 'let port = 443\nport += 1\nconst MAX = 1500'], [['Division', 'القسمة'], 'say 7 / 2     # 3.5\nsay 7 // 2    # 3\nsay 7 % 2     # 1'],
    [['A condition', 'شرط'], 'if port < 1024\n    say "well known"\nelse\n    say "other"'], [['A condition in one line', 'شرط في سطر'], 'let kind = if port == 443 then "secure" else "check"'], [['Repeat', 'التكرار'], 'for i in 1..3\n    say i\nwhile n > 0\n    n -= 1'],
    [['A list', 'قايمة'], 'let ports = [22, 53, 443]\nfor p in ports\n    say p'], [['A function', 'دالة'], 'fn sq(n: Int) -> Int = n * n\nsay sq(9)'], [['Choose by value', 'اختيار بالقيمة'], 'match p\n    53 then "DNS"\n    _ then "unknown"']
  ];
  var WORDS = /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"?)|\b(say|let|const|fn|if|then|else|match|for|in|while|and|or|not|true|false|break|continue|return|struct|enum|ok|err|use|import)\b|\b(Int|Text|Float|Bool|List|Map)\b|\b(\d[\d_.]*)\b/g;
  O.paint = function (s) {
    var out = '', at = 0, safe = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    s.replace(WORDS, function (m, c, q, k, t, n, i) { out += safe(s.slice(at, i)) + '<i class="' + (c ? 'c' : q ? 'q' : k ? 'k' : t ? 't' : 'n') + '">' + safe(m) + '</i>'; at = i + m.length; return m; });
    return out + safe(s.slice(at));
  };
  if (typeof module === 'object' && module.exports) module.exports = O; else root.TabSharkOrca = O;
})(this);
