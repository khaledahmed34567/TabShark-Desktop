import io, re
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
print('TEMPLATES occurrences:', len(re.findall(r'TEMPLATES', s)))
for m in re.finditer(r'TEMPLATES', s):
    i = m.start()
    print('...', repr(s[max(0, i-60):i+60]))
print()
print('SUBJECTS keys present:', 'security' in re.findall(r'"([a-z_]+)":', s[s.index('const SUBJECTS ='):s.index('const SUBJECTS =')+4000]))
i = s.index('const SUBJECTS =')
print('SUBJECTS head:', repr(s[i:i+300]))
