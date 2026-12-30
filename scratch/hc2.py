import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
start = 0
n = 0
while True:
    i = s.find('htmlContent:', start)
    if i < 0:
        break
    n += 1
    print('#' + str(n), 'at', i, ':', repr(s[i:i+300]))
    print()
    start = i + 5
