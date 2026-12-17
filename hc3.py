import io, re
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = 116830
seg = s[i:i+6000]
# find the end of the htmlContent expression: the matching ' : ' alternative
j = seg.find(' : ')
print('TERNARY ALTERNATIVE starts at', i + j)
print(repr(seg[j:j+900]))
