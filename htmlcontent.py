import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = s.index('htmlContent:')
# print the whole Object.assign payload line(s) around it
print(repr(s[i:i+2600]))
