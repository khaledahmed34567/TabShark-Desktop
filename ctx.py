import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = s.index('TEMPLATES[kind]')
print('CONTEXT:', repr(s[i-260:i+160]))
