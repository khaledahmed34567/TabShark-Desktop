import io, re
s = io.open('/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js', encoding='utf-8').read()

# pull each assigned template body
for name in ['security', 'signin', 'newdevice', 'tgon', 'xfer', 'shareopened', 'cmreq']:
    m = re.search(r'TEMPLATES\.' + name + r'\s*=\s*"((?:[^"\\]|\\.)*)"', s)
    if not m:
        print(name, '-> NOT ASSIGNED')
        continue
    body = m.group(1)
    holes = sorted(set(re.findall(r'\{\{(\w+)\}\}', body)))
    print(name, '| bytes', len(body), '| placeholders:', holes)

# what the fill map v carries
i = s.index('const v = Object.assign(')
print()
print('fill map v:', repr(s[i:i+320]))
