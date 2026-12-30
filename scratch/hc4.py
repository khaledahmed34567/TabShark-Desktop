import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = s.index("amCode('tabshark', {")
depth = 0
j = s.index('(', i + len('amCode'))
k = j
while k < len(s):
    c = s[k]
    if c == '(':
        depth += 1
    elif c == ')':
        depth -= 1
        if depth == 0:
            break
    k += 1
print('amCode call ends at', k)
print('AFTER:', repr(s[k:k+700]))
