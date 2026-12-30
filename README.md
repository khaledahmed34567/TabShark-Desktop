<p align="center">
  <img src="docs/banner.png" alt="TabShark Desktop: double-click, it opens" width="100%">
</p>

<p align="center">
  <a href="https://tabshark.cv"><b>tabshark.cv</b></a> ·
  <a href="https://github.com/khaledahmed34567/tabshark">Web version</a> ·
  <a href="https://apis.tabshark.cv/docs">API docs</a>
</p>

# TabShark Desktop

TabShark opens packet capture files (`.pcap` and `.pcapng`) and shows what is inside: every packet, every protocol layer, every field, and the raw bytes behind it.

Captures are read on your device, in the browser or as a desktop app, and are never uploaded. An account decides which tools open.

## What it does

1. **Reads capture files.** `.pcap` (microsecond or nanosecond timestamps, big or little endian) and `.pcapng`.
2. **Decodes each packet.** Ethernet, ARP, IPv4, IPv6, TCP, UDP, ICMP, DNS, HTTP and TLS handshakes (including the server name).
3. **Shows three linked panes.**
   - Packet list: number, time, source, destination, protocol, length, info.
   - Protocol tree: every layer and field of the selected packet, including TCP flags, sequence numbers and window size.
   - Hex and ASCII: the raw bytes. Click a field to highlight its bytes, or click a byte to jump to its field.
4. **Filters and searches.** A filter bar and quick chips narrow the list. A Find box searches packet text and payload.
5. **Flags problems.** TCP resets, retransmissions, DNS error replies, ICMP unreachable messages, malformed packets and wrong checksums are marked red.

## Versions

| Version | How to run |
| --- | --- |
| Web | Open `index.html` in a browser. It needs only `index.html`, `styles.css` and `app.js` in the same folder. |
| Desktop (Electron) | See [Desktop app](#desktop-app) below. |

## How to use

1. Open the app.
2. Drag a capture file onto the window, or press **Open capture**. To try it first, press **Load Sample Capture**.
3. Click a packet in the list, then expand its layers in the protocol tree.
4. Click any field to see its bytes in the hex pane. Click a byte to jump to its field.
5. Type a filter, for example `tcp.port == 80`, or press a chip such as **Errors**.

The home page also has a detailed guide that explains every part of the screen.

## Filters

| Filter | Shows |
| --- | --- |
| `tcp`, `udp`, `dns`, `http`, `tls`, `icmp`, `arp`, `ip`, `ipv6` | Packets using that protocol |
| `error` | Resets, retransmissions, malformed packets, DNS and ICMP errors |
| `ip.addr == 192.168.1.10` | Packets to or from that address |
| `tcp.port == 80`, `udp.port == 53`, `port == 443` | Packets using that port |
| `tcp.flags.syn && !tcp.flags.ack` | Connection attempts |
| `tcp.analysis.retransmission` | Retransmitted segments |
| `frame.len > 200` | Packets longer than 200 bytes |
| `dns.qry.name contains "example"` | DNS queries by name |
| `http.request.method == "GET"` | HTTP requests by method |
| `(tcp \|\| udp) && !dns` | Grouping and negation |
| `example.com` | Any bare word searches the list text |

Operators: `==`, `!=`, `>`, `<`, `>=`, `<=`, `contains`. Combine with `&&`, `||`, `!` and parentheses.

## Keyboard

| Key | Action |
| --- | --- |
| `/` | Focus the filter |
| Up, Down, PageUp, PageDown, Home, End | Move through the list |
| Enter, Shift+Enter (in Find) | Next, previous match |
| `?` | Open the guide |

## Desktop app

The desktop version is the same application packaged with Electron. It adds a native Open dialog, file association (double-click a `.pcap`, `.pcapng` or `.cap` file to open it), a single window and an application menu.

Requires Node.js 18 or newer.

```bash
cd tabshark-desktop
npm install
npm start                      # run
npm run dist                   # build an installer for your operating system
```

Installers are unsigned, so Windows SmartScreen and macOS Gatekeeper warn on first launch. Build on the operating system you are targeting. More detail is in `tabshark-desktop/README.md`.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page layout, loading screen and guide |
| `styles.css` | Styling |
| `app.js` | Capture reader, packet decoder, flow analysis, filter engine and interface |
| `tabshark-desktop/` | Electron project (main process, preload bridge, icons, sample captures) |

## Sample captures

`tabshark-sample.pcap` and `tabshark-sample.pcapng` hold the same 27 packets: ARP, DNS (a successful lookup and a failed one), a TCP handshake, an HTTP request and response, UDP, ICMP, a TLS handshake with a retransmission, and a TCP reset. **Load Sample Capture** builds the same traffic in memory.

## Limitations

- No TCP stream reassembly: an HTTP message or TLS record split across packets appears per packet.
- TLS is summarized (version, server name, cipher suites). Encrypted data is not decrypted.
- HTTP/2, QUIC and other protocols appear as plain TCP or UDP.
- Tested on generated sample captures and a small hand-made file. Large real-world captures have not been tested yet.
- The whole file is loaded into memory, so very large captures take a moment.

## Author

Khaled Ahmed, cybersecurity and software developer.

[Portfolio](https://khaled3hmed.me) · [LinkedIn](https://www.linkedin.com/in/khaled-ahmed-abdelrazek)
