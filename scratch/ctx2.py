import io, re
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()

i = s.index('TG_TPL')
print('=== TG_TPL definition context:')
print(repr(s[max(0, i-400):i+500]))
print()
j = s.index('async function tgMail(')
print('=== tgMail:')
print(repr(s[j:j+1200]))
