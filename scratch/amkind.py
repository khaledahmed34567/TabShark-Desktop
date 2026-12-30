import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = s.index('function amKind(')
# print until the next top-level function
j = s.index('\nfunction ', i + 10)
print(s[i:j][:3000])
