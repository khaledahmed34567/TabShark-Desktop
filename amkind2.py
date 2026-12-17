import io
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()
i = s.index('function amKind(')
j = s.index('\nfunction ', i + 10)
body = s[i:j]
print('amKind length:', len(body))
print('kinds handled:', [k for k in ['support','activation','welcome','security','signin','xfer','shareopened','cmreq','tgon','newdevice'] if ("'" + k + "'") in body])
print()
print('TAIL:')
print(body[-1800:])
