<p align="center">
  <img src="poster.png" alt="TabShark Desktop" width="100%">
</p>

# TabShark Desktop

**Double-click a capture, it opens. The same engine in an Electron window, with a native Open dialog.**

<p align="center">
  <a href="https://tabshark.cv"><b>tabshark.cv</b></a> ·
  <a href="https://github.com/khaledahmed34567/tabshark">Web version</a> ·
  <a href="https://apis.tabshark.cv/docs">API docs</a>
</p>

TabShark opens a packet capture and shows you what is on the wire: every packet, every protocol layer, every field, and the bytes behind each field. This repository is the desktop build: the same engine as the web app, in an Electron window, with a native Open dialog and file association so a `.pcap` opens on a double-click.

Captures are read on your device. Nothing is uploaded, and the analysis does not need the network.

> **Proprietary. Not open source.** This source is published so it can be read, not used. See [LICENSE](LICENSE): all rights reserved, no reuse, and any permission has to come from the author in writing.

---

## Contents

- [Quickstart](#quickstart)
- [Try it for a week](#try-it-for-a-week)
- [How it works](#how-it-works)
- [What it does](#what-it-does)
- [Filters](#filters)
- [Field reference](#field-reference)
- [Keyboard](#keyboard)
- [The desktop parts](#the-desktop-parts)
- [Build and release](#build-and-release)
- [Project layout](#project-layout)
- [Tests](#tests)
- [Limits and known issues](#limits-and-known-issues)
- [Contributing](#contributing)
- [Licence](#licence)

---

## Quickstart

**Run it from source.** Needs Node.js 18 or newer.

```bash
git clone https://github.com/khaledahmed34567/TabShark-Desktop.git
cd TabShark-Desktop/tabshark-desktop
npm install
npm start
```

**Build an installer** for the machine you are on:

```bash
npm run dist          # the current OS
npm run dist:win      # Windows
npm run dist:mac      # macOS
npm run dist:linux    # Linux
```

Build on the operating system you are targeting; cross-building is not set up. The installers are unsigned, so Windows SmartScreen and macOS Gatekeeper warn on first launch.

**Then:** drag a capture onto the window, or press **Open capture**. No file yet? Press **Load Sample Capture** and a 27-packet capture is built in memory: ARP, DNS with one good and one failed lookup, a TCP handshake, an HTTP request and response, UDP, ICMP, a TLS handshake with a retransmission, and a TCP reset.

**Just want the web app?** [tabshark](https://github.com/khaledahmed34567/tabshark) runs in the browser with no install.

## Try it for a week

<p align="center">
  <a href="https://api-v1.tabshark.cv/invite/d686c06ed6de66b3f0629405?lang=en"><img src="ticket.svg" alt="7 days of Plus, on us" width="100%"></a>
</p>

The invite above opens TabShark Plus for seven days: free, once, and it ends by itself. It covers 10 captures a day up to 10 MB each and 3 Layth answers a day. Use the address of your account, or the one you will sign up with.

## How it works

<p align="center">
  <img src="architecture.svg" alt="TabShark Desktop architecture: main process, preload bridge, the engine in the renderer, and the optional account services" width="100%">
</p>

Three processes, and one narrow gate between them:

1. **The main process** (`tabshark-desktop/main.js`) owns everything the operating system knows about: the window, the Open dialog, the file association, the single-instance lock, the `tabshark://` link handling and the application menu.
2. **The preload bridge** (`preload.js`) is the only thing the page can talk to. It exposes a fixed list and nothing else: `openFile`, `onFileOpened`, `onLink`, `onMenu`, `openExternal`, `copyText`, `setLanguage`, `setTheme`, `isDesktop`, `platform`, plus the account and screenshot calls. The window runs with `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false`, so the engine has no path to Node or to the disk beyond those calls.
3. **The renderer** (`tabshark-desktop/src/`) is the engine: the capture reader, the decoder, the filter, the findings, the maps, the report. It is the same code the web app runs, and it does the same work in the same order: file, reader, decoder, packet model, views.

The account, the plan check, the AI explanation and the share links are the only parts that leave the device, and each one only when you use it.

## What it does

<p align="center">
  <img src="how-it-fits.svg" alt="How TabShark Desktop fits together: the engine, the shell, the account and the build" width="100%">
</p>

| Area | What you get |
| --- | --- |
| **Read** | `.pcap` (microsecond or nanosecond timestamps, big or little endian), `.pcapng`, `.cap`; drop, pick, or double-click |
| **Decode** | Ethernet, ARP, IPv4, IPv6, TCP, UDP, ICMP, DNS, mDNS, HTTP and TLS handshakes including the server name |
| **Packet list** | Number, time, source, destination, protocol, length, info |
| **Protocol tree** | Every layer and field of the selected packet, with TCP flags, sequence numbers and window size |
| **Hex and ASCII** | The raw bytes, linked both ways: click a field to see its bytes, click a byte to find its field |
| **Filtering** | A display filter with autocomplete, quick chips, and a Find box over packet text and payload |
| **Findings** | Resets, retransmissions, DNS error replies, ICMP unreachable, malformed packets and wrong checksums, each with a severity, a reason and a recommendation |
| **Threat hunt** | Checks over the decoded packets, each explained in plain words |
| **Conversation ladder** | A TCP conversation as a sequence diagram, red for retransmission or reset, click to jump to the packet |
| **Top talkers and network map** | The busiest addresses by bytes or packets, and who talks to whom |
| **Capture story** | The whole capture in a few sentences, in English or Arabic |
| **Report and share** | A PDF report drawn on the device, and an encrypted share link whose key never reaches a server |
| **Training** | Lessons inside the app that walk through what a capture is showing |
| **Language** | English and Arabic, including right-to-left layout |

## Filters

A filter is a field, an operator and a value, joined with `&&`, `||`, `!` and parentheses. A bare protocol name is a filter on its own, and a bare word searches the packet list text.

**Protocols:** `tcp`, `udp`, `dns`, `http`, `tls`, `icmp`, `arp`, `ip`, `ipv6`, `error`.
**Operators:** `==`, `!=`, `>`, `<`, `>=`, `<=`, `contains`.

| Filter | Shows |
| --- | --- |
| `error` | Resets, retransmissions, malformed packets, DNS and ICMP errors |
| `ip.addr == 192.168.1.10` | Packets to or from that address |
| `tcp.port == 80`, `port == 443` | Packets on that port |
| `tcp.flags.syn && !tcp.flags.ack` | Connection attempts |
| `tcp.analysis.retransmission` | Retransmitted segments |
| `frame.len > 200` | Packets longer than 200 bytes |
| `dns.qry.name contains "example"` | DNS queries by name |
| `http.request.method == "GET"` | HTTP requests by method |
| `(tcp \|\| udp) && !dns` | Grouping and negation |
| `example.com` | Any bare word searches the list text |

## Field reference

The same names the filter box autocompletes and the protocol tree shows.

| Group | Fields |
| --- | --- |
| Frame | `frame.number`, `frame.len`, `frame.cap_len`, `frame.time_relative`, `frame.marked` |
| Ethernet | `eth.src`, `eth.dst`, `eth.addr` |
| IPv4 | `ip.src`, `ip.dst`, `ip.addr`, `ip.ttl` |
| IPv6 | `ipv6.src`, `ipv6.dst`, `ipv6.addr` |
| Ports | `tcp.srcport`, `tcp.dstport`, `tcp.port`, `udp.srcport`, `udp.dstport`, `udp.port`, `port`, `srcport`, `dstport` |
| TCP | `tcp.len`, `tcp.seq`, `tcp.ack`, `tcp.window_size`, `tcp.flags.fin`, `.syn`, `.rst`, `.psh`, `.ack`, `.urg`, `tcp.analysis.retransmission` |
| DNS | `dns.qry.name` |
| HTTP | `http.request.method`, `http.host`, `http.response.code` |
| TLS | `tls.handshake.extensions_server_name` |

## Keyboard

| Key | Action |
| --- | --- |
| `/` | Focus the filter |
| Up, Down, PageUp, PageDown, Home, End | Move through the list |
| Enter, Shift+Enter (in Find) | Next, previous match |
| `?` | Open the guide |

## The desktop parts

What the Electron shell adds over the web app:

- **A native Open dialog** and a real file picker, instead of a browser file input.
- **File association.** `.pcap`, `.cap` and `.pcapng` register with the app, so a double-click opens the capture in TabShark, including when the app is already running: the main process holds a single-instance lock and passes the file to the window that is open.
- **A `tabshark://` link.** A link from the site can hand a file to the desktop app.
- **An application menu** and keyboard shortcuts that belong to the window.
- **Offline.** The engine needs no network. The account, the plan check and the AI explanation are the only parts that talk to a server, and only when used.
- **A store gate.** The Microsoft Store build opens on a gate screen instead of a sign-in wall, and checks for a newer version through the Store family name.

## Build and release

| Command | What it does |
| --- | --- |
| `npm start` | Run the app from source |
| `npm run dist` | Build an installer for the current OS |
| `npm run dist:win`, `dist:mac`, `dist:linux` | Build for one OS |
| `npm test` | Run the test suite |

`electron-builder` does the packaging, with the icons, the NSIS installer branding, the DMG background and the Microsoft Store tiles kept in `tabshark-desktop/build/`. The release workflows are in `.github/workflows/`:

| Workflow | What it builds |
| --- | --- |
| `win-setup.yml` | The NSIS setup exe that the site offers |
| `unix-release.yml` | The macOS and Linux builds |
| `store.yml` | The Microsoft Store package |
| `bundle.yml` | The bundled build |
| `students.yml`, `students-install.yml` | The student edition |

## Project layout

| Path | What is in it |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | The standalone web engine, the same one the browser app uses |
| `tabshark-desktop/` | The Electron app |
| `tabshark-desktop/main.js` | The main process: window, dialog, association, single instance, menu |
| `tabshark-desktop/preload.js` | The bridge the page is allowed to call |
| `tabshark-desktop/src/` | The engine and the interface: reader, decoder, filter, findings, maps, reports, plans, training |
| `tabshark-desktop/build/` | Icons, installer branding, store tiles |
| `tabshark-desktop/installer/` | The NSIS installer script |
| `tabshark-desktop/gate/` | The store gate screen |
| `tabshark-desktop/store/` | Listing drafts, release notes, store screenshots |
| `tabshark-desktop/worker/` | The Cloudflare Worker the app talks to |
| `tabshark-desktop/samples/` | Sample `.pcap` and `.pcapng` files |
| `tabshark-desktop/tests/` | The test suite, with fixtures |
| `tabshark-students/` | A second, smaller Electron app: the student edition |
| `docs/` | The banner used by this README |
| `how-it-fits.svg`, `architecture.svg`, `ticket.svg` | The diagrams and the invite used by this README |

## Tests

```bash
cd tabshark-desktop
npm install
npm test                 # node --test tests/*.test.js
```

Most tests are `node:test` with jsdom standing in for the DOM, and the ones that need a real window are named `.cjs` and start Electron. The fixtures in `tests/fixtures/` are captures built to expose one bug each, so a regression fails on the packet it changed rather than somewhere downstream.

## Limits and known issues

- **No TCP stream reassembly.** A message or record split across segments is shown per segment.
- **TLS is summarised.** Versions, the server name and cipher suites are decoded; encrypted data is not decrypted and cannot be.
- **HTTP/2 and QUIC** are not decoded as such: they appear as plain TCP or UDP.
- **Files, not interfaces.** The app reads captures; it does not capture traffic itself.
- **Unsigned installers.** Windows SmartScreen and macOS Gatekeeper warn on first launch. The Microsoft Store build avoids that on Windows.
- **The whole file is held in memory.** Very large captures take a moment and need the memory.
- **Findings are leads.** A clean result means nothing was found in this capture, not that the network is clean.

## Contributing

- **A capture that breaks it** is the most useful thing you can send: open an issue with the smallest file that shows the problem and the packet number.
- **A fix** should stay to one behaviour, and a parser change needs the test that fails without it.
- **Style.** Plain JavaScript in the existing shape, one analysis check per file, no dependency added without a reason.
- **Not in scope.** Decrypting traffic, live capture, and anything that sends a capture off the device.

## Licence

**TabShark Desktop is proprietary software. It is not open source.**

The source is published so it can be read, not used. The [LICENSE](LICENSE) in this repository is the whole of the terms, and in short: all rights reserved, no copying, no modification, no redistribution or sublicensing, no selling, no commercial use, no derivative works, no removing notices, and no use of the name or the marks. Any other use needs Khaled's prior written permission.

Copyright (c) 2026 Khaled Ahmed Abd El Razek. All rights reserved.

## Author

Khaled Ahmed, cybersecurity and software developer.

[Portfolio](https://khaled3hmed.me) · [LinkedIn](https://www.linkedin.com/in/khaled-ahmed-abdelrazek)
