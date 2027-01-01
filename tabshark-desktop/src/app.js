/* =============================================================================
   TabShark - pcap-parser.js
   Pure binary capture reader + protocol dissector. No dependencies.
   Exposes a single global: window.TabShark

   Capture formats : .pcap (us / ns, big / little endian) and .pcapng
   Link layers     : Ethernet (1), Raw IP (101), BSD loopback (0), Linux cooked (113)
   Protocols       : Ethernet II, 802.1Q, ARP, IPv4, IPv6, TCP, UDP, ICMP, ICMPv6,
                     DNS, HTTP/1.x, TLS (record + handshake detection, SNI)
   ============================================================================= */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------------------
     Dissection tree node. Every node carries the byte range it covers so the
     UI can cross-highlight it in the hex viewer. When the tree is not needed
     (summary pass) a shared NULL node swallows all add() calls for free.
     ------------------------------------------------------------------------- */
  class Node {
    constructor(label, value, start, len, opts) {
      this.label = label;
      this.value = value === undefined || value === null ? '' : String(value);
      this.start = start;
      this.end = start + len;
      this.children = [];
      this.parent = null;
      this.err = !!(opts && opts.err);
      this.bit = !!(opts && opts.bit);
    }
    add(label, value, start, len, opts) {
      const n = new Node(label, value, start, len, opts);
      n.parent = this;
      this.children.push(n);
      return n;
    }
  }
  const NULL = { add() { return NULL; }, children: [] };

  class Malformed extends Error { constructor(layer) { super('Malformed ' + layer); this.layer = layer; } }
  class Truncated extends Error { constructor(layer) { super('Truncated ' + layer); this.layer = layer; } }

  /* ---------------------------------------------------------------------------
     Formatting helpers
     ------------------------------------------------------------------------- */
  const hex = (n, w) => '0x' + (n >>> 0).toString(16).padStart(w || 2, '0');
  const hx2 = (n) => n.toString(16).padStart(2, '0');
  const mac = (d, o) => Array.from(d.subarray(o, o + 6), hx2).join(':');
  const ip4 = (d, o) => d[o] + '.' + d[o + 1] + '.' + d[o + 2] + '.' + d[o + 3];
  const hexStr = (d, s, e) => Array.from(d.subarray(s, e), hx2).join('');
  const swap16 = (n) => ((n & 255) << 8) | (n >> 8);

  function ip6(d, o) {
    const w = [];
    for (let i = 0; i < 8; i++) w.push((d[o + 2 * i] << 8) | d[o + 2 * i + 1]);
    let bs = -1, bl = 0;
    for (let i = 0; i < 8;) {
      if (w[i] === 0) { let j = i; while (j < 8 && w[j] === 0) j++; if (j - i > bl) { bs = i; bl = j - i; } i = j; } else i++;
    }
    const h = (x) => x.toString(16);
    if (bl < 2) return w.map(h).join(':');
    return w.slice(0, bs).map(h).join(':') + '::' + w.slice(bs + bl).map(h).join(':');
  }

  /* Show the bits selected by `mask` in place, dots elsewhere: "0100 ...." */
  function bits(val, mask, width) {
    let s = '';
    for (let i = width - 1; i >= 0; i--) {
      s += ((mask >> i) & 1) ? ((val >> i) & 1) : '.';
      if (i % 4 === 0 && i) s += ' ';
    }
    return s;
  }


  /* MD5. Only used for JA3 / JA3S TLS fingerprints; WebCrypto does not offer MD5
     and the input is always a short ASCII string, so bytes come from charCodeAt. */
  function md5(str) {
    const K = [], S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    const bytes = [];
    for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 255);
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 0; i < 8; i++) bytes.push(Math.floor(bitLen / Math.pow(2, 8 * i)) & 255);
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    const rol = (x, n) => ((x << n) | (x >>> (32 - n))) | 0;
    for (let off = 0; off < bytes.length; off += 64) {
      const M = [];
      for (let j = 0; j < 16; j++) M[j] = bytes[off + j * 4] | (bytes[off + j * 4 + 1] << 8) | (bytes[off + j * 4 + 2] << 16) | (bytes[off + j * 4 + 3] << 24);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        const tmp = D; D = C; C = B;
        B = (B + rol((A + F + K[i] + M[g]) | 0, S[i])) | 0;
        A = tmp;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    const w = (n) => { let out = ''; for (let i = 0; i < 4; i++) out += ((n >>> (8 * i)) & 255).toString(16).padStart(2, '0'); return out; };
    return w(a0) + w(b0) + w(c0) + w(d0);
  }

  function ascii(d, s, e) {
    let out = '';
    for (let i = s; i < e; i++) out += d[i] >= 32 && d[i] < 127 ? String.fromCharCode(d[i]) : '.';
    return out;
  }

  /* Internet checksum. Returns the folded 16-bit sum (0xffff when valid). */
  function csum(d, s, e, init) {
    let sum = init || 0;
    for (let i = s; i + 1 < e; i += 2) sum += (d[i] << 8) | d[i + 1];
    if ((e - s) & 1) sum += d[e - 1] << 8;
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
    return sum;
  }

  function fmtAbs(pkt) {
    if (!pkt.sec) return 'not recorded';
    const dt = new Date(pkt.sec * 1000);
    if (isNaN(dt)) return 'invalid';
    return dt.toISOString().slice(0, 19).replace('T', ' ') + '.' + String(pkt.nsec).padStart(9, '0') + ' UTC';
  }

  const ETH_TYPES = { 0x0800: 'IPv4', 0x0806: 'ARP', 0x86dd: 'IPv6', 0x8100: '802.1Q Virtual LAN', 0x88a8: '802.1ad Provider Bridging', 0x9100: '802.1Q legacy QinQ', 0x88cc: 'LLDP', 0x8847: 'MPLS' };
  const IP_PROTOS = { 1: 'ICMP', 2: 'IGMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6', 47: 'GRE', 50: 'ESP', 51: 'AH', 58: 'ICMPv6', 89: 'OSPF', 132: 'SCTP' };
  const BCAST = 'ff:ff:ff:ff:ff:ff';

  function need(c, o, n, layer, end) {
    const lim = end === undefined ? c.d.length : end;
    if (o + n > lim) throw (c.pkt.capLen < c.pkt.origLen ? new Truncated(layer) : new Malformed(layer));
  }

  function newMeta() {
    return {
      protos: ['frame'], proto: '', info: '', src: '', dst: '', error: false, errKind: '',
      ipv: 0, ipSrc: '', ipDst: '', ttl: 0, l4: '', sp: 0, dp: 0, flags: 0, tcp: null,
      ethSrc: '', ethDst: '', dnsNames: [], host: '', method: '', status: 0, sni: '',
      retrans: false, appInfo: false, opts: '', dns: null
    };
  }

  /* ===========================================================================
     Dissector entry point
     dissect(pkt, tree) -> { m: meta, root: Node }
     ========================================================================= */
  function dissect(pkt, tree) {
    const d = pkt.data;
    const c = {
      d, dv: new DataView(d.buffer, d.byteOffset, d.byteLength), tree, pkt,
      root: tree ? new Node('', '', 0, d.length) : NULL, m: newMeta(), addrOff: 0, ipv: 0
    };
    const m = c.m;
    let bad = null, trunc = false;
    try { linkLayer(c); }
    catch (e) {
      if (e instanceof Malformed) bad = e.layer;
      else if (e instanceof Truncated) trunc = true;
      else if (e instanceof RangeError) bad = m.proto || 'Frame';
      else throw e;
    }
    if (bad) {
      m.error = true; m.errKind = 'Malformed'; m.retrans = false; m.info = '[Malformed Packet: ' + bad + ']';
      if (tree) c.root.add('[Malformed Packet: ' + bad + ']', 'The packet is shorter than the protocol requires', 0, 0, { err: true });
    } else if (trunc) {
      m.info = (m.info || m.proto || 'Frame') + ' [Packet size limited during capture]';
    }
    if (!m.proto) m.proto = 'Unknown';
    if (!m.info) m.info = m.proto;

    if (tree) {
      const fr = new Node('Frame ' + pkt.no + ': ' + pkt.origLen + ' bytes on wire (' + pkt.origLen * 8 + ' bits), ' +
        pkt.capLen + ' bytes captured (' + pkt.capLen * 8 + ' bits)', '', 0, d.length);
      fr.parent = c.root;
      if (pkt.showIface && pkt.iface !== undefined) {
        fr.add('Interface', pkt.iface + ': ' + (LINKTYPES[pkt.link] || 'Link type ' + pkt.link), 0, 0);
      }
      fr.add('Arrival Time', fmtAbs(pkt), 0, 0);
      fr.add('Epoch Time', pkt.sec + '.' + String(pkt.nsec).padStart(9, '0') + ' seconds', 0, 0);
      fr.add('Time since first packet', pkt.rel_t.toFixed(9) + ' seconds', 0, 0);
      fr.add('Frame Number', pkt.no, 0, 0);
      fr.add('Frame Length', pkt.origLen + ' bytes (' + pkt.origLen * 8 + ' bits)', 0, 0);
      fr.add('Capture Length', pkt.capLen + ' bytes (' + pkt.capLen * 8 + ' bits)', 0, 0);
      fr.add('Protocols in frame', m.protos.slice(1).join(':'), 0, 0);
      c.root.children.unshift(fr);
    }
    return { m, root: c.root };
  }

  /* ------------------------------ link layers ------------------------------ */
  function linkLayer(c) {
    const { d, dv, m } = c, link = c.pkt.link;
    if (link === 1) return ethernet(c, 0);
    if (link === 101 || link === 12 || link === 228 || link === 229) {
      const v = d.length ? d[0] >> 4 : 0;
      if (v === 4) return ipv4(c, 0);
      if (v === 6) return ipv6(c, 0);
    } else if (link === 0 || link === 108) {
      need(c, 0, 4, 'Loopback');
      let fam = dv.getUint32(0, true);
      if (fam > 0xffff) fam = dv.getUint32(0, false);
      c.root.add('Null/Loopback', 'Family: ' + fam, 0, 4);
      m.protos.push('null');
      if (fam === 2) return ipv4(c, 4);
      if (fam === 24 || fam === 28 || fam === 30) return ipv6(c, 4);
    } else if (link === 113) {
      need(c, 0, 16, 'Linux cooked capture');
      const type = dv.getUint16(14);
      const n = c.root.add('Linux cooked capture v1', '', 0, 16);
      n.add('Packet type', dv.getUint16(0), 0, 2);
      n.add('Link-layer address length', dv.getUint16(4), 4, 2);
      n.add('Protocol', (ETH_TYPES[type] || 'Unknown') + ' (' + hex(type, 4) + ')', 14, 2);
      m.protos.push('sll');
      return etherPayload(c, type, 16);
    }
    m.proto = 'Unknown';
    m.info = 'Unsupported link type ' + link;
  }

  function etherPayload(c, type, o) {
    if (type === 0x0800) return ipv4(c, o);
    if (type === 0x0806) return arp(c, o);
    if (type === 0x86dd) return ipv6(c, o);
    c.m.proto = ETH_TYPES[type] || 'Ethernet';
    c.m.info = 'Ethertype ' + hex(type, 4) + ', ' + (c.d.length - o) + ' bytes of payload';
    if (c.tree && c.d.length > o) c.root.add('Data (' + (c.d.length - o) + ' bytes)', '', o, c.d.length - o);
  }

  function ethernet(c, o) {
    need(c, o, 14, 'Ethernet');
    const { d, dv, m } = c;
    m.ethDst = mac(d, o); m.ethSrc = mac(d, o + 6);
    let type = dv.getUint16(o + 12), hl = 14;
    /* stacked tags: 802.1Q (0x8100), 802.1ad provider bridging (0x88a8) and the legacy 0x9100 QinQ tag */
    const vlans = [];
    while ((type === 0x8100 || type === 0x88a8 || type === 0x9100) && vlans.length < 4) {
      need(c, o, hl + 4, '802.1Q');
      const tci = dv.getUint16(o + hl);
      vlans.push({ tpid: type, pcp: tci >> 13, dei: (tci >> 12) & 1, vid: tci & 0xfff });
      type = dv.getUint16(o + hl + 2);
      hl += 4;
    }
    if (vlans.length) { m.vlans = vlans; m.vlan = vlans[vlans.length - 1].vid; m.vlanStack = vlans.map((v) => v.vid); }
    m.src = m.ethSrc; m.dst = m.ethDst === BCAST ? 'Broadcast' : m.ethDst;
    m.proto = 'Ethernet'; m.protos.push('eth');
    const n = c.root.add('Ethernet II, Src: ' + m.ethSrc + ', Dst: ' + m.ethDst, '', o, hl);
    n.add('Destination', m.ethDst + (m.ethDst === BCAST ? ' (Broadcast)' : (d[o] & 1 ? ' (Multicast)' : '')), o, 6);
    n.add('Source', m.ethSrc, o + 6, 6);
    vlans.forEach((v, i) => {
      const at = o + 12 + i * 4;
      const label = v.tpid === 0x88a8 ? '802.1ad Provider Bridging (QinQ)' : v.tpid === 0x9100 ? '802.1Q legacy QinQ tag' : '802.1Q Virtual LAN';
      const vn = n.add(label + ', PRI: ' + v.pcp + ', DEI: ' + v.dei + ', ID: ' + v.vid, '', at, 4);
      vn.add('Type', (ETH_TYPES[v.tpid] || 'Unknown') + ' (' + hex(v.tpid, 4) + ')', at, 2);
      vn.add('Priority', v.pcp, at + 2, 2);
      vn.add('DEI', v.dei, at + 2, 2);
      vn.add('VLAN ID', v.vid, at + 2, 2);
    });
    if (type <= 1500) { m.proto = '802.3'; m.info = 'IEEE 802.3 frame, length ' + type; n.add('Length', type, o + hl - 2, 2); return; }
    n.add('Type', (ETH_TYPES[type] || 'Unknown') + ' (' + hex(type, 4) + ')', o + hl - 2, 2);
    etherPayload(c, type, o + hl);
  }

  function arp(c, o) {
    need(c, o, 28, 'ARP');
    const { d, dv, m } = c;
    const hw = dv.getUint16(o), pt = dv.getUint16(o + 2), op = dv.getUint16(o + 6);
    const sha = mac(d, o + 8), spa = ip4(d, o + 14), tha = mac(d, o + 18), tpa = ip4(d, o + 24);
    m.proto = 'ARP'; m.protos.push('arp');
    if (m.ethDst === BCAST) m.dst = 'Broadcast';
    m.arp = { op, sha, spa, tha, tpa, grat: (op === 1 || op === 2) && spa === tpa };
    if (op === 1) m.info = spa === tpa ? 'Gratuitous ARP for ' + tpa + ' (Request)' : 'Who has ' + tpa + '? Tell ' + spa;
    else if (op === 2) m.info = spa === tpa ? 'Gratuitous ARP: ' + spa + ' announces itself at ' + sha : spa + ' is at ' + sha;
    else m.info = 'ARP opcode ' + op;
    const n = c.root.add('Address Resolution Protocol (' + (op === 1 ? 'request' : op === 2 ? 'reply' : 'opcode ' + op) + ')', '', o, 28);
    n.add('Hardware type', (hw === 1 ? 'Ethernet' : 'Unknown') + ' (' + hw + ')', o, 2);
    n.add('Protocol type', (ETH_TYPES[pt] || 'Unknown') + ' (' + hex(pt, 4) + ')', o + 2, 2);
    n.add('Hardware size', d[o + 4], o + 4, 1);
    n.add('Protocol size', d[o + 5], o + 5, 1);
    n.add('Opcode', (op === 1 ? 'request' : op === 2 ? 'reply' : 'unknown') + ' (' + op + ')', o + 6, 2);
    n.add('Sender MAC address', sha, o + 8, 6);
    n.add('Sender IP address', spa, o + 14, 4);
    n.add('Target MAC address', tha, o + 18, 6);
    n.add('Target IP address', tpa, o + 24, 4);
    if (m.arp.grat) n.add('Gratuitous ARP', 'Announces or defends an address instead of answering a question', o, 0);
    if (m.arp.conflict) n.add('Address conflict', spa + ' is also claimed by ' + m.arp.conflict, o + 8, 12);
  }

  /* ---------------------------------- IPv4 --------------------------------- */
  function ipv4(c, o) {
    need(c, o, 20, 'IPv4');
    const { d, dv, m } = c;
    const ihl = (d[o] & 15) * 4;
    if ((d[o] >> 4) !== 4 || ihl < 20) throw new Malformed('IPv4');
    need(c, o, ihl, 'IPv4');
    const total = dv.getUint16(o + 2), id = dv.getUint16(o + 4), ff = dv.getUint16(o + 6);
    const ttl = d[o + 8], pr = d[o + 9], ck = dv.getUint16(o + 10);
    if (total < ihl) throw new Malformed('IPv4');
    const src = ip4(d, o + 12), dst = ip4(d, o + 16);
    m.ipv = 4; m.ipSrc = src; m.ipDst = dst; m.src = src; m.dst = dst; m.ttl = ttl; m.proto = 'IPv4'; m.protos.push('ip');
    c.ipv = 4; c.addrOff = o + 12;
    const end = Math.min(o + total, d.length);
    const off = (ff & 0x1fff) * 8, mf = (ff >> 13) & 1;
    /* Fragmented IPv4 is only visible if the offset and the more flag are kept: a later piece
       carries no transport header, and a datagram is only whole once a piece with more=0 arrives. */
    if (off !== 0 || mf) m.frag = { offset: off, more: mf, id: id, v: 4 };
    const pname = IP_PROTOS[pr] || 'Protocol ' + pr;

    if (c.tree) {
      const n = c.root.add('Internet Protocol Version 4, Src: ' + src + ', Dst: ' + dst, '', o, ihl);
      n.add(bits(d[o], 0xf0, 8) + ' = Version: 4', '', o, 1);
      n.add(bits(d[o], 0x0f, 8) + ' = Header Length: ' + ihl + ' bytes (' + ihl / 4 + ')', '', o, 1);
      n.add('Differentiated Services Field', hex(d[o + 1]) + ' (DSCP ' + (d[o + 1] >> 2) + ', ECN ' + (d[o + 1] & 3) + ')', o + 1, 1);
      n.add('Total Length', total, o + 2, 2);
      n.add('Identification', hex(id, 4) + ' (' + id + ')', o + 4, 2);
      const fl = n.add('Flags', hex(ff >> 8) + (ff & 0x4000 ? ', Don\'t fragment' : '') + (mf ? ', More fragments' : ''), o + 6, 1);
      fl.add(bits(ff, 0x8000, 16) + ' = Reserved bit: ' + ((ff >> 15) & 1 ? 'Set' : 'Not set'), '', o + 6, 1, { bit: true });
      fl.add(bits(ff, 0x4000, 16) + ' = Don\'t fragment: ' + ((ff >> 14) & 1 ? 'Set' : 'Not set'), '', o + 6, 1, { bit: true });
      fl.add(bits(ff, 0x2000, 16) + ' = More fragments: ' + (mf ? 'Set' : 'Not set'), '', o + 6, 1, { bit: true });
      n.add('Fragment Offset', off, o + 6, 2);
      n.add('Time to Live', ttl, o + 8, 1);
      n.add('Protocol', pname + ' (' + pr + ')', o + 9, 1);
      const okc = csum(d, o, o + ihl) === 0xffff;
      n.add('Header Checksum', hex(ck, 4) + (okc ? ' [correct]' : ' [incorrect]'), o + 10, 2, okc ? null : { err: true });
      n.add('Source Address', src, o + 12, 4);
      n.add('Destination Address', dst, o + 16, 4);
      if (ihl > 20) {
        const on = n.add('Options', (ihl - 20) + ' bytes', o + 20, ihl - 20);
        ip4opts(c, on, o + 20, ihl - 20, end);
      }
    }
    if (off || mf) { m.info = 'Fragmented IP protocol (proto=' + pname + ' ' + pr + ', off=' + off + ', ID=' + hex(id, 4) + ')'; return; }
    /* read the options before the transport layer: a payload the decoder rejects should not
       hide the header fields that came before it */
    if (ihl > 20) ip4opts(c, null, o + 20, ihl - 20, end);
    l4(c, pr, o + ihl, end);
    if (m.ip4opts) m.info = (m.info || '') + ' [IPv4 options: ' + m.ip4opts.map(function (x) { return x.name; }).join(', ') + ']';
  }

  /* IPv4 options sit between the address fields and the payload and are almost never used on
     the open internet, which is exactly why they are worth reading: a record route lists the
     routers a packet went through, and a source route is a packet telling routers where to send
     it, which most networks drop and attackers try anyway. */
  function ip4opts(c, node, o, len, end) {
    const { d, dv, m } = c;
    const stub = { add: function () { return stub; }, label: '' };
    const top = node || stub;
    const NAME = { 0: 'End of Option List', 1: 'No Operation', 7: 'Record Route', 68: 'Timestamp', 130: 'Security',
      131: 'Loose Source Route', 136: 'Stream ID', 137: 'Strict Source Route', 148: 'Router Alert', 82: 'CIPSO' };
    const list = [];
    let p = o;
    const stop = o + len;
    while (p < stop && p < end) {
      const t = d[p];
      if (t === 0) { top.add('End of Option List', '', p, 1); list.push({ type: 0, name: NAME[0], len: 1 }); break; }
      if (t === 1) { top.add('No Operation', '', p, 1); list.push({ type: 1, name: NAME[1], len: 1 }); p++; continue; }
      if (p + 2 > end) break;
      const l = d[p + 1];
      if (l < 2 || p + l > stop || p + l > end) {
        top.add('Option ' + t + ', bad length ' + l, '', p, Math.min(stop - p, end - p), { err: true });
        list.push({ type: t, name: NAME[t] || ('Option ' + t), len: l, bad: true });
        break;
      }
      const name = NAME[t] || ('Option ' + t);
      const opt = { type: t, name: name, len: l };
      const on = top.add(name, l + ' bytes', p, l) || stub;
      if ((t === 7 || t === 131 || t === 137) && l >= 3) {
        const ptr = d[p + 2], addrs = [];
        for (let q = p + 3; q + 4 <= p + l; q += 4) addrs.push(ip4(d, q));
        opt.addrs = addrs; opt.pointer = ptr;
        on.add('Length', l, p + 1, 1);
        on.add('Pointer', ptr, p + 2, 1);
        addrs.forEach(function (a, i) { on.add('Route address ' + (i + 1), a, p + 3 + i * 4, 4); });
        on.label = name + ': ' + (addrs.length ? addrs.join(' -> ') : 'empty');
      } else if (t === 68 && l >= 4) {
        const ptr = d[p + 2], fl = d[p + 3], oflw = fl >> 4, flag = fl & 15, entries = [];
        on.add('Length', l, p + 1, 1);
        on.add('Pointer', ptr, p + 2, 1);
        on.add('Overflow', oflw, p + 3, 1);
        on.add('Flag', flag === 0 ? 'timestamps only' : flag === 1 ? 'address and timestamp' : flag === 3 ? 'prespecified addresses' : 'flag ' + flag, p + 3, 1);
        let q = p + 4;
        if (flag === 0) { while (q + 4 <= p + l) { const ts = dv.getUint32(q); entries.push({ ts: ts }); on.add('Timestamp ' + entries.length, ts + ' ms', q, 4); q += 4; } }
        else { while (q + 8 <= p + l) { entries.push({ addr: ip4(d, q), ts: dv.getUint32(q + 4) }); on.add('Address and timestamp ' + entries.length, ip4(d, q) + ' at ' + dv.getUint32(q + 4) + ' ms', q, 8); q += 8; } }
        opt.entries = entries; opt.flag = flag; opt.pointer = ptr; opt.overflow = oflw;
        on.label = name + ': ' + entries.length + (entries.length === 1 ? ' entry' : ' entries');
      } else if (t === 148 && l >= 4) {
        const v = dv.getUint16(p + 2);
        on.add('Length', l, p + 1, 1);
        on.add('Router alert', v + (v === 0 ? ' (multicast listener)' : v === 1 ? ' (RSVP)' : v === 2 ? ' (active networks)' : ''), p + 2, 2);
        opt.value = v;
      } else {
        on.add('Length', l, p + 1, 1);
        if (l > 2) on.add('Data', hex(dv.getUint16(p + 2), 4) + (l > 4 ? '…' : ''), p + 2, Math.min(l - 2, 2));
      }
      list.push(opt);
      p += l;
    }
    if (list.length) {
      m.ip4opts = list;
      const unusual = list.some(function (x) { return x.type === 131 || x.type === 137; });
      if (unusual) { m.warn = true; m.warnKind = 'source route'; }
    }
    return list;
  }

  /* ---------------------------------- IPv6 --------------------------------- */
  function ipv6(c, o) {
    need(c, o, 40, 'IPv6');
    const { d, dv, m } = c;
    if ((d[o] >> 4) !== 6) throw new Malformed('IPv6');
    const pl = dv.getUint16(o + 4);
    let nh = d[o + 6];
    const src = ip6(d, o + 8), dst = ip6(d, o + 24);
    m.ipv = 6; m.ipSrc = src; m.ipDst = dst; m.src = src; m.dst = dst; m.ttl = d[o + 7]; m.proto = 'IPv6'; m.protos.push('ipv6');
    c.ipv = 6; c.addrOff = o + 8;
    const end = pl === 0 ? d.length : Math.min(o + 40 + pl, d.length);
    if (c.tree) {
      const n = c.root.add('Internet Protocol Version 6, Src: ' + src + ', Dst: ' + dst, '', o, 40);
      n.add(bits(d[o], 0xf0, 8) + ' = Version: 6', '', o, 1);
      n.add('Traffic Class', hex(((d[o] & 15) << 4) | (d[o + 1] >> 4)), o, 2);
      n.add('Flow Label', hex(dv.getUint32(o) & 0xfffff, 5), o + 1, 3);
      n.add('Payload Length', pl, o + 4, 2);
      n.add('Next Header', (IP_PROTOS[nh] || 'Unknown') + ' (' + nh + ')', o + 6, 1);
      n.add('Hop Limit', d[o + 7], o + 7, 1);
      n.add('Source Address', src, o + 8, 16);
      n.add('Destination Address', dst, o + 24, 16);
    }
    let p = o + 40, guard = 0;
    m.ext = [];
    /* The extension chain is walked one header at a time. A routing header says how many
       segments are left, a fragment header says where the piece belongs, and the options
       headers carry router alerts - each is read where it sits. */
    while ((nh === 0 || nh === 43 || nh === 60 || nh === 44 || nh === 51) && p + 8 <= end && guard++ < 8) {
      const len = nh === 44 ? 8 : nh === 51 ? (d[p + 1] + 2) * 4 : (d[p + 1] + 1) * 8;
      const names = { 0: 'Hop-by-Hop Options', 43: 'Routing Header', 60: 'Destination Options', 44: 'Fragment Header', 51: 'Authentication Header' };
      const en = c.root.add('IPv6 ' + names[nh], '', p, len);
      en.add('Next Header', (IP_PROTOS[d[p]] || 'Unknown') + ' (' + d[p] + ')', p, 1);
      const rec = { type: nh, name: names[nh].replace(' Options', '').replace(' Header', ''), len: len, segments: null, alert: null, frag: null, routes: 0 };
      if (nh === 43) {
        const rt = d[p + 2], seg = d[p + 3];
        const rtName = rt === 0 ? 'Source Route (0)' : rt === 2 ? 'Type 2 Routing (2)' : rt === 4 ? 'Segment Routing (4)' : 'Type ' + rt;
        en.add('Routing type', rtName, p + 2, 1);
        en.add('Segments left', seg, p + 3, 1);
        const addrs = [];
        for (let q = p + 8; q + 16 <= p + len; q += 16) addrs.push(ip6(d, q));
        addrs.forEach((a, i) => en.add('Address ' + (i + 1), a, p + 8 + i * 16, 16));
        rec.segments = seg;
        rec.routes = addrs.length;
        /* A type 0 routing header carries a list of addresses the packet must visit. It was
           deprecated because it lets a sender choose the path, so it is worth a warning. */
        if (rt === 0) { m.warn = true; m.warnKind = 'IPv6 source route'; }
      } else if (nh === 44) {
        const off = dv.getUint16(p + 2), more = off & 1, offBytes = (off >> 3) * 8, id = dv.getUint32(p + 4);
        en.add('Fragment offset', offBytes + ' bytes', p + 2, 2);
        en.add('More fragments', more ? 'Yes' : 'No', p + 3, 1);
        en.add('Identification', hex(id, 8), p + 4, 4);
        rec.frag = { offset: offBytes, more: more, id: id };
        /* the first piece of a fragmented datagram carries more=1 and offset 0; without this it
           would look like an ordinary packet and the datagram would count one piece short */
        if (more && offBytes === 0) m.frag = rec.frag;
        if (offBytes !== 0) {
          m.frag = rec.frag;
          m.ext.push(rec);
          m.info = 'Fragmented IPv6 protocol (off=' + offBytes + ')';
          return;
        }
      } else if (nh === 0 || nh === 60) {
        const optNames = { 0: 'Pad1', 1: 'PadN', 5: 'Router Alert', 99: 'MPL', 194: 'Jumbo Payload', 201: 'Home Address' };
        let q = p + 2;
        while (q < p + len) {
          const ot = d[q];
          if (ot === 0) { q++; continue; }
          if (q + 1 >= p + len) break;
          const ol = d[q + 1];
          if (q + 2 + ol > p + len) { en.add('Option ' + ot + ' (truncated)', ol + ' bytes claimed, ' + (p + len - q - 2) + ' present', q, p + len - q); break; }
          let shown = ol <= 4 ? Array.from(d.subarray(q + 2, q + 2 + ol), (b) => hex(b, 2)).join(' ') : ol + ' bytes';
          if (ot === 5 && ol === 2) {
            const v = dv.getUint16(q + 2);
            shown = 'value ' + v + (v === 0 ? ' (multicast listener)' : v === 1 ? ' (RSVP)' : v === 2 ? ' (active networks)' : '');
            rec.alert = v;
          }
          en.add(optNames[ot] || ('Option ' + ot), shown, q, 2 + ol);
          q += 2 + ol;
        }
      }
      m.ext.push(rec);
      nh = d[p]; p += len;
    }
    l4(c, nh, p, end);
  }

  function l4(c, pr, o, end) {
    const m = c.m;
    if (pr === 6) return tcp(c, o, end);
    if (pr === 17) return udp(c, o, end);
    if (pr === 1) return icmp(c, o, end);
    if (pr === 58) return icmpv6(c, o, end);
    m.proto = IP_PROTOS[pr] || 'IPv' + m.ipv;
    m.info = (IP_PROTOS[pr] || 'Protocol ' + pr) + ', ' + Math.max(0, end - o) + ' bytes of payload';
    if (c.tree && end > o) c.root.add('Payload (' + (end - o) + ' bytes)', '', o, end - o);
  }

  function pseudoSum(c, proto, len) {
    let s = 0;
    const n = c.ipv === 4 ? 8 : 32;
    for (let i = 0; i < n; i += 2) s += (c.d[c.addrOff + i] << 8) | c.d[c.addrOff + i + 1];
    return s + proto + len;
  }
  const fullFrame = (c) => c.pkt.capLen === c.pkt.origLen;

  /* BER (ASN.1) is how SNMP is written on the wire: tag, length, value, all nested. */
  function berTlv(d, p, end) {
    if (p + 2 > end) return null;
    const tag = d[p];
    let len = d[p + 1], vs = p + 2;
    if (len & 0x80) {
      const n = len & 0x7f;
      if (n < 1 || n > 3 || vs + n > end) return null;
      len = 0;
      for (let i = 0; i < n; i++) len = (len << 8) | d[vs + i];
      vs += n;
    }
    const ve = vs + len;
    if (ve > end) return null;
    return { tag, start: p, vstart: vs, vend: ve, next: ve };
  }

  function berInt(d, t) {
    let v = 0;
    for (let i = t.vstart; i < t.vend; i++) v = (v << 8) | d[i];
    return v;
  }

  /* ---------------------------------- ICMP --------------------------------- */
  /* An ICMP error carries the start of the packet that caused it. Reading it is what
     turns "destination unreachable" into "the DNS query to 8.8.8.8:53 never left". */
  function icmpOrig(c, o, end) {
    const { d, dv } = c;
    if (end - o < 20) return null;
    if ((d[o] >> 4) !== 4) return null;
    const ihl = (d[o] & 15) * 4;
    if (ihl < 20 || o + ihl > end) return null;
    const proto = d[o + 9];
    const out = { src: ip4(d, o + 12), dst: ip4(d, o + 16), proto, len: dv.getUint16(o + 2) };
    const t = o + ihl;
    if ((proto === 6 || proto === 17) && t + 4 <= end) {
      out.sp = dv.getUint16(t);
      out.dp = dv.getUint16(t + 2);
      if (proto === 6 && t + 14 <= end) out.flags = d[t + 13];
    }
    return out;
  }

  function icmp(c, o, end) {
    need(c, o, 4, 'ICMP', end);
    const { d, dv, m } = c;
    const type = d[o], code = d[o + 1], ck = dv.getUint16(o + 2);
    const T = { 0: 'Echo (ping) reply', 3: 'Destination unreachable', 4: 'Source quench', 5: 'Redirect', 8: 'Echo (ping) request', 9: 'Router advertisement', 10: 'Router solicitation', 11: 'Time-to-live exceeded', 12: 'Parameter problem', 13: 'Timestamp request', 14: 'Timestamp reply' };
    const U = { 0: 'Network unreachable', 1: 'Host unreachable', 2: 'Protocol unreachable', 3: 'Port unreachable', 4: 'Fragmentation needed', 5: 'Source route failed', 13: 'Communication administratively filtered' };
    const name = T[type] || 'Type ' + type;
    m.proto = 'ICMP'; m.l4 = 'icmp'; m.protos.push('icmp');
    m.icmp = { type, code, name, orig: null };
    const n = c.root.add('Internet Control Message Protocol', '', o, end - o);
    n.add('Type', type + ' (' + name + ')', o, 1);
    const RC = { 0: 'Redirect for network', 1: 'Redirect for host', 2: 'Redirect for TOS and network', 3: 'Redirect for TOS and host' };
    n.add('Code', code + (type === 3 && U[code] ? ' (' + U[code] + ')' : type === 5 && RC[code] ? ' (' + RC[code] + ')' : ''), o + 1, 1);
    if (type === 5 && end - o >= 8) {
      /* A redirect tells the host to send this destination through another router. The router
         named here is never authenticated, so a forged one quietly reroutes the traffic. */
      const gw = ip4(d, o + 4);
      m.icmp.gw = gw; m.icmp.rtype = RC[code] || ('Code ' + code);
      n.add('Gateway address', gw, o + 4, 4);
      m.warn = true; m.warnKind = 'ICMP redirect';
    }
    if (c.tree) {
      const ok = fullFrame(c) ? csum(d, o, end) === 0xffff : null;
      n.add('Checksum', hex(ck, 4) + (ok === null ? '' : ok ? ' [correct]' : ' [incorrect]'), o + 2, 2);
    }
    if ((type === 0 || type === 8) && end - o >= 8) {
      const id = dv.getUint16(o + 4), sq = dv.getUint16(o + 6);
      n.add('Identifier (BE)', id + ' (' + hex(id, 4) + ')', o + 4, 2);
      n.add('Sequence Number (BE)', sq + ' (' + hex(sq, 4) + ')', o + 6, 2);
      if (end > o + 8) n.add('Data (' + (end - o - 8) + ' bytes)', ascii(d, o + 8, Math.min(end, o + 24)), o + 8, end - o - 8);
      m.info = name + '  id=' + hex(id, 4) + ', seq=' + sq + '/' + swap16(sq) + ', ttl=' + m.ttl;
    } else {
      m.info = name + (type === 3 && U[code] ? ' (' + U[code] + ')' : '');
      if (type === 5 && m.icmp.gw) m.info = 'Redirect to ' + m.icmp.gw + ' (' + m.icmp.rtype + ')';
      if (type === 3 || type === 11 || type === 12 || type === 5) {
        if (type !== 5) { m.error = true; m.errKind = 'ICMP'; }
        if (end > o + 8) {
          n.add('Original packet header and data (' + (end - o - 8) + ' bytes)', '', o + 8, end - o - 8);
          const oi = icmpOrig(c, o + 8, end);
          if (oi) {
            m.icmp.orig = oi;
            const pn = IP_PROTOS[oi.proto] || ('protocol ' + oi.proto);
            n.add('Original packet: ' + pn + ', ' + oi.src + (oi.sp !== undefined ? ':' + oi.sp : '') + ' -> ' + oi.dst + (oi.dp !== undefined ? ':' + oi.dp : ''), '', o + 8, Math.min(ihlOf(c, o + 8), end - o - 8));
            m.info += ' for ' + oi.src + (oi.sp !== undefined ? ':' + oi.sp : '') + ' -> ' + oi.dst + (oi.dp !== undefined ? ':' + oi.dp : '');
          }
        }
      }
    }
  }

  function ihlOf(c, o) { return ((c.d[o] & 15) * 4) || 20; }

  /* The quoted packet in an ICMPv6 error is an IPv6 header, an optional extension chain and
     the start of the transport header. Only the first few bytes are guaranteed. */
  function icmp6Orig(c, o, end) {
    const { d, dv } = c;
    if (end - o < 40 || (d[o] >> 4) !== 6) return null;
    const pl = dv.getUint16(o + 4);
    let nh = d[o + 6];
    const out = { src: ip6(d, o + 8), dst: ip6(d, o + 24), proto: nh, len: pl };
    let p = o + 40, guard = 0;
    while ((nh === 0 || nh === 43 || nh === 60 || nh === 44 || nh === 51) && p + 8 <= end && guard++ < 8) {
      const len = nh === 44 ? 8 : nh === 51 ? (d[p + 1] + 2) * 4 : (d[p + 1] + 1) * 8;
      nh = d[p]; p += len;
    }
    out.proto = nh;
    if ((nh === 6 || nh === 17) && p + 4 <= end) {
      out.sp = dv.getUint16(p);
      out.dp = dv.getUint16(p + 2);
      if (nh === 6 && p + 14 <= end) out.flags = d[p + 13];
    }
    return out;
  }

  function icmpv6(c, o, end) {
    need(c, o, 4, 'ICMPv6', end);
    const { d, dv, m } = c;
    const type = d[o], code = d[o + 1];
    const T = { 1: 'Destination Unreachable', 2: 'Packet Too Big', 3: 'Time Exceeded', 4: 'Parameter Problem', 128: 'Echo (ping) request', 129: 'Echo (ping) reply', 133: 'Router Solicitation', 134: 'Router Advertisement', 135: 'Neighbor Solicitation', 136: 'Neighbor Advertisement' };
    const name = T[type] || 'Type ' + type;
    m.proto = 'ICMPv6'; m.l4 = 'icmp'; m.protos.push('icmpv6');
    const n = c.root.add('Internet Control Message Protocol v6', '', o, end - o);
    n.add('Type', name + ' (' + type + ')', o, 1);
    n.add('Code', code, o + 1, 1);
    if (c.tree && fullFrame(c)) {
      const ok = csum(d, o, end, pseudoSum(c, 58, end - o)) === 0xffff;
      n.add('Checksum', hex(dv.getUint16(o + 2), 4) + (ok ? ' [correct]' : ' [incorrect]'), o + 2, 2);
    }
    m.info = name;
    m.icmp6 = { type, code, name, target: '', mac: '', flags: 0, router: null, orig: null, reason: '', mtu: null };
    if ((type === 135 || type === 136) && end - o >= 24) {
      const tgt = ip6(d, o + 8);
      n.add('Target Address', tgt, o + 8, 16);
      m.icmp6.target = tgt;
      if (type === 136) {
        const fl = dv.getUint32(o + 4);
        m.icmp6.flags = (fl >>> 29) & 7;
        const fn = n.add('Flags', hex(fl >>> 29, 1) + ' (Router ' + ((fl >>> 31) & 1) + ', Solicited ' + ((fl >>> 30) & 1) + ', Override ' + ((fl >>> 29) & 1) + ')', '', o + 4, 1);
        fn.add('Router', (fl >>> 31) & 1 ? 'Set: the sender is a router' : 'Not set', '', o + 4, 1);
        fn.add('Solicited', (fl >>> 30) & 1 ? 'Set: answers a solicitation' : 'Not set: unsolicited', '', o + 4, 1);
        fn.add('Override', (fl >>> 29) & 1 ? 'Set: replace the cached address' : 'Not set', '', o + 4, 1);
      }
      const macA = icmp6Opt(c, n, o + 24, end, type === 135 ? 1 : 2);
      if (macA) m.icmp6.mac = macA;
      m.info = name + (type === 135 ? ' for ' : ' ') + tgt + (macA ? ' at ' + macA : '');
    } else if (type === 134 && end - o >= 16) {
      const hop = d[o + 4], fl = d[o + 5], life = dv.getUint16(o + 6);
      n.add('Cur hop limit', hop, o + 4, 1);
      n.add('Flags', hex(fl, 2) + ' (Managed ' + ((fl >>> 7) & 1) + ', Other ' + ((fl >>> 6) & 1) + ')', o + 5, 1);
      n.add('Router lifetime', life + ' seconds', o + 6, 2);
      n.add('Reachable time', dv.getUint32(o + 8) + ' ms', o + 8, 4);
      n.add('Retrans timer', dv.getUint32(o + 12) + ' ms', o + 12, 4);
      const ra = { prefixes: [], mtu: null, dns: [], routes: [] };
      const macB = icmp6Opt(c, n, o + 16, end, 1, ra);
      m.icmp6.router = { hop, lifetime: life, managed: (fl >>> 7) & 1, mac: macB || '', prefixes: ra.prefixes, mtu: ra.mtu, dns: ra.dns, routes: ra.routes };
      m.icmp6.mac = macB || '';
      m.info = name + ' hop limit=' + hop + ', lifetime=' + life + 's' +
        (macB ? ', from ' + macB : '') +
        (ra.prefixes.length ? ', ' + ra.prefixes.length + ' prefix' + (ra.prefixes.length > 1 ? 'es' : '') + ' ' + ra.prefixes[0].prefix + '/' + ra.prefixes[0].plen : '') +
        (ra.mtu ? ', MTU ' + ra.mtu : '') +
        (ra.dns.length ? ', DNS ' + ra.dns[0].addr : '');
    } else if (type === 133 && end - o >= 8) {
      const macC = icmp6Opt(c, n, o + 8, end, 1);
      if (macC) { m.icmp6.mac = macC; m.info = name + ' from ' + macC; }
    } else if (type >= 1 && type <= 4 && end - o >= 8) {
      /* an ICMPv6 error quotes the packet that caused it: the router or host sends it back
         to the sender, so the useful pair is the original flow, not the one that complained */
      m.error = true; m.errKind = 'ICMPv6';
      const C6 = { 0: 'no route to destination', 1: 'administratively prohibited', 2: 'beyond scope of source address', 3: 'address unreachable', 4: 'port unreachable' };
      const T6 = { 0: 'hop limit exceeded in transit', 1: 'fragment reassembly time exceeded' };
      const P6 = { 0: 'erroneous header field', 1: 'unrecognised next header', 2: 'unrecognised IPv6 option' };
      if (type === 1) { n.add('Reason', C6[code] || ('code ' + code), o + 1, 1); m.icmp6.reason = C6[code] || ('code ' + code); }
      else if (type === 2) { const mtu = dv.getUint32(o + 4); n.add('MTU', mtu, o + 4, 4); m.icmp6.mtu = mtu; m.icmp6.reason = 'packet too big'; }
      else if (type === 3) { n.add('Reason', T6[code] || ('code ' + code), o + 1, 1); m.icmp6.reason = T6[code] || ('code ' + code); }
      else { const ptr = dv.getUint32(o + 4); n.add('Pointer', ptr, o + 4, 4); n.add('Reason', P6[code] || ('code ' + code), o + 1, 1); m.icmp6.reason = P6[code] || ('code ' + code); }
      const why = (m.icmp6.reason || ('code ' + code)) + (m.icmp6.mtu ? ', MTU ' + m.icmp6.mtu : '');
      if (end > o + 8) {
        n.add('Original packet (' + (end - o - 8) + ' bytes)', '', o + 8, end - o - 8);
        const oi = icmp6Orig(c, o + 8, end);
        if (oi) {
          m.icmp6.orig = oi;
          const pn = IP_PROTOS[oi.proto] || ('protocol ' + oi.proto);
          n.add('Original packet: ' + pn + ', ' + oi.src + (oi.sp !== undefined ? ':' + oi.sp : '') + ' -> ' + oi.dst + (oi.dp !== undefined ? ':' + oi.dp : ''), '', o + 8, Math.min(40, end - o - 8));
          m.info = name + ' (' + why + ') for ' + oi.src + (oi.sp !== undefined ? ':' + oi.sp : '') + ' -> ' + oi.dst + (oi.dp !== undefined ? ':' + oi.dp : '');
        } else m.info = name + ' (' + why + ')';
      }
    } else if ((type === 130 || type === 131 || type === 132 || type === 143) && end - o >= 24) {
      /* MLD is how IPv6 tracks multicast membership: a router asks who is listening to a group
         and the hosts answer, join and leave. The messages look like bare ICMPv6 numbers, so a
         capture that is full of them reads as noise until the group and the record type show. */
      const grp = ip6(d, o + 8);
      const mld = { type, code, group: grp, maxDelay: 0, v2: false, records: [], qrv: 0, qqic: 0, suppress: 0 };
      if (type === 130) {
        mld.maxDelay = dv.getUint16(o + 4);
        n.add('Maximum response delay', mld.maxDelay + ' ms', o + 4, 2);
        n.add('Multicast address', grp, o + 8, 16);
        /* an MLDv1 query stops after the address; MLDv2 appends the flags and a source list */
        if (end - o >= 28) {
          const sup = (d[o + 24] >> 3) & 1, qrv = d[o + 24] & 7, qqic = d[o + 25], nsrc = dv.getUint16(o + 26);
          mld.v2 = true; mld.qrv = qrv; mld.qqic = qqic; mld.suppress = sup;
          n.add('Suppress flag', sup ? 'set: hosts skip their own reports' : 'not set', o + 24, 1);
          n.add('Querier robustness variable', qrv, o + 24, 1);
          n.add('Querier query interval', qqic + ' seconds', o + 25, 1);
          n.add('Number of sources', nsrc, o + 26, 2);
        }
        m.info = 'Multicast Listener Query for ' + grp + (mld.v2 ? ' (MLDv2)' : '');
      } else if (type === 143) {
        const cnt = dv.getUint16(o + 6);
        n.add('Number of records', cnt, o + 6, 2);
        const RT = { 1: 'allow', 2: 'block', 3: 'change to include', 4: 'change to exclude', 5: 'allow all sources', 6: 'block all sources' };
        let p = o + 8;
        for (let i = 0; i < cnt && p + 20 <= end; i++) {
          const rt = d[p], aux = d[p + 1], ns = dv.getUint16(p + 2), g = ip6(d, p + 4);
          mld.records.push({ type: rt, sources: ns, group: g });
          n.add('Record ' + (i + 1) + ': ' + (RT[rt] || ('record type ' + rt)) + ' ' + g + (ns ? ', ' + ns + ' source' + (ns === 1 ? '' : 's') : ''), '', p, Math.min(end - p, 20 + aux * 4 + ns * 16));
          p += 20 + aux * 4 + ns * 16;
        }
        if (mld.records.length) mld.group = mld.records[0].group;
        m.info = 'Multicast Listener Report v2 (' + cnt + (cnt === 1 ? ' record' : ' records') + ')' + (mld.records.length ? ' for ' + mld.records.map(function (r) { return r.group; }).join(', ') : '');
      } else {
        n.add('Multicast address', grp, o + 8, 16);
        m.info = (type === 131 ? 'Multicast Listener Report' : 'Multicast Listener Done') + ' for ' + grp;
      }
      m.mld = mld;
    } else if ((type === 128 || type === 129) && end - o >= 8) {
      const id = dv.getUint16(o + 4), sq = dv.getUint16(o + 6);
      n.add('Identifier', hex(id, 4), o + 4, 2);
      n.add('Sequence', sq, o + 6, 2);
      m.info = name + ' id=' + hex(id, 4) + ', seq=' + sq + ', hop limit=' + m.ttl;
    } else if (type >= 1 && type <= 4) { m.error = true; m.errKind = 'ICMP'; }
  }

  /* The link-layer address of an ICMPv6 neighbour message is an option, not a header field:
     type 1 for the sender, type 2 for the target, length in 8-byte units. */
  function icmp6Opt(c, n, p, end, want, out) {
    const { d, dv } = c;
    let macA = '';
    while (p + 8 <= end) {
      const t = d[p], len = d[p + 1] * 8;
      if (len <= 0) break;
      if (t === 1 || t === 2) {
        const hw = mac(d, p + 2);
        n.add((t === 1 ? 'Source' : 'Target') + ' link-layer address', hw, p, Math.min(len, end - p));
        if (t === want) macA = hw;
      } else if (t === 3 && len >= 32 && p + 32 <= end) {
        /* a router hands a host its prefix here: the address the host may form, how long it
           stays valid and preferred, and whether it is on-link and usable for autoconfiguration */
        const plen = d[p + 2], f = d[p + 3];
        const valid = dv.getUint32(p + 4), pref = dv.getUint32(p + 8), prefix = ip6(d, p + 16);
        const pn = n.add('Prefix information', prefix + '/' + plen, p, 32);
        pn.add('Prefix length', plen, p + 2, 1);
        const fl2 = pn.add('Flags', hex(f, 2) + ' (On-link ' + ((f >>> 7) & 1) + ', Autonomous ' + ((f >>> 6) & 1) + ')', p + 3, 1);
        fl2.add('On-link', (f >>> 7) & 1 ? 'Set: the prefix is on this link' : 'Not set', p + 3, 1);
        fl2.add('Autonomous', (f >>> 6) & 1 ? 'Set: hosts may form addresses from it' : 'Not set', p + 3, 1);
        pn.add('Valid lifetime', valid + ' seconds', p + 4, 4);
        pn.add('Preferred lifetime', pref + ' seconds', p + 8, 4);
        pn.add('Prefix', prefix, p + 16, 16);
        if (out) out.prefixes.push({ prefix, plen, valid, pref, onlink: (f >>> 7) & 1, auto: (f >>> 6) & 1 });
      } else if (t === 5 && len >= 8 && p + 8 <= end) {
        const mtu = dv.getUint32(p + 4);
        n.add('MTU', mtu + ' bytes', p + 4, 4);
        if (out) out.mtu = mtu;
      } else if (t === 25 && len >= 24 && p + 8 <= end) {
        /* RDNSS: the DNS servers a host should use, and how long the offer stands */
        const life2 = dv.getUint32(p + 4);
        const dn = n.add('Recursive DNS servers', life2 + ' seconds', p, Math.min(len, end - p));
        for (let q = p + 8; q + 16 <= p + len && q + 16 <= end; q += 16) {
          const a = ip6(d, q);
          dn.add('DNS server', a, q, 16);
          if (out) out.dns.push({ addr: a, lifetime: life2 });
        }
      } else if (t === 24 && len >= 8 && p + 8 <= end) {
        const plen = d[p + 2], prefB = (d[p + 3] >>> 3) & 3, rlife = dv.getUint32(p + 4);
        const rp = p + 24 <= end ? ip6(d, p + 8) : '';
        const rn = n.add('Route information', rp + '/' + plen, p, Math.min(len, end - p));
        rn.add('Prefix length', plen, p + 2, 1);
        rn.add('Preference', ['medium', 'high', 'low', 'reserved'][prefB], p + 3, 1);
        rn.add('Route lifetime', rlife + ' seconds', p + 4, 4);
        if (out) out.routes.push({ prefix: rp, plen, pref: prefB, lifetime: rlife });
      }
      p += len;
    }
    return macA;
  }

  /* ----------------------------------- UDP --------------------------------- */
  function udp(c, o, end) {
    need(c, o, 8, 'UDP', end);
    const { d, dv, m } = c;
    const sp = dv.getUint16(o), dp = dv.getUint16(o + 2), len = dv.getUint16(o + 4), ck = dv.getUint16(o + 6);
    if (len < 8) throw new Malformed('UDP');
    const pend = Math.min(end, o + len), plen = pend - o - 8;
    m.l4 = 'udp'; m.sp = sp; m.dp = dp; m.proto = 'UDP'; m.protos.push('udp');
    const n = c.root.add('User Datagram Protocol, Src Port: ' + sp + ', Dst Port: ' + dp, '', o, 8);
    n.add('Source Port', sp, o, 2);
    n.add('Destination Port', dp, o + 2, 2);
    n.add('Length', len, o + 4, 2);
    if (c.tree) {
      let note = '';
      if (ck === 0 && c.ipv === 4) note = ' [none]';
      else if (fullFrame(c) && o + len <= c.d.length) note = csum(d, o, o + len, pseudoSum(c, 17, len)) === 0xffff ? ' [correct]' : ' [incorrect]';
      n.add('Checksum', hex(ck, 4) + note, o + 6, 2);
    }
    m.info = sp + ' \u2192 ' + dp + ' Len=' + plen;
    if (plen > 0) {
      n.add('UDP payload (' + plen + ' bytes)', '', o + 8, plen);
      if (sp === 53 || dp === 53 || sp === 5353 || dp === 5353) dns(c, o + 8, pend);
      else if (isDhcpPort(sp, dp) && pend - (o + 8) >= 240 && dv.getUint32(o + 8 + 236) === 0x63825363) dhcp(c, o + 8, pend);
      else if ((sp === 161 || dp === 161 || sp === 162 || dp === 162) && plen > 8) snmp(c, o + 8, pend);
      else if (isDhcp6Port(sp, dp) && plen >= 4) dhcp6(c, o + 8, pend);
      else if (isQuic(sp, dp, d, o + 8, pend)) quic(c, o + 8, pend);
      else c.root.add('Data (' + plen + ' bytes)', ascii(d, o + 8, Math.min(pend, o + 8 + 32)), o + 8, plen);
    }
  }

  /* ---------------------------------- QUIC --------------------------------- */
  /* QUIC runs over UDP and encrypts everything after the header, but the header itself is in
     the clear: the connection IDs, the version and the packet type. That is enough to follow a
     connection and to tell a handshake from the data that follows it. */
  const QUIC_VER = { 1: 'QUIC v1', 0x6b3343cf: 'QUIC v2', 0xff00001d: 'draft-29', 0: 'Version negotiation' };
  /* a short header does not say how long its connection ID is, so the length is remembered from
     the long header handshake that opened the same 4-tuple */
  const QUIC_CID_LEN = new Map();
  const quicFlowKey = (m) => { const a = (m.ipSrc || '?') + ':' + (m.sp === undefined ? '' : m.sp), b = (m.ipDst || '?') + ':' + (m.dp === undefined ? '' : m.dp); return a < b ? a + '|' + b : b + '|' + a; };
  const hexBytes = (d, o, len) => { let out = ''; for (let i = 0; i < len && o + i < d.length; i++) out += (d[o + i] < 16 ? '0' : '') + d[o + i].toString(16); return out; };
  function isQuic(sp, dp, d, o, end) {
    if (end - o < 6) return false;
    const b0 = d[o];
    if (b0 & 0x80) return true;
    return (b0 & 0x40) === 0x40 && (sp === 443 || dp === 443 || sp === 80 || dp === 80);
  }
  function qvarint(d, o, end) {
    if (o >= end) return null;
    const len = 1 << (d[o] >> 6);
    if (o + len > end) return null;
    let v = d[o] & 0x3f;
    for (let i = 1; i < len; i++) v = v * 256 + d[o + i];
    return { v: v, len: len };
  }
  function quic(c, o, end) {
    const { d, dv, m } = c;
    const b0 = d[o], long = !!(b0 & 0x80), fixed = !!(b0 & 0x40);
    m.proto = 'QUIC'; m.protos.push('quic');
    const q = { long: long, version: null, versionName: '', type: '', dcid: '', scid: '', dcidLen: 0, scidLen: 0, tokenLen: null, spin: null, keyPhase: null, pnLen: null };
    const n = c.root.add('QUIC', '', o, end - o);
    n.add('Header form', long ? 'Long header (1)' : 'Short header (0)', o, 1);
    n.add('Fixed bit', fixed ? 'Set' : 'Not set (not QUIC)', o, 1);
    if (long) {
      const ver = dv.getUint32(o + 1);
      q.version = ver; q.versionName = QUIC_VER[ver] || ('version ' + hex(ver, 8));
      const tcode = (b0 >> 4) & 3;
      q.type = (ver === 1 || ver === 0x6b3343cf) ? ['Initial', '0-RTT', 'Handshake', 'Retry'][tcode] : ('type ' + tcode);
      n.add('Version', q.versionName + ' (' + hex(ver, 8) + ')', o + 1, 4);
      n.add('Packet type', q.type, o, 1);
      let p = o + 5;
      if (p < end) {
        q.dcidLen = d[p];
        q.dcid = p + 1 + q.dcidLen <= end ? hexBytes(d, p + 1, q.dcidLen) : '';
        n.add('Destination connection ID length', q.dcidLen, p, 1);
        if (q.dcid) n.add('Destination connection ID', q.dcid, p + 1, q.dcidLen);
        p += 1 + q.dcidLen;
      }
      if (p < end) {
        q.scidLen = d[p];
        q.scid = p + 1 + q.scidLen <= end ? hexBytes(d, p + 1, q.scidLen) : '';
        n.add('Source connection ID length', q.scidLen, p, 1);
        if (q.scid) n.add('Source connection ID', q.scid, p + 1, q.scidLen);
        p += 1 + q.scidLen;
      }
      if (q.type === 'Initial' && p < end) {
        const tok = qvarint(d, p, end);
        if (tok) {
          q.tokenLen = tok.v;
          n.add('Token length', tok.v, p, tok.len);
          p += tok.len + tok.v;
        }
      }
      if (p < end) {
        const ln = qvarint(d, p, end);
        if (ln) { n.add('Length', ln.v, p, ln.len); p += ln.len; }
        if (p < end) {
          q.pnLen = (d[p] & 3) + 1;
          n.add('Packet number length', q.pnLen + ' bytes', p, 1);
        }
      }
      if (q.dcidLen) QUIC_CID_LEN.set(quicFlowKey(m), q.dcidLen);
      m.info = 'QUIC ' + q.type + ', ' + q.versionName + ', DCID ' + (q.dcid || '-') + (q.scid ? ', SCID ' + q.scid : '');
    } else {
      /* a short header carries no length fields, so the connection ID length is whatever the
         endpoints agreed on and cannot be read from the packet */
      const spin = (b0 >> 5) & 1, kp = (b0 >> 2) & 1;
      q.spin = spin; q.keyPhase = kp;
      const known = QUIC_CID_LEN.get(quicFlowKey(m));
      if (known && o + 1 + known <= end) {
        q.dcidLen = known;
        q.dcid = hexBytes(d, o + 1, known);
        n.add('Destination connection ID', q.dcid, o + 1, known);
      }
      n.add('Spin bit', spin, o, 1);
      n.add('Key phase', kp, o, 1);
      q.pnLen = (b0 & 3) + 1;
      n.add('Packet number length', q.pnLen + ' bytes', o, 1);
      m.info = 'QUIC short header (1-RTT data), spin ' + spin + ', key phase ' + kp + (q.dcid ? ', DCID ' + q.dcid : '');
    }
    m.quic = q;
  }

  /* ---------------------------------- DHCP --------------------------------- */
  const DHCP_MSG = { 1: 'Discover', 2: 'Offer', 3: 'Request', 4: 'Decline', 5: 'ACK', 6: 'NAK', 7: 'Release', 8: 'Inform' };
  const DHCP_OPT = {
    1: 'Subnet Mask', 3: 'Router', 6: 'Domain Name Server', 12: 'Host Name', 15: 'Domain Name',
    28: 'Broadcast Address', 42: 'NTP Servers', 43: 'Vendor Specific Information', 50: 'Requested IP Address',
    51: 'IP Address Lease Time', 52: 'Option Overload', 53: 'DHCP Message Type', 54: 'Server Identifier',
    55: 'Parameter Request List', 57: 'Maximum DHCP Message Size', 58: 'Renewal (T1) Time Value',
    59: 'Rebinding (T2) Time Value', 61: 'Client Identifier', 66: 'TFTP Server Name', 67: 'Bootfile Name',
    81: 'Client Fully Qualified Domain Name', 82: 'Relay Agent Information', 119: 'Domain Search List', 121: 'Classless Static Route'
  };
  const isDhcpPort = (sp, dp) => sp === 67 || dp === 67 || sp === 68 || dp === 68;
  function dhcp(c, o, end) {
    need(c, o, 240, 'BOOTP', end);
    const { d, dv, m } = c;
    const op = d[o], htype = d[o + 1], hlen = d[o + 2], hops = d[o + 3];
    const xid = dv.getUint32(o + 4), secs = dv.getUint16(o + 8), flags = dv.getUint16(o + 10);
    const ciaddr = ip4(d, o + 12), yiaddr = ip4(d, o + 16), siaddr = ip4(d, o + 20), giaddr = ip4(d, o + 24);
    const chaddr = mac(d, o + 28);
    m.protos.push('dhcp');
    const n = c.root.add('Dynamic Host Configuration Protocol (BOOTP)', '', o, end - o);
    n.add('Message type', (op === 1 ? 'Boot Request (1)' : op === 2 ? 'Boot Reply (2)' : 'Op ' + op), o, 1);
    n.add('Hardware type', htype === 1 ? 'Ethernet (1)' : String(htype), o + 1, 1);
    n.add('Hardware address length', hlen, o + 2, 1);
    n.add('Hops', hops, o + 3, 1);
    n.add('Transaction ID', hex(xid, 8), o + 4, 4);
    n.add('Seconds since client started', secs, o + 8, 2);
    n.add('Flags', hex(flags, 4) + (flags & 0x8000 ? ' (Broadcast)' : ' (Unicast)'), o + 10, 2);
    n.add('Client IP address', ciaddr, o + 12, 4);
    n.add('Your (client) IP address', yiaddr, o + 16, 4);
    n.add('Next server IP address', siaddr, o + 20, 4);
    n.add('Relay agent IP address', giaddr, o + 24, 4);
    n.add('Client MAC address', chaddr, o + 28, 6);
    n.add('Magic cookie', 'DHCP (' + hex(0x63825363, 8) + ')', o + 236, 4);
    const opt = n.add('Options', '', o + 240, Math.max(0, end - o - 240));
    const seen = {};
    let p = o + 240;
    while (p < end) {
      const code = d[p];
      if (code === 0) { p++; continue; }
      if (code === 255) { opt.add('End', '', p, 1); break; }
      if (p + 1 >= end) break;
      const len = d[p + 1];
      if (p + 2 + len > end) { opt.add('Option ' + code + ' (truncated)', len + ' bytes claimed, ' + (end - p - 2) + ' present', p, end - p); break; }
      const at = p, val = d.subarray(p + 2, p + 2 + len);
      const name = DHCP_OPT[code] || ('Option ' + code);
      let shown;
      if (code === 53) shown = (DHCP_MSG[val[0]] || 'Type ' + val[0]) + ' (' + val[0] + ')';
      else if (code === 1 || code === 3 || code === 6 || code === 28 || code === 42 || code === 50 || code === 54) {
        const ips = []; for (let i = 0; i + 3 < val.length; i += 4) ips.push(ip4(val, i)); shown = ips.join(', ');
      } else if (code === 51 || code === 58 || code === 59) {
        shown = dv.getUint32(at + 2) + 's (' + Math.round(dv.getUint32(at + 2) / 60) + ' min)';
      } else if (code === 55) {
        /* the parameter request list is a list of option numbers; show what was asked for */
        const asked = Array.from(val, (b) => DHCP_OPT[b] || ('Option ' + b));
        shown = asked.slice(0, 8).join(', ') + (asked.length > 8 ? ' (+' + (asked.length - 8) + ' more)' : '');
      } else if (code === 61) {
        shown = val[0] === 1 && val.length >= 7 ? 'Ethernet ' + mac(val, 1) : Array.from(val, (b) => hex(b, 2)).join(' ');
      } else if (code === 52) {
        shown = Array.from(val, (b) => hex(b, 2)).join(' ');
      } else if (code === 12 || code === 15 || code === 66 || code === 67 || code === 81) {
        shown = ascii(val, 0, val.length) || Array.from(val, (b) => hex(b, 2)).join(' ');
      } else shown = val.length <= 4 ? Array.from(val, (b) => hex(b, 2)).join(' ') : val.length + ' bytes';
      opt.add(name, shown, at, 2 + len);
      if (seen[code] === undefined) seen[code] = val;
      p += 2 + len;
    }
    const u32 = (code) => (seen[code] && seen[code].length >= 4 ? ((seen[code][0] << 24) >>> 0) + (seen[code][1] << 16) + (seen[code][2] << 8) + seen[code][3] : 0);
    const ipList = (code) => { const v = seen[code] || []; const out = []; for (let i = 0; i + 3 < v.length; i += 4) out.push(ip4(v, i)); return out; };
    const type = seen[53] ? seen[53][0] : 0;
    const name = DHCP_MSG[type] || (type ? 'Type ' + type : 'BOOTP');
    m.dhcp = {
      op, type, name, xid, ciaddr, yiaddr, siaddr, giaddr, chaddr,
      hostname: seen[12] ? ascii(seen[12], 0, seen[12].length) : '',
      lease: u32(51), server: ipList(54)[0] || '', requested: ipList(50)[0] || '',
      mask: ipList(1)[0] || '', routers: ipList(3), dns: ipList(6), domain: seen[15] ? ascii(seen[15], 0, seen[15].length) : '',
      t1: u32(58), t2: u32(59),
      requested_options: Array.from(seen[55] || [], (b) => DHCP_OPT[b] || ('Option ' + b)),
      clientId: seen[61] && seen[61][0] === 1 && seen[61].length >= 7 ? 'Ethernet ' + mac(seen[61], 1) : ''
    };
    m.info = 'DHCP ' + name + ' xid=' + hex(xid, 8) + (yiaddr !== '0.0.0.0' ? ' yiaddr=' + yiaddr : '') + ' ' + chaddr;
  }

  /* -------------------------------- DHCPv6 -------------------------------- */
  /* DHCPv6 has no BOOTP header: a one-byte message type, a 24-bit transaction id, then
     options in 16-bit code/length pairs. Addresses and DUIDs are nested in those options. */
  const DHCP6_MSG = { 1: 'Solicit', 2: 'Advertise', 3: 'Request', 4: 'Confirm', 5: 'Renew', 6: 'Rebind', 7: 'Reply', 8: 'Release', 9: 'Decline', 10: 'Reconfigure', 11: 'Information-request', 12: 'Relay-forward', 13: 'Relay-reply' };
  const DHCP6_OPT = {
    1: 'Client Identifier', 2: 'Server Identifier', 3: 'Identity Association for Non-temporary Addresses',
    4: 'Identity Association for Temporary Addresses', 5: 'IA Address', 6: 'Option Request', 7: 'Preference',
    8: 'Elapsed Time', 9: 'Relay Message', 11: 'Authentication', 12: 'Server Unicast', 13: 'Status Code',
    14: 'Rapid Commit', 15: 'User Class', 16: 'Vendor Class', 17: 'Vendor-specific Information', 18: 'Interface ID',
    19: 'Reconfigure Message', 20: 'Reconfigure Accept', 21: 'SIP Servers Domain Name List', 22: 'SIP Servers Address List',
    23: 'DNS Servers', 24: 'Domain Search List', 25: 'Identity Association for Prefix Delegation', 26: 'IA Prefix',
    31: 'SNTP Servers', 32: 'Information Refresh Time', 39: 'Client FQDN', 59: 'Bootfile URL'
  };
  const DHCP6_STATUS = { 0: 'Success', 1: 'UnspecFail', 2: 'NoAddrsAvail', 3: 'NoBinding', 4: 'NotOnLink', 5: 'UseMulticast' };
  const DUID_KIND = { 1: 'DUID-LLT', 2: 'DUID-EN', 3: 'DUID-LL', 4: 'DUID-UUID' };
  const isDhcp6Port = (sp, dp) => sp === 546 || dp === 546 || sp === 547 || dp === 547;

  /* DUID-LLT carries a time and a hardware type before the address, DUID-LL only the
     hardware type, so the address starts at a different offset in each. */
  function duid(v) {
    if (!v.length) return '';
    if (v.length < 4) return hexStr(v, 0, v.length);
    const kind = (v[0] << 8) | v[1];
    const label = DUID_KIND[kind] || 'DUID type ' + kind;
    const hwName = (hw) => (hw === 1 ? 'Ethernet' : 'hw ' + hw);
    if (kind === 3 && v.length >= 8) return label + ' ' + hwName((v[2] << 8) | v[3]) + ' ' + Array.from(v.subarray(4), hx2).join(':');
    if (kind === 1 && v.length >= 10) {
      const t = ((v[2] << 24) >>> 0) + (v[3] << 16) + (v[4] << 8) + v[5];
      return label + ' ' + hwName((v[6] << 8) | v[7]) + ' ' + Array.from(v.subarray(8), hx2).join(':') + ' (time ' + t + ')';
    }
    return label + ' ' + Array.from(v.subarray(2), hx2).join(':');
  }

  function dhcp6Opts(c, n, p, end, out, depth) {
    const { d, dv } = c;
    while (p + 4 <= end) {
      const code = dv.getUint16(p), len = dv.getUint16(p + 2);
      if (p + 4 + len > end) {
        n.add('Option ' + code + ' (truncated)', len + ' bytes claimed, ' + (end - p - 4) + ' present', p, end - p);
        return;
      }
      const vp = p + 4, v = d.subarray(vp, vp + len);
      const label = DHCP6_OPT[code] || ('Option ' + code);
      let shown = '';
      if (code === 1 || code === 2) {
        shown = duid(v);
        if (code === 1) out.clientId = shown; else out.serverId = shown;
      } else if (code === 3 || code === 4 || code === 25) {
        const iaid = len >= 4 ? dv.getUint32(vp) : 0, t1 = len >= 8 ? dv.getUint32(vp + 4) : 0, t2 = len >= 12 ? dv.getUint32(vp + 8) : 0;
        shown = 'IAID ' + hex(iaid, 8) + ', T1 ' + t1 + 's, T2 ' + t2 + 's';
        if (!out.iaid) { out.iaid = iaid; out.t1 = t1; out.t2 = t2; }
        const sub = n.add(label, shown, p, 4 + len);
        if (depth < 4 && len > 12) dhcp6Opts(c, sub, vp + 12, vp + len, out, depth + 1);
        p += 4 + len;
        continue;
      } else if (code === 5 || code === 26) {
        const addr = len >= 16 ? ip6(d, vp) : '';
        const pref = len >= 20 ? dv.getUint32(vp + 16) : 0, valid = len >= 24 ? dv.getUint32(vp + 20) : 0;
        const plen = len >= 25 ? d[vp + 24] : 0;
        shown = addr + ' preferred ' + pref + 's, valid ' + valid + 's' + (code === 26 ? ', /' + plen : '');
        if (addr && code === 5) out.addrs.push({ addr, preferred: pref, valid });
        if (addr && code === 26) out.prefixes.push(addr + '/' + plen);
      } else if (code === 6) {
        const codes = [];
        for (let i = 0; i + 1 < len; i += 2) codes.push(dv.getUint16(vp + i));
        out.oro = codes;
        shown = codes.map((x) => (DHCP6_OPT[x] ? DHCP6_OPT[x] + ' (' + x + ')' : String(x))).join(', ');
      } else if (code === 23 || code === 31 || code === 22) {
        const ips = [];
        for (let i = 0; i + 15 < len; i += 16) ips.push(ip6(d, vp + i));
        if (code === 23) out.dns = ips;
        shown = ips.join(', ');
      } else if (code === 24 || code === 21) {
        const names = [];
        let q = vp;
        try {
          while (q < vp + len) { const r = dnsName(d, q, vp, vp + len); names.push(r.name); q = r.next; }
        } catch (e) { /* a malformed name list keeps whatever was read */ }
        if (code === 24) out.domain = names;
        shown = names.join(', ');
      } else if (code === 39) {
        const flags = len ? d[vp] : 0;
        let fq = '';
        try { fq = dnsName(d, vp + 1, vp, vp + len).name; } catch (e) { fq = ''; }
        out.fqdn = fq;
        shown = 'flags ' + hex(flags, 2) + (fq ? ', ' + fq : '');
      } else if (code === 13) {
        const sc = len >= 2 ? dv.getUint16(vp) : 0;
        const txt = len > 2 ? ascii(d, vp + 2, vp + len) : '';
        out.status = DHCP6_STATUS[sc] || ('status ' + sc);
        shown = out.status + (txt ? ': ' + txt : '');
      } else if (code === 59 || code === 18 || code === 15) {
        shown = ascii(d, vp, vp + len);
      } else if (code === 7 || code === 32) {
        shown = len >= 4 ? dv.getUint32(vp) + 's' : Array.from(v, (b) => hex(b, 2)).join(' ');
      } else shown = len <= 8 ? Array.from(v, (b) => hex(b, 2)).join(' ') : len + ' bytes';
      n.add(label, shown, p, 4 + len);
      p += 4 + len;
    }
  }

  function dhcp6(c, o, end) {
    need(c, o, 4, 'DHCPv6', end);
    const { d, dv, m } = c;
    const type = d[o], xid = (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3];
    const name = DHCP6_MSG[type] || 'Message type ' + type;
    m.protos.push('dhcp6');
    const n = c.root.add('Dynamic Host Configuration Protocol for IPv6', '', o, end - o);
    n.add('Message type', name + ' (' + type + ')', o, 1);
    const out = { clientId: '', serverId: '', iaid: 0, t1: 0, t2: 0, addrs: [], prefixes: [], dns: [], domain: [], oro: [], fqdn: '', status: '' };
    let optAt = o + 4;
    if (type === 12 || type === 13) {
      /* a relay wraps the client's own message: hop count, the link it came from, the peer */
      n.add('Hop count', d[o + 1], o + 1, 1);
      n.add('Link address', ip6(d, o + 2), o + 2, 16);
      n.add('Peer address', ip6(d, o + 18), o + 18, 16);
      optAt = o + 34;
    } else {
      n.add('Transaction ID', hex(xid, 6), o + 1, 3);
    }
    dhcp6Opts(c, n, optAt, end, out, 0);
    m.dhcp6 = {
      type, name, xid, clientId: out.clientId, serverId: out.serverId, iaid: out.iaid, t1: out.t1, t2: out.t2,
      addrs: out.addrs, prefixes: out.prefixes, dns: out.dns, domain: out.domain, fqdn: out.fqdn, status: out.status, oro: out.oro
    };
    m.info = 'DHCPv6 ' + name + ' xid=' + hex(xid, 6) + (out.addrs[0] ? ' ' + out.addrs[0].addr : '') + (out.status ? ' ' + out.status : '');
  }

  /* ----------------------------------- TCP --------------------------------- */
  const TCP_FLAGS = ['FIN', 'SYN', 'RST', 'PSH', 'ACK', 'URG', 'ECE', 'CWR', 'NS'];
  const TCP_FLAG_LABEL = { FIN: 'Fin', SYN: 'Syn', RST: 'Reset', PSH: 'Push', ACK: 'Acknowledgment', URG: 'Urgent', ECE: 'ECN-Echo', CWR: 'Congestion Window Reduced', NS: 'Accurate ECN' };
  const flagList = (fl) => TCP_FLAGS.filter((_, i) => (fl >> i) & 1);

  /* -------------------------------- SNMP ---------------------------------- */
  const SNMP_VER = { 0: 'v1', 1: 'v2c', 3: 'v3' };
  const SNMP_PDU = { 0xa0: 'GetRequest', 0xa1: 'GetNextRequest', 0xa2: 'Response', 0xa3: 'SetRequest', 0xa4: 'Trap', 0xa5: 'GetBulkRequest', 0xa6: 'InformRequest', 0xa7: 'Trap v2', 0xa8: 'Report' };

  /* SNMP object identifiers are a packed list of numbers, and the values beside them are a small
     tagged type system. Both are decoded so the tree shows what was actually asked and answered. */
  function berOid(d, s, e) {
    const out = []; let v = 0, first = true;
    for (let i = s; i < e; i++) {
      const b = d[i]; v = (v << 7) | (b & 0x7f);
      if (!(b & 0x80)) { if (first) { out.push(Math.floor(v / 40), v % 40); first = false; } else out.push(v); v = 0; }
    }
    return out.join('.');
  }
  function snmpValue(d, t) {
    const len = t.vend - t.vstart;
    if (t.tag === 0x02) return String(berInt(d, t));
    if (t.tag === 0x04) return ascii(d, t.vstart, t.vend);
    if (t.tag === 0x06) return berOid(d, t.vstart, t.vend);
    if (t.tag === 0x41 || t.tag === 0x42) { let x = 0; for (let i = t.vstart; i < t.vend; i++) x = x * 256 + d[i]; return String(x); }
    if (t.tag === 0x43) { let x = 0; for (let i = t.vstart; i < t.vend; i++) x = x * 256 + d[i]; return x + ' ticks'; }
    if (t.tag === 0x40) return Array.from(d.subarray(t.vstart, t.vend), (b) => (b === 0 ? 'no' : 'yes')).join(' ');
    return len <= 8 ? Array.from(d.subarray(t.vstart, t.vend), (b) => hex(b, 2)).join(' ') : len + ' bytes';
  }

  function snmp(c, o, end) {
    const { d, m } = c;
    const seq = berTlv(d, o, end);
    if (!seq || seq.tag !== 0x30) return false;
    const ver = berTlv(d, seq.vstart, seq.vend);
    if (!ver || ver.tag !== 0x02) return false;
    const version = berInt(d, ver);
    const com = berTlv(d, ver.next, seq.vend);
    if (!com) return false;
    const verName = SNMP_VER[version] || ('version ' + version);
    m.protos.push('snmp');
    m.proto = 'SNMP';
    const n = c.root.add('Simple Network Management Protocol', '', o, end - o);
    n.add('Version', verName + ' (' + version + ')', ver.vstart, ver.vend - ver.vstart);
    if (com.tag !== 0x04) {
      /* v3 wraps everything after the version in a sequence, so there is no readable community */
      n.add('Message', 'v3 header and security parameters - the rest is authenticated or encrypted', com.vstart, com.vend - com.vstart);
      m.snmp = { ver: version, verName, community: '', pdu: 'v3 message', reqid: 0 };
      m.info = 'SNMP ' + verName + ' message';
      return true;
    }
    const community = ascii(d, com.vstart, com.vend);
    const pdu = berTlv(d, com.next, seq.vend);
    const pduName = pdu ? (SNMP_PDU[pdu.tag] || 'PDU 0x' + pdu.tag.toString(16)) : 'unknown PDU';
    let reqid = 0, rid = null;
    if (pdu) {
      rid = berTlv(d, pdu.vstart, pdu.vend);
      if (rid && rid.tag === 0x02) reqid = berInt(d, rid);
    }
    /* the varbind list: each binding is an object identifier and the value beside it */
    const oids = [];
    if (pdu) {
      let q = rid ? rid.next : pdu.vstart;
      for (let k = 0; k < 2; k++) { const skip = berTlv(d, q, pdu.vend); if (!skip) break; q = skip.next; }
      const list = berTlv(d, q, pdu.vend);
      if (list && list.tag === 0x30) {
        let v = list.vstart;
        while (v < list.vend && oids.length < 16) {
          const vb = berTlv(d, v, list.vend); if (!vb) break;
          const oidT = berTlv(d, vb.vstart, vb.vend);
          const valT = oidT ? berTlv(d, oidT.next, vb.vend) : null;
          if (oidT && oidT.tag === 0x06) oids.push({ oid: berOid(d, oidT.vstart, oidT.vend), val: valT ? snmpValue(d, valT) : '', at: oidT.start });
          v = vb.next;
        }
      }
    }
    m.snmp = { ver: version, verName, community, pdu: pduName, reqid, oids: oids.map((x) => x.oid) };
    /* public and private are the factory defaults, and a device left on them answers anyone */
    if (community === 'public' || community === 'private') { m.warn = true; m.warnKind = 'default SNMP community'; }
    m.info = 'SNMP ' + verName + ' ' + pduName + ' community "' + community + '"' + (oids.length ? ' (' + oids.length + ' bindings)' : '');
    n.add('Community', community, com.vstart, com.vend - com.vstart);
    n.add('Community is in clear text', 'Anyone who can read this capture can query the device with it', com.vstart, com.vend - com.vstart);
    if (pdu) n.add('PDU type', pduName, pdu.start, Math.max(1, pdu.vstart - pdu.start));
    if (rid) n.add('Request ID', reqid, rid.vstart, rid.vend - rid.vstart);
    if (oids.length) {
      const on = n.add('Variable bindings (' + oids.length + ')', '', pdu.vstart, Math.max(0, pdu.vend - pdu.vstart));
      oids.forEach((x) => on.add(x.oid, x.val, x.at, 0));
    }
    return true;
  }

  function tcpInfoStr(m, rel) {
    const t = m.tcp, fl = flagList(t.flags);
    const seq = rel ? rel.seq : t.seq, ack = rel ? rel.ack : t.ack;
    return m.sp + ' \u2192 ' + m.dp + ' [' + fl.join(', ') + '] Seq=' + seq + (t.flags & 16 ? ' Ack=' + ack : '') +
      ' Win=' + t.win + ' Len=' + t.len + (m.opts ? ' ' + m.opts : '');
  }

  function tcp(c, o, end) {
    need(c, o, 20, 'TCP', end);
    const { d, dv, m } = c;
    const sp = dv.getUint16(o), dp = dv.getUint16(o + 2), seq = dv.getUint32(o + 4), ack = dv.getUint32(o + 8);
    const hl = (d[o + 12] >> 4) * 4, fl = d[o + 13] | ((d[o + 12] & 1) << 8);
    const win = dv.getUint16(o + 14), ck = dv.getUint16(o + 16), urg = dv.getUint16(o + 18);
    if (hl < 20 || o + hl > end) throw new Malformed('TCP');
    const plen = end - o - hl;
    m.l4 = 'tcp'; m.sp = sp; m.dp = dp; m.flags = fl; m.proto = 'TCP'; m.protos.push('tcp');
    m.tcp = { seq, ack, win, len: plen, flags: fl, ps: o + hl, pe: end };
    if (fl & 4) { m.error = true; m.errKind = 'TCP Reset'; }
    const rel = c.pkt.rel;

    const n = c.root.add('Transmission Control Protocol, Src Port: ' + sp + ', Dst Port: ' + dp +
      ', Seq: ' + (rel ? rel.seq : seq) + (fl & 16 ? ', Ack: ' + (rel ? rel.ack : ack) : '') + ', Len: ' + plen, '', o, hl);
    n.add('Source Port', sp, o, 2);
    n.add('Destination Port', dp, o + 2, 2);
    n.add('TCP Segment Len', plen, o + hl, 0);
    if (rel) {
      n.add('Sequence Number', rel.seq + '    (relative sequence number)', o + 4, 4);
      n.add('Sequence Number (raw)', seq, o + 4, 4);
      if (fl & 16) {
        n.add('Acknowledgment Number', rel.ack + '    (relative ack number)', o + 8, 4);
        n.add('Acknowledgment number (raw)', ack, o + 8, 4);
      }
    } else {
      n.add('Sequence Number (raw)', seq, o + 4, 4);
      n.add('Acknowledgment number (raw)', ack, o + 8, 4);
    }
    n.add(bits(d[o + 12], 0xf0, 8) + ' = Header Length: ' + hl + ' bytes (' + hl / 4 + ')', '', o + 12, 1);
    const fn = n.add('Flags', hex(fl, 3) + ' (' + flagList(fl).join(', ') + ')', o + 12, 2);
    if (c.tree) {
      fn.add(bits(d[o + 12], 0x0e, 8) + ' = Reserved: Not set', '', o + 12, 1, { bit: true });
      for (let b = 8; b >= 0; b--) {
        const nm = TCP_FLAGS[b], inFirst = b === 8;
        const byteVal = inFirst ? d[o + 12] : d[o + 13], bitPos = inFirst ? 0 : b;
        fn.add(bits(byteVal, 1 << bitPos, 8) + ' = ' + TCP_FLAG_LABEL[nm] + ': ' + ((fl >> b) & 1 ? 'Set' : 'Not set'), '', inFirst ? o + 12 : o + 13, 1, { bit: true });
      }
    }
    n.add('Window', win, o + 14, 2);
    if (c.tree) {
      const ok = fullFrame(c) ? csum(d, o, end, pseudoSum(c, 6, end - o)) === 0xffff : null;
      n.add('Checksum', hex(ck, 4) + (ok === null ? '' : ok ? ' [correct]' : ' [incorrect]'), o + 16, 2, ok === false ? { err: true } : null);
    }
    n.add('Urgent Pointer', urg, o + 18, 2);

    /* options */
    const oi = [];
    if (hl > 20) {
      const on = n.add('Options: (' + (hl - 20) + ' bytes)', '', o + 20, hl - 20), names = [];
      let q = o + 20; const oe = o + hl;
      while (q < oe) {
        const k = d[q];
        if (k === 0) { on.add('TCP Option - End of Option List (EOL)', '', q, 1); names.push('End of Option List'); break; }
        if (k === 1) { on.add('TCP Option - No-Operation (NOP)', '', q, 1); names.push('No-Operation (NOP)'); q++; continue; }
        const l = d[q + 1];
        if (l < 2 || q + l > oe) break;
        if (k === 2 && l === 4) { const v = dv.getUint16(q + 2); on.add('TCP Option - Maximum segment size: ' + v + ' bytes', '', q, l); names.push('Maximum segment size'); oi.push('MSS=' + v); }
        else if (k === 3 && l === 3) { const v = d[q + 2]; on.add('TCP Option - Window scale: ' + v + ' (multiply by ' + (1 << v) + ')', '', q, l); names.push('Window scale'); oi.push('WS=' + (1 << v)); }
        else if (k === 4) { on.add('TCP Option - SACK permitted', '', q, l); names.push('SACK permitted'); oi.push('SACK_PERM'); }
        else if (k === 5) { on.add('TCP Option - SACK (' + (l - 2) / 8 + ' blocks)', '', q, l); names.push('SACK'); oi.push('SACK'); }
        else if (k === 8 && l === 10) { const a = dv.getUint32(q + 2), b = dv.getUint32(q + 6); on.add('TCP Option - Timestamps: TSval ' + a + ', TSecr ' + b, '', q, l); names.push('Timestamps'); oi.push('TSval=' + a, 'TSecr=' + b); }
        else { on.add('TCP Option - Kind ' + k, '', q, l); names.push('Kind ' + k); }
        q += l;
      }
      on.label = 'Options: (' + (hl - 20) + ' bytes), ' + names.join(', ');
    }
    m.opts = oi.join(' ');
    if (m.keepalive || m.zeroWinProbe) {
      n.add(m.zeroWinProbe ? '[TCP ZeroWindowProbe]' : '[TCP Keep-Alive]', m.zeroWinProbe ? 'The receiver advertised no window, so the sender is checking whether it opened' : 'Repeats the last acknowledged byte to keep an idle connection alive', o, 0);
    }
    if (c.pkt.analysis && c.pkt.analysis.retrans) {
      const an = n.add('[SEQ/ACK analysis]', '', o, 0);
      an.add('[TCP Analysis Flags]', '', o, 0).add('[Expert Info (Note/Sequence): This frame is a (suspected) retransmission]', '', o, 0, { err: true });
      /* how long the sender waited before repeating the data */
      if (c.pkt.m.retransDelay !== undefined) an.add('[Time to retransmission]', c.pkt.m.retransDelay.toFixed(3) + ' s', o, 0);
    }

    /* payload + application layers */
    const p = o + hl;
    let app = false;
    if (plen > 0) {
      n.add('TCP payload (' + plen + ' bytes)', '', p, plen);
      if (http(c, p, end)) app = true;
      else if (tls(c, p, end)) app = true;
      else if (ssh(c, p, end, sp, dp)) app = true;
      else if (sp === 53 || dp === 53) {
        if (plen > 2) { dns(c, p + 2, end); app = true; }
      }
      if (!app) c.root.add('Data (' + plen + ' bytes)', ascii(d, p, Math.min(end, p + 32)), p, plen);
    }
    m.appInfo = app;
    if (!app) m.info = tcpInfoStr(m, null);
  }

  /* ----------------------------------- SSH --------------------------------- */
  /* SSH starts with a plain version line and then a binary packet that lists every algorithm
     each side is willing to use. That list is the whole security posture of the session, and it
     is sent in the clear, so a capture shows which old algorithms a client still offers. */
  const SSH_WEAK = ['diffie-hellman-group1-sha1', 'diffie-hellman-group14-sha1', 'ssh-dss', 'ssh-rsa', 'arcfour', 'arcfour128', 'arcfour256',
    '3des-cbc', 'blowfish-cbc', 'cast128-cbc', 'hmac-md5', 'hmac-md5-96', 'hmac-sha1-96', 'none'];
  function sshDetect(d, o, end) {
    return end - o >= 8 && d[o] === 0x53 && d[o + 1] === 0x53 && d[o + 2] === 0x48 && d[o + 3] === 0x2d;
  }
  function ssh(c, o, end, sp, dp) {
    const { d, dv, m } = c;
    /* a session starts with the banner, but the key exchange arrives in its own segment, so a
       binary packet on port 22 with a key exchange message type is SSH too */
    const banner = sshDetect(d, o, end);
    const binary = !banner && (sp === 22 || dp === 22) && end - o >= 6 && d[o] < 0x40 && d[o + 5] === 20;
    if (!banner && !binary) return false;
    m.protos.push('ssh');
    m.proto = 'SSH';
    if (!banner) {
      const q0 = o, plen0 = dv.getUint32(q0), pad0 = d[q0 + 4];
      const pstart0 = q0 + 5, pend0 = Math.min(pstart0 + plen0 - pad0 - 1, end);
      const out0 = { banner: '', version: '', software: '', kex: [], hostKey: [], encC2S: [], encS2C: [], macC2S: [], macS2C: [], compC2S: [], compS2C: [], weak: [], msg: 'Key Exchange Init' };
      const root0 = c.root.add('SSH Protocol', '', o, end - o);
      const mn0 = root0.add('SSH packet: Key Exchange Init', plen0 + ' bytes', q0, Math.min(end - q0, 5 + plen0));
      mn0.add('Packet length', plen0, q0, 4);
      mn0.add('Padding length', pad0, q0 + 4, 1);
      mn0.add('Message type', 'Key Exchange Init (20)', pstart0, 1);
      const F0 = [['kex', 'Key exchange algorithms'], ['hostKey', 'Host key algorithms'], ['encC2S', 'Encryption client to server'],
        ['encS2C', 'Encryption server to client'], ['macC2S', 'MAC client to server'], ['macS2C', 'MAC server to client'],
        ['compC2S', 'Compression client to server'], ['compS2C', 'Compression server to client']];
      let r0 = pstart0 + 17;
      for (let i = 0; i < F0.length && r0 + 4 <= pend0; i++) {
        const len0 = dv.getUint32(r0);
        const vals0 = ascii(d, r0 + 4, Math.min(r0 + 4 + len0, pend0)).split(',').filter(Boolean);
        out0[F0[i][0]] = vals0;
        mn0.add(F0[i][1], vals0.join(', ') || '-', r0, Math.min(len0 + 4, pend0 - r0));
        r0 += 4 + len0;
      }
      out0.weak = [].concat(out0.kex, out0.hostKey, out0.encC2S, out0.encS2C, out0.macC2S, out0.macS2C).filter(function (a) { return SSH_WEAK.indexOf(a) >= 0; });
      if (out0.weak.length) { m.warn = true; m.warnKind = 'weak SSH algorithms'; }
      m.ssh = out0;
      m.info = 'SSH Key Exchange Init' + (out0.weak.length ? ' (weak algorithms offered)' : '');
      return true;
    }
    /* the banner runs to the first line feed */
    let e = o;
    while (e < end && d[e] !== 0x0a && d[e] !== 0x0d && e - o < 255) e++;
    const bannerText = ascii(d, o, e);
    const n = c.root.add('SSH Protocol', '', o, end - o);
    n.add('Protocol version exchange', bannerText, o, Math.max(1, e - o));
    const ver = /^SSH-([\d.]+)-(.*)$/.exec(bannerText);
    const out = { banner: bannerText, version: ver ? ver[1] : '', software: ver ? ver[2] : '', kex: [], hostKey: [], encC2S: [], encS2C: [], macC2S: [], macS2C: [], compC2S: [], compS2C: [], weak: [], msg: '' };
    /* then the binary packet: 4 bytes of length, 1 of padding length, the payload */
    let q = e + 1;
    if (q + 6 <= end && d[q] !== 0x53) {
      const plen = dv.getUint32(q), pad = d[q + 4];
      const pstart = q + 5, pend = Math.min(pstart + plen - pad - 1, end);
      const msg = d[pstart];
      const MSG = { 20: 'Key Exchange Init', 21: 'New Keys', 30: 'Service Request', 31: 'Service Accept', 50: 'User Auth Request', 51: 'User Auth Failure', 52: 'User Auth Success' };
      out.msg = MSG[msg] || ('Message ' + msg);
      const mn = n.add('SSH packet: ' + out.msg, plen + ' bytes', q, Math.min(end - q, 5 + plen));
      mn.add('Packet length', plen, q, 4);
      mn.add('Padding length', pad, q + 4, 1);
      mn.add('Message type', out.msg + ' (' + msg + ')', pstart, 1);
      if (msg === 20) {
        let r = pstart + 17; /* message type + 16 byte cookie */
        const FIELDS = [['kex', 'Key exchange algorithms'], ['hostKey', 'Host key algorithms'], ['encC2S', 'Encryption client to server'],
          ['encS2C', 'Encryption server to client'], ['macC2S', 'MAC client to server'], ['macS2C', 'MAC server to client'],
          ['compC2S', 'Compression client to server'], ['compS2C', 'Compression server to client']];
        for (let i = 0; i < FIELDS.length && r + 4 <= pend; i++) {
          const len = dv.getUint32(r);
          const vals = ascii(d, r + 4, Math.min(r + 4 + len, pend)).split(',').filter(Boolean);
          out[FIELDS[i][0]] = vals;
          mn.add(FIELDS[i][1], vals.join(', ') || '-', r, Math.min(len + 4, pend - r));
          r += 4 + len;
        }
        out.weak = [].concat(out.kex, out.hostKey, out.encC2S, out.encS2C, out.macC2S, out.macS2C).filter(function (a) { return SSH_WEAK.indexOf(a) >= 0; });
        if (out.weak.length) { m.warn = true; m.warnKind = 'weak SSH algorithms'; }
      }
      m.ssh = out;
      m.info = 'SSH ' + out.msg + (out.software ? ', ' + out.software : '') + (out.weak.length ? ' (weak algorithms offered)' : '');
    } else {
      m.ssh = out;
      m.info = 'SSH ' + (out.software || 'protocol exchange');
    }
    return true;
  }

  /* ----------------------------------- HTTP -------------------------------- */
  const HTTP_RE = /^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|CONNECT|TRACE) \S+ HTTP\/1\.[01]\r\n|^HTTP\/1\.[01] \d{3}/;

  function http(c, o, end) {
    const { d, m } = c;
    const lim = Math.min(end, o + 8192);
    let s = '';
    for (let i = o; i < lim; i++) s += String.fromCharCode(d[i]);
    if (!HTTP_RE.test(s)) return false;
    const lines = [];
    let pos = 0, complete = false;
    while (pos < s.length) {
      const e = s.indexOf('\r\n', pos);
      if (e < 0) { lines.push([pos, s.length, s.slice(pos)]); pos = s.length; break; }
      if (e === pos) { pos += 2; complete = true; break; }
      lines.push([pos, e + 2, s.slice(pos, e)]);
      pos = e + 2;
    }
    const isResp = s.startsWith('HTTP/');
    m.proto = 'HTTP'; m.protos.push('http');
    const first = lines[0][2];
    let ctype = '';
    lines.slice(1).forEach(([, , t]) => {
      const i = t.indexOf(':');
      if (i < 0) return;
      const k = t.slice(0, i).toLowerCase(), v = t.slice(i + 1).trim();
      if (k === 'host') m.host = v;
      if (k === 'content-type') ctype = v.split(';')[0];
    });
    if (isResp) {
      const mm = /^HTTP\/1\.[01] (\d{3})/.exec(first);
      m.status = mm ? +mm[1] : 0;
      m.info = first + (ctype ? '  (' + ctype + ')' : '');
      if (m.status >= 400) { m.error = true; m.errKind = 'HTTP ' + m.status; }
    } else {
      m.method = first.split(' ')[0];
      m.info = first;
    }
    const n = c.root.add('Hypertext Transfer Protocol', '', o, end - o);
    lines.forEach(([a, b, t], idx) => {
      const ln = n.add(t + '\\r\\n', '', o + a, b - a);
      if (idx === 0) {
        const mm = /^(\S+) (\S+) (\S+)/.exec(t);
        if (mm && !isResp) {
          ln.add('Request Method', mm[1], o + a, mm[1].length);
          ln.add('Request URI', mm[2], o + a + mm[1].length + 1, mm[2].length);
          ln.add('Request Version', mm[3], o + a + mm[1].length + mm[2].length + 2, mm[3].length);
        } else if (isResp) {
          const rm = /^(\S+) (\d{3}) ?(.*)$/.exec(t);
          if (rm) {
            ln.add('Response Version', rm[1], o + a, rm[1].length);
            ln.add('Status Code', rm[2], o + a + rm[1].length + 1, 3);
            if (rm[3]) ln.add('Response Phrase', rm[3], o + a + rm[1].length + 5, rm[3].length);
          }
        }
      }
    });
    if (!isResp && m.host) {
      const uri = (/^\S+ (\S+)/.exec(first) || [])[1] || '/';
      n.add('Full request URI', 'http://' + m.host + uri, o, 0);
    }
    if (complete) n.add('\\r\\n', '', o + pos - 2, 2);
    const bodyLen = end - (o + pos);
    if (complete && bodyLen > 0) n.add('File Data: ' + bodyLen + ' bytes', '', o + pos, bodyLen);
    return true;
  }

  /* ----------------------------------- TLS --------------------------------- */
  const TLSV = { 0x0300: 'SSLv3', 0x0301: 'TLSv1', 0x0302: 'TLSv1.1', 0x0303: 'TLSv1.2', 0x0304: 'TLSv1.3' };
  const TLS_CT = { 20: 'Change Cipher Spec', 21: 'Alert', 22: 'Handshake Protocol', 23: 'Application Data' };
  const TLS_ALERT = { 0: 'close_notify', 10: 'unexpected_message', 20: 'bad_record_mac', 21: 'decryption_failed',
    22: 'record_overflow', 30: 'decompression_failure', 40: 'handshake_failure', 41: 'no_certificate',
    42: 'bad_certificate', 43: 'unsupported_certificate', 44: 'certificate_revoked', 45: 'certificate_expired',
    46: 'certificate_unknown', 47: 'illegal_parameter', 48: 'unknown_ca', 49: 'access_denied', 50: 'decode_error',
    51: 'decrypt_error', 60: 'export_restriction', 70: 'protocol_version', 71: 'insufficient_security',
    80: 'internal_error', 86: 'inappropriate_fallback', 90: 'user_canceled', 100: 'no_renegotiation',
    109: 'missing_extension', 110: 'unsupported_extension', 112: 'unrecognized_name', 113: 'bad_certificate_status_response',
    115: 'unknown_psk_identity', 116: 'certificate_required', 120: 'no_application_protocol' };
  const TLS_HS = { 0: 'Hello Request', 1: 'Client Hello', 2: 'Server Hello', 4: 'New Session Ticket', 8: 'Encrypted Extensions', 11: 'Certificate', 12: 'Server Key Exchange', 13: 'Certificate Request', 14: 'Server Hello Done', 15: 'Certificate Verify', 16: 'Client Key Exchange', 20: 'Finished' };
  const TLS_EXT = { 0: 'server_name', 5: 'status_request', 10: 'supported_groups', 11: 'ec_point_formats', 13: 'signature_algorithms', 16: 'application_layer_protocol_negotiation', 23: 'extended_master_secret', 35: 'session_ticket', 43: 'supported_versions', 45: 'psk_key_exchange_modes', 51: 'key_share', 65281: 'renegotiation_info' };
  const TLS_GROUP = { 22: 'secp256k1', 23: 'secp256r1', 24: 'secp384r1', 25: 'secp521r1', 29: 'x25519', 256: 'ffdhe2048', 257: 'ffdhe3072', 25497: 'x25519kyber768' };
  const TLS_CS = { 0x1301: 'TLS_AES_128_GCM_SHA256', 0x1302: 'TLS_AES_256_GCM_SHA384', 0x1303: 'TLS_CHACHA20_POLY1305_SHA256', 0xc02b: 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256', 0xc02f: 'TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256', 0xc02c: 'TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384', 0xc030: 'TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384', 0xcca9: 'TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256', 0xcca8: 'TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256', 0x009c: 'TLS_RSA_WITH_AES_128_GCM_SHA256', 0x002f: 'TLS_RSA_WITH_AES_128_CBC_SHA', 0x0035: 'TLS_RSA_WITH_AES_256_CBC_SHA' };

  /* The Certificate message is a list: in TLS 1.3 a one byte context length comes first, in
     TLS 1.2 it does not. Each entry is three bytes of length and then the DER certificate. */
  function certificates(c, hn, o, end, st) {
    const { d, m } = c;
    let p = o;
    if (st.ver13) {
      if (p >= end) return;
      p += 1 + d[p];
    }
    if (p + 3 > end) return;
    const total = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
    hn.add('Certificate list length', total, p, 3);
    p += 3;
    const listEnd = Math.min(p + total, end);
    let i = 0;
    while (p + 3 <= listEnd && i < 12) {
      const len = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
      const cend = Math.min(p + 3 + len, listEnd);
      const info = x509(d, p + 3, cend);
      const label = 'Certificate' + (i === 0 ? ' (server)' : ' ' + (i + 1));
      const node = hn.add(label, info ? (info.subject.filter(function (x) { return x.key === 'CN'; })[0] || {}).value || '' : '', p, cend - p);
      if (info) {
        node.add('Version', 'v' + info.version, '', 0);
        node.add('Serial Number', info.serial, '', 0);
        node.add('Signature Algorithm', info.sigAlg, '', 0);
        const inode = node.add('Issuer', info.issuer.map(function (x) { return x.key + '=' + x.value; }).join(', '), '', 0);
        info.issuer.forEach(function (x) { inode.add(x.key, x.value, '', 0); });
        const snode = node.add('Subject', info.subject.map(function (x) { return x.key + '=' + x.value; }).join(', '), '', 0);
        info.subject.forEach(function (x) { snode.add(x.key, x.value, '', 0); });
        node.add('Not valid before', info.notBefore, '', 0);
        node.add('Not valid after', info.notAfter, '', 0);
        node.add('Public key', info.keyType + (info.curve ? ' ' + info.curve : '') + (info.keyBits ? ', ' + info.keyBits + ' bits' : ''), '', 0);
        node.add('Subject Alternative Names', info.sans.join(', ') || '-', '', 0);
        node.add('CA flag', info.isCA ? 'Set: this certificate can sign other certificates' : 'Not set: leaf certificate', '', 0);
        node.add('Extensions', info.extCount, '', 0);
        const cnOf = function (list) { const f = list.filter(function (x) { return x.key === 'CN'; })[0]; return f ? f.value : ''; };
        m.certs = m.certs || [];
        m.certs.push({ subject: cnOf(info.subject), subjectAll: info.subject.map(function (x) { return x.key + '=' + x.value; }).join(', '),
          issuer: cnOf(info.issuer), notBefore: info.notBefore, notAfter: info.notAfter,
          notAfterMs: info.notAfterMs, keyType: info.keyType, keyBits: info.keyBits, curve: info.curve,
          isCA: info.isCA, sans: info.sans, serial: info.serial, sigAlg: info.sigAlg, depth: i });
      }
      p += 3 + len;
      i++;
    }
  }

  /* ------------------------------ X.509 certificates ------------------------------
     A TLS handshake carries certificates as DER, which is a small tagged tree: every field is
     a tag, a length and a value. Reading it by hand is the only way to see whose certificate a
     server presented, when it expires, and whether it is allowed to sign other certificates,
     without decrypting anything else in the capture. */
  const DER_NAME = { '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU',
    '2.5.4.5': 'serialNumber', '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC' };
  const DER_SIG = { '1.2.840.113549.1.1.11': 'sha256WithRSAEncryption', '1.2.840.113549.1.1.12': 'sha384WithRSAEncryption',
    '1.2.840.113549.1.1.13': 'sha512WithRSAEncryption', '1.2.840.113549.1.1.5': 'sha1WithRSAEncryption',
    '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256', '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384',
    '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512', '1.3.101.112': 'Ed25519' };
  function derTLV(d, o, end) {
    if (o + 2 > end) return null;
    const tag = d[o];
    let len = d[o + 1], p = o + 2;
    if (len & 0x80) {
      const n = len & 0x7f;
      if (n === 0 || n > 4 || p + n > end) return null;
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + d[p + i];
      p += n;
    }
    if (p + len > end) return null;
    return { tag: tag, start: p, len: len, end: p + len, next: p + len };
  }
  function derOid(d, o, len) {
    if (len < 1) return '';
    const parts = [Math.floor(d[o] / 40), d[o] % 40];
    let v = 0;
    for (let i = 1; i < len; i++) {
      v = v * 128 + (d[o + i] & 0x7f);
      if (!(d[o + i] & 0x80)) { parts.push(v); v = 0; }
    }
    return parts.join('.');
  }
  function derStr(d, o, len) { let s = ''; for (let i = 0; i < len && o + i < d.length; i++) s += String.fromCharCode(d[o + i]); return s; }
  function derTime(d, o, len) {
    const raw = derStr(d, o, len);
    if (/^\d{12}Z$/.test(raw)) return '20' + raw.slice(0, 2) + '-' + raw.slice(2, 4) + '-' + raw.slice(4, 6) + ' ' + raw.slice(6, 8) + ':' + raw.slice(8, 10) + ':' + raw.slice(10, 12) + ' UTC';
    if (/^\d{14}Z$/.test(raw)) return raw.slice(0, 4) + '-' + raw.slice(4, 6) + '-' + raw.slice(6, 8) + ' ' + raw.slice(8, 10) + ':' + raw.slice(10, 12) + ':' + raw.slice(12, 14) + ' UTC';
    return raw;
  }
  function derTimeMs(d, o, len) {
    const raw = derStr(d, o, len);
    const two = (x) => String(x).padStart(2, '0');
    if (/^\d{12}Z$/.test(raw)) { const y = 2000 + +raw.slice(0, 2); return Date.UTC(y, +raw.slice(2, 4) - 1, +raw.slice(4, 6), +raw.slice(6, 8), +raw.slice(8, 10), +raw.slice(10, 12)); }
    if (/^\d{14}Z$/.test(raw)) return Date.UTC(+raw.slice(0, 4), +raw.slice(4, 6) - 1, +raw.slice(6, 8), +raw.slice(8, 10), +raw.slice(10, 12), +raw.slice(12, 14));
    return null;
  }
  function derName(d, o, len) {
    /* a Name is a list of sets, each holding one attribute: the RDN order is the reading order */
    const out = [];
    const seq = derTLV(d, o - 2 >= 0 ? o - 2 : o, o + len);
    let p = o, end = o + len;
    while (p + 2 <= end) {
      const set = derTLV(d, p, end);
      if (!set) break;
      let q = set.start;
      while (q + 2 <= set.end) {
        const atv = derTLV(d, q, set.end);
        if (!atv) break;
        const oid = derTLV(d, atv.start, atv.end);
        const val = oid ? derTLV(d, oid.next, atv.end) : null;
        if (oid && val) {
          const id = derOid(d, oid.start, oid.len);
          out.push({ id: id, key: DER_NAME[id] || id, value: derStr(d, val.start, val.len) });
        }
        q = atv.next;
      }
      p = set.next;
    }
    return out;
  }
  function x509(d, o, end) {
    const cert = derTLV(d, o, end);
    if (!cert || cert.tag !== 0x30) return null;
    const out = { subject: [], issuer: [], serial: '', notBefore: '', notAfter: '', notBeforeMs: null, notAfterMs: null,
      sigAlg: '', keyType: '', keyBits: 0, curve: '', sans: [], isCA: false, extCount: 0, selfIssued: false, version: 1 };
    const tbs = derTLV(d, cert.start, cert.end);
    if (!tbs || tbs.tag !== 0x30) return null;
    let p = tbs.start;
    /* version is optional and tagged [0] */
    const maybeVer = derTLV(d, p, tbs.end);
    if (maybeVer && maybeVer.tag === 0xa0) { out.version = d[maybeVer.start] + 1; p = maybeVer.next; }
    const serial = derTLV(d, p, tbs.end); if (!serial) return out;
    out.serial = hexBytes(d, serial.start, serial.len).replace(/^0+/, '') || '0';
    p = serial.next;
    const sig = derTLV(d, p, tbs.end); if (!sig) return out;
    const sigOid = derTLV(d, sig.start, sig.end);
    if (sigOid && sigOid.tag === 0x06) out.sigAlg = DER_SIG[derOid(d, sigOid.start, sigOid.len)] || derOid(d, sigOid.start, sigOid.len);
    p = sig.next;
    const issuer = derTLV(d, p, tbs.end); if (!issuer) return out;
    out.issuer = derName(d, issuer.start, issuer.len);
    p = issuer.next;
    const validity = derTLV(d, p, tbs.end); if (!validity) return out;
    const nb = derTLV(d, validity.start, validity.end);
    const na = nb ? derTLV(d, nb.next, validity.end) : null;
    if (nb) { out.notBefore = derTime(d, nb.start, nb.len); out.notBeforeMs = derTimeMs(d, nb.start, nb.len); }
    if (na) { out.notAfter = derTime(d, na.start, na.len); out.notAfterMs = derTimeMs(d, na.start, na.len); }
    p = validity.next;
    const subject = derTLV(d, p, tbs.end); if (!subject) return out;
    out.subject = derName(d, subject.start, subject.len);
    p = subject.next;
    const spki = derTLV(d, p, tbs.end);
    if (spki && spki.tag === 0x30) {
      const alg = derTLV(d, spki.start, spki.end);
      const algOid = alg ? derTLV(d, alg.start, alg.end) : null;
      const bits = alg ? derTLV(d, alg.next, spki.end) : null;
      const id = algOid ? derOid(d, algOid.start, algOid.len) : '';
      if (id === '1.2.840.113549.1.1.1') {
        out.keyType = 'RSA';
        /* the key bit string holds an RSAPublicKey: the modulus length is the key size, and the
           bit string's own length would count the whole structure instead */
        if (bits && bits.len > 1) {
          const inner = derTLV(d, bits.start + 1, bits.end);
          const mod = inner && inner.tag === 0x30 ? derTLV(d, inner.start, inner.end) : null;
          if (mod && mod.tag === 0x02) {
            let i0 = 0;
            while (i0 < mod.len && d[mod.start + i0] === 0) i0++;
            if (i0 < mod.len) {
              let b = d[mod.start + i0], top = 0;
              while (b) { top++; b >>= 1; }
              out.keyBits = (mod.len - i0 - 1) * 8 + top;
            }
          }
        }
      }
      else if (id === '1.2.840.10045.2.1') {
        out.keyType = 'EC';
        const curveOid = alg && algOid ? derTLV(d, algOid.next, alg.end) : null;
        const cid = curveOid ? derOid(d, curveOid.start, curveOid.len) : '';
        out.curve = cid === '1.2.840.10045.3.1.7' ? 'P-256' : cid === '1.3.132.0.34' ? 'P-384' : cid === '1.3.132.0.35' ? 'P-521' : cid;
        out.keyBits = out.curve === 'P-256' ? 256 : out.curve === 'P-384' ? 384 : out.curve === 'P-521' ? 521 : 0;
      } else if (id === '1.3.101.112') { out.keyType = 'Ed25519'; out.keyBits = 256; }
      else out.keyType = id || 'unknown';
      p = spki.next;
    }
    /* the extensions block is tagged [3]; the subject alternative names and the CA flag live there */
    while (p + 2 <= tbs.end) {
      const tlv = derTLV(d, p, tbs.end);
      if (!tlv) break;
      if (tlv.tag === 0xa3) {
        const list = derTLV(d, tlv.start, tlv.end);
        if (list) {
          let e = list.start;
          while (e + 2 <= list.end) {
            const ext = derTLV(d, e, list.end);
            if (!ext) break;
            const oid = derTLV(d, ext.start, ext.end);
            const eid = oid ? derOid(d, oid.start, oid.len) : '';
            out.extCount++;
            if (oid) {
              let v = derTLV(d, oid.next, ext.end);
              if (v && v.tag === 0x01) v = derTLV(d, v.next, ext.end);
              if (v && v.tag === 0x04 && eid === '2.5.29.17') {
                const names = derTLV(d, v.start, v.end);
                if (names) {
                  let g = names.start;
                  while (g + 2 <= names.end) {
                    const gn = derTLV(d, g, names.end);
                    if (!gn) break;
                    if (gn.tag === 0x82) out.sans.push(derStr(d, gn.start, gn.len));
                    g = gn.next;
                  }
                }
              } else if (v && v.tag === 0x04 && eid === '2.5.29.19') {
                const bc = derTLV(d, v.start, v.end);
                if (bc) {
                  let b = bc.start;
                  while (b + 2 <= bc.end) {
                    const f = derTLV(d, b, bc.end);
                    if (!f) break;
                    if (f.tag === 0x01) out.isCA = d[f.start] !== 0;
                    b = f.next;
                  }
                }
              }
            }
            e = ext.next;
          }
        }
      }
      p = tlv.next;
    }
    const cn = (list) => { const f = list.filter((x) => x.key === 'CN')[0]; return f ? f.value : ''; };
    out.selfIssued = cn(out.subject) !== '' && cn(out.subject) === cn(out.issuer);
    return out;
  }

  function tlsDetect(d, o, end) {
    return end - o >= 5 && d[o] >= 20 && d[o] <= 23 && d[o + 1] === 3 && d[o + 2] <= 4 && ((d[o + 3] << 8) | d[o + 4]) <= 18432;
  }

  function tls(c, o, end) {
    const { d, dv, m } = c;
    if (!tlsDetect(d, o, end)) return false;
    m.protos.push('tls', 'ssl');
    const infos = [];
    const st = { ver13: false, hsVer: 0 };
    let p = o, first = true, recVer = 0;
    while (p + 5 <= end && tlsDetect(d, p, end + 0)) {
      const ct = d[p], ver = dv.getUint16(p + 1), len = dv.getUint16(p + 3);
      if (first) { recVer = ver; first = false; }
      const rend = Math.min(p + 5 + len, end);
      const vn = TLSV[ver] || 'TLS';
      const rec = c.root.add(vn + ' Record Layer: ' + TLS_CT[ct], '', p, rend - p);
      rec.add('Content Type', TLS_CT[ct] + ' (' + ct + ')', p, 1);
      rec.add('Version', vn + ' (' + hex(ver, 4) + ')', p + 1, 2);
      rec.add('Length', len, p + 3, 2);
      if (ct === 22) {
        let q = p + 5;
        const hsNames = [];
        while (q + 4 <= rend) {
          const ht = d[q], hl = (d[q + 1] << 16) | (d[q + 2] << 8) | d[q + 3];
          const hend = Math.min(q + 4 + hl, rend);
          if (TLS_HS[ht] === undefined || (hl > len)) {
            rec.add('Handshake Protocol: Encrypted Handshake Message', '', q, rend - q);
            hsNames.push('Encrypted Handshake Message'); break;
          }
          const hn = rec.add('Handshake Protocol: ' + TLS_HS[ht], '', q, hend - q);
          hn.add('Handshake Type', TLS_HS[ht] + ' (' + ht + ')', q, 1);
          hn.add('Length', hl, q + 1, 3);
          hsNames.push(TLS_HS[ht]);
          try {
            if (ht === 1) clientHello(c, hn, q + 4, hend, st);
            else if (ht === 2) serverHello(c, hn, q + 4, hend, st);
            else if (ht === 11) certificates(c, hn, q + 4, hend, st);
          } catch (e) {
            if (!(e instanceof RangeError)) throw e;
            hn.add('[Handshake continues in a following segment]', '', hend, 0);
          }
          q = q + 4 + hl;
        }
        rec.label = vn + ' Record Layer: Handshake Protocol: ' + hsNames.join(', ');
        infos.push(hsNames.join(', ') + (m.sni && hsNames[0] === 'Client Hello' ? ' (SNI=' + m.sni + ')'
          : (m.sniBad && hsNames[0] === 'Client Hello' ? ' (SNI malformed)' : '')));
      } else if (ct === 23) {
        rec.add('Encrypted Application Data', (rend - p - 5) + ' bytes', p + 5, rend - p - 5);
        infos.push('Application Data');
      } else if (ct === 20) {
        rec.add('Change Cipher Spec Message', '', p + 5, rend - p - 5);
        infos.push('Change Cipher Spec');
      } else {
        /* An alert record is two bytes: a level and a description. Both are small numbers, and the
           description is the only place a session says why it gave up, so it is decoded by name. */
        const lvl = rend - p >= 7 ? d[p + 5] : 0, desc = rend - p >= 7 ? d[p + 6] : 0;
        const lvlName = lvl === 1 ? 'warning' : lvl === 2 ? 'fatal' : 'level ' + lvl;
        const descName = TLS_ALERT[desc] || ('description ' + desc);
        rec.add('Alert Message', lvlName + ' (' + lvl + '), ' + descName + ' (' + desc + ')', p + 5, Math.max(0, rend - p - 5));
        infos.push('Alert ' + lvlName + ': ' + descName);
        m.tlsAlert = { level: lvl, levelName: lvlName, desc: desc, name: descName };
        if (lvl === 2) { m.error = true; m.errKind = 'TLS Alert'; }
      }
      if (rend >= end) break;
      p = rend;
    }
    const base = st.ver13 ? 0x0304 : (st.hsVer || recVer);
    m.proto = TLSV[base] || 'TLS';
    m.info = infos.join(', ');
    return true;
  }

  function clientHello(c, n, r, hend, st) {
    const { d, dv, m } = c;
    const ver = dv.getUint16(r);
    st.hsVer = ver;
    st.ja3 = { ver, ciphers: [], exts: [], curves: [], formats: [] };
    st.alpn = '';
    n.add('Version', (TLSV[ver] || 'Unknown') + ' (' + hex(ver, 4) + ')', r, 2); r += 2;
    n.add('Random', hexStr(d, r, r + 8) + '...', r, 32); r += 32;
    const sl = d[r];
    n.add('Session ID Length', sl, r, 1); r += 1;
    if (sl) n.add('Session ID', hexStr(d, r, r + Math.min(sl, 8)) + '...', r, sl);
    r += sl;
    const csl = dv.getUint16(r);
    n.add('Cipher Suites Length', csl, r, 2); r += 2;
    const cs = n.add('Cipher Suites (' + csl / 2 + ' suites)', '', r, csl);
    for (let i = 0; i < csl; i += 2) {
      const id = dv.getUint16(r + i);
      cs.add('Cipher Suite: ' + (TLS_CS[id] || 'Unknown') + ' (' + hex(id, 4) + ')', '', r + i, 2);
      st.ja3.ciphers.push(id);
    }
    r += csl;
    const cm = d[r];
    n.add('Compression Methods Length', cm, r, 1); r += 1;
    n.add('Compression Methods', cm + ' method(s)', r, cm); r += cm;
    if (r + 2 > hend) { finishJa3(c, n, st); return; }
    const el = dv.getUint16(r);
    n.add('Extensions Length', el, r, 2); r += 2;
    /* The declared extensions length is a claim like every other length here. The handshake length says
       where the bytes really end, so that is the boundary the parser uses; if the extensions do not
       consume exactly the declared length, that disagreement is reported instead of silently obeyed. */
    st.extStart = r; st.extDeclared = el;
    try { extensions(c, n, r, Math.min(hend, d.length), true, st); } finally { finishJa3(c, n, st); }
  }

  /* JA3 is the MD5 of version,ciphers,extensions,curves,point formats - the order matters,
     which is why it identifies a TLS stack and not just a browser version. */
  function finishJa3(c, n, st) {
    const j = st.ja3; if (!j) return;
    st.ja3 = null;
    const raw = [j.ver, j.ciphers.join('-'), j.exts.join('-'), j.curves.join('-'), j.formats.join('-')].join(',');
    const hash = md5(raw);
    const m = c.m;
    m.ja3 = { hash, raw, ver: j.ver, ciphers: j.ciphers.length, exts: j.exts.length, sni: m.sni || '', alpn: st.alpn || '' };
    n.add('JA3 fingerprint', hash, 0, 0);
    n.add('JA3 string', raw, 0, 0);
  }

  function finishJa3s(c, n, st) {
    const j = st.ja3s; if (!j) return;
    st.ja3s = null;
    const raw = [j.ver, j.cipher, j.exts.join('-')].join(',');
    const hash = md5(raw);
    c.m.ja3s = { hash, raw, ver: j.ver, cipher: j.cipher };
    n.add('JA3S fingerprint', hash, 0, 0);
    n.add('JA3S string', raw, 0, 0);
  }

  function serverHello(c, n, r, hend, st) {
    const { d, dv } = c;
    const ver = dv.getUint16(r);
    st.hsVer = ver;
    n.add('Version', (TLSV[ver] || 'Unknown') + ' (' + hex(ver, 4) + ')', r, 2); r += 2;
    n.add('Random', hexStr(d, r, r + 8) + '...', r, 32); r += 32;
    const sl = d[r];
    n.add('Session ID Length', sl, r, 1); r += 1;
    if (sl) n.add('Session ID', hexStr(d, r, r + Math.min(sl, 8)) + '...', r, sl);
    r += sl;
    const cs = dv.getUint16(r);
    n.add('Cipher Suite', (TLS_CS[cs] || 'Unknown') + ' (' + hex(cs, 4) + ')', r, 2); r += 2;
    st.ja3s = { ver: st.hsVer, cipher: cs, exts: [] };
    n.add('Compression Method', d[r] === 0 ? 'null (0)' : d[r], r, 1); r += 1;
    if (r + 2 > hend) { finishJa3s(c, n, st); return; }
    const el = dv.getUint16(r);
    n.add('Extensions Length', el, r, 2); r += 2;
    try { extensions(c, n, r, Math.min(r + el, hend), false, st); } finally { finishJa3s(c, n, st); }
  }

  function extensions(c, n, r, eend, isClient, st) {
    const { d, dv, m } = c;
    while (r + 4 <= eend) {
      const t = dv.getUint16(r), l = dv.getUint16(r + 2);
      let next = null;
      if (isClient && st.ja3) st.ja3.exts.push(t);
      if (!isClient && st.ja3s) st.ja3s.exts.push(t);
      const en = n.add('Extension: ' + (TLS_EXT[t] || 'type ' + t) + ' (len=' + l + ')', '', r, Math.min(4 + l, eend - r));
      en.add('Type', (TLS_EXT[t] || 'Unknown') + ' (' + t + ')', r, 2);
      en.add('Length', l, r + 2, 2);
      const b = r + 4;
      if (t === 0 && isClient) {
        /* The name is wrapped in four numbers the sender writes: a list length, a name type, a name
           length, then the name. Every one is a claim, so each is checked against the bytes that are
           really inside this extension before it is used. Following a claim that does not fit is how
           this field used to come out padded with dots nobody sent. */
        const end = Math.max(b, Math.min(b + l, eend));
        const avail = end - b;
        const sn = en.add('Server Name Indication extension', '', b, avail);
        const malformed = (why) => {
          m.sniBad = true;
          sn.add('Malformed: ' + why, '', b, avail);
          sn.add('Raw extension bytes', hexStr(d, b, end), b, avail);
          en.label = 'Extension: server_name (len=' + l + ') malformed: ' + why;
        };
        if (avail < 5) malformed('only ' + avail + ' byte(s) where the name list header needs 5');
        else {
          const listLen = dv.getUint16(b), nType = d[b + 2], nl = dv.getUint16(b + 3);
          if (nType !== 0) malformed('name type ' + nType + ' is not host_name (0), so there is no name at the expected place');
          else if (5 + nl > avail) malformed('the name claims ' + nl + ' bytes and only ' + Math.max(0, avail - 5) + ' are inside this extension');
          else if (listLen !== 3 + nl) malformed('the list length says ' + listLen + ' bytes but the name it holds is ' + nl + ' bytes');
          else {
            const name = ascii(d, b + 5, b + 5 + nl);
            m.sni = name;
            sn.add('Server Name', name, b + 5, nl);
            en.label = 'Extension: server_name (len=' + l + ') name=' + name;
            /* the structure is sound, so where the next extension starts is known even when the
               declared length is wrong: step to the real boundary rather than skipping over it */
            if (b + l > eend && b + 5 + nl <= eend) { next = b + 5 + nl; en.label += ' (length says ' + l + ', the name ends at ' + (5 + nl) + ')'; }
          }
        }
        if (b + l > eend) m.tlsExtBad = true;
      } else if (t === 43) {
        if (isClient) {
          const ll = d[b], list = [];
          for (let i = 0; i < ll; i += 2) { const v = dv.getUint16(b + 1 + i); list.push(TLSV[v] || hex(v, 4)); if (v === 0x0304) st.ver13 = true; }
          en.add('Supported Versions', list.join(', '), b, l);
        } else {
          const v = dv.getUint16(b);
          if (v === 0x0304) st.ver13 = true;
          en.add('Supported Version', TLSV[v] || hex(v, 4), b, 2);
        }
      } else if (t === 10 && isClient && l >= 2) {
        const gl = dv.getUint16(b), groups = [];
        for (let i = 0; i + 1 < gl && b + 2 + i + 1 < eend; i += 2) groups.push(dv.getUint16(b + 2 + i));
        if (st.ja3) st.ja3.curves = groups;
        en.add('Supported Groups (' + groups.length + ')', groups.map((g) => TLS_GROUP[g] || String(g)).join(', '), b, l);
      } else if (t === 11 && isClient && l >= 1) {
        const fl2 = d[b], formats = [];
        for (let i = 0; i < fl2 && b + 1 + i < eend; i++) formats.push(d[b + 1 + i]);
        if (st.ja3) st.ja3.formats = formats;
        en.add('EC Point Formats', formats.join(', '), b, l);
      } else if (t === 16 && isClient && l > 2) {
        const names = [];
        let q = b + 2;
        while (q < b + 2 + dv.getUint16(b) && q < eend) { const sl = d[q]; names.push(ascii(d, q + 1, q + 1 + sl)); q += 1 + sl; }
        st.alpn = names.join(',');
        en.add('ALPN Protocols', names.join(', '), b, l);
      }
      if (next !== null) { r = next; continue; }
      if (l > eend - b) {
        /* where the next extension starts cannot be worked out from a length that does not fit, and
           guessing would invent structure, so the list stops here and says so */
        m.tlsExtBad = true;
        en.add('Malformed: length ' + l + ' does not fit the ' + Math.max(0, eend - b) + ' byte(s) left', '', b, Math.max(0, eend - b));
        en.label += ' malformed: length ' + l + ' runs past the end of the extensions';
        r = b;
        break;
      }
      r += 4 + l;
    }
    if (isClient && st && st.extDeclared !== undefined && r - st.extStart !== st.extDeclared) {
      m.tlsExtBad = true;
      m.extLenDeclared = st.extDeclared;
      m.extLenReal = r - st.extStart;
      n.add('Extensions length mismatch: the field says ' + st.extDeclared + ' bytes, parsing stops after ' + (r - st.extStart), 0, 0);
    }
  }

  /* ----------------------------------- DNS --------------------------------- */
  const DNS_T = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT', 28: 'AAAA', 33: 'SRV', 41: 'OPT', 43: 'DS', 46: 'RRSIG', 48: 'DNSKEY', 64: 'SVCB', 65: 'HTTPS', 257: 'CAA', 255: 'ANY' };
  const DNS_RC = ['No error', 'Format error', 'Server failure', 'No such name', 'Not implemented', 'Refused'];
  const DNS_OP = { 0: 'Standard query', 1: 'Inverse query', 2: 'Server status request', 4: 'Notify', 5: 'Update' };

  function dnsName(d, p, base, end) {
    let name = '', jumped = false, next = -1, hops = 0;
    for (;;) {
      if (p >= end) throw new Malformed('DNS');
      const l = d[p];
      if (l === 0) { if (!jumped) next = p + 1; break; }
      if ((l & 0xc0) === 0xc0) {
        if (p + 1 >= end) throw new Malformed('DNS');
        if (!jumped) next = p + 2;
        jumped = true;
        p = base + (((l & 0x3f) << 8) | d[p + 1]);
        if (++hops > 32) throw new Malformed('DNS');
        continue;
      }
      if (p + 1 + l > end) throw new Malformed('DNS');
      name += (name ? '.' : '') + ascii(d, p + 1, p + 1 + l);
      p += 1 + l;
    }
    return { name: name || '<Root>', next };
  }

  function dns(c, o, end) {
    need(c, o, 12, 'DNS', end);
    const { d, dv, m } = c;
    const id = dv.getUint16(o), fl = dv.getUint16(o + 2);
    const qd = dv.getUint16(o + 4), an = dv.getUint16(o + 6), ns = dv.getUint16(o + 8), ar = dv.getUint16(o + 10);
    const qr = fl >> 15, op = (fl >> 11) & 15, rc = fl & 15;
    m.proto = (m.sp === 5353 || m.dp === 5353) ? 'MDNS' : 'DNS'; m.protos.push('dns');
    const opn = DNS_OP[op] || 'Opcode ' + op;
    const rcn = DNS_RC[rc] || 'Rcode ' + rc;
    m.dns = { id, qr, rc, rcn, qtype: '' };
    const root = c.root.add('Domain Name System (' + (qr ? 'response' : 'query') + ')', '', o, end - o);
    root.add('Transaction ID', hex(id, 4), o, 2);
    const fn = root.add('Flags: ' + hex(fl, 4) + ' ' + opn + (qr ? ' response' : '') + ', ' + rcn, '', o + 2, 2);
    if (c.tree) {
      const B = (mask, txt) => fn.add(bits(fl, mask, 16) + ' = ' + txt, '', o + 2, 2, { bit: true });
      B(0x8000, 'Response: Message is a ' + (qr ? 'response' : 'query'));
      B(0x7800, 'Opcode: ' + opn + ' (' + op + ')');
      B(0x0400, 'Authoritative: Server is ' + ((fl >> 10) & 1 ? '' : 'not ') + 'an authority for domain');
      B(0x0200, 'Truncated: Message is ' + ((fl >> 9) & 1 ? '' : 'not ') + 'truncated');
      B(0x0100, 'Recursion desired: ' + ((fl >> 8) & 1 ? 'Do query recursively' : 'Do not query recursively'));
      B(0x0080, 'Recursion available: Server can ' + ((fl >> 7) & 1 ? '' : 'not ') + 'do recursive queries');
      B(0x0040, 'Z: reserved (' + ((fl >> 6) & 1) + ')');
      B(0x0020, 'Answer authenticated: ' + ((fl >> 5) & 1 ? 'Authenticated' : 'Not authenticated'));
      B(0x0010, 'Non-authenticated data: ' + ((fl >> 4) & 1 ? 'Acceptable' : 'Unacceptable'));
      B(0x000f, 'Reply code: ' + rcn + ' (' + rc + ')');
    }
    root.add('Questions', qd, o + 4, 2);
    root.add('Answer RRs', an, o + 6, 2);
    root.add('Authority RRs', ns, o + 8, 2);
    root.add('Additional RRs', ar, o + 10, 2);

    let p = o + 12, qinfo = '';
    if (qd) {
      const qn = root.add('Queries', '', p, 0);
      for (let i = 0; i < Math.min(qd, 64); i++) {
        const nm = dnsName(d, p, o, end);
        need(c, nm.next, 4, 'DNS', end);
        const t = dv.getUint16(nm.next), cl = dv.getUint16(nm.next + 2);
        const q = qn.add(nm.name + ': type ' + (DNS_T[t] || t) + ', class ' + (cl === 1 ? 'IN' : cl), '', p, nm.next + 4 - p);
        q.add('Name', nm.name, p, nm.next - p);
        q.add('Type', (DNS_T[t] || 'Unknown') + ' (' + t + ')', nm.next, 2);
        q.add('Class', (cl === 1 ? 'IN' : 'Class ' + cl) + ' (' + hex(cl, 4) + ')', nm.next + 2, 2);
        m.dnsNames.push(nm.name);
        if (!qinfo) { qinfo = (DNS_T[t] || t) + ' ' + nm.name; m.dns.qtype = String(DNS_T[t] || t); }
        p = nm.next + 4;
      }
      qn.end = p;
    }
    const answers = [];
    const sections = [['Answers', an], ['Authoritative nameservers', ns], ['Additional records', ar]];
    sections.forEach(([label, cnt], si) => {
      if (!cnt) return;
      const sn = root.add(label, '', p, 0);
      for (let i = 0; i < Math.min(cnt, 64); i++) {
        const r = parseRR(c, p, o, end, sn);
        if (si === 0) answers.push(r.summary);
        p = r.next;
      }
      sn.end = p;
    });
    m.info = opn + (qr ? ' response' : '') + ' ' + hex(id, 4) + (qr && rc ? ' ' + rcn : '') + (qinfo ? ' ' + qinfo : '') + (answers.length ? ' ' + answers.join(', ') : '');
    if (qr && rc) { m.error = true; m.errKind = 'DNS ' + rcn; }
  }

  function parseRR(c, p, base, end, sec) {
    const { d, dv } = c;
    const start = p;
    const nm = dnsName(d, p, base, end);
    p = nm.next;
    need(c, p, 10, 'DNS', end);
    const type = dv.getUint16(p), cls = dv.getUint16(p + 2), ttl = dv.getUint32(p + 4), rl = dv.getUint16(p + 8);
    p += 10;
    need(c, p, rl, 'DNS', end);
    let txt = '', kind = '';
    const tn = DNS_T[type] || String(type);
    const kids = [];
    if (type === 1 && rl === 4) { txt = ip4(d, p); kind = 'Address'; }
    else if (type === 28 && rl === 16) { txt = ip6(d, p); kind = 'AAAA Address'; }
    else if (type === 2 || type === 5 || type === 12) { txt = dnsName(d, p, base, end).name; kind = tn === 'CNAME' ? 'CNAME' : tn === 'NS' ? 'Name Server' : 'Domain Name'; }
    else if (type === 15 && rl >= 3) { const pr = dv.getUint16(p); txt = pr + ' ' + dnsName(d, p + 2, base, end).name; kind = 'Mail Exchange'; }
    else if (type === 16 && rl >= 1) { txt = ascii(d, p + 1, p + rl); kind = 'TXT'; }
    else if (type === 6) { txt = dnsName(d, p, base, end).name; kind = 'Primary name server'; }
    else if (type === 64 || type === 65) {
      /* SVCB and HTTPS records say where a service really lives and how to reach it: the
         priority, the target name, and parameters such as the ALPN list and address hints. A
         CDN changes these constantly, so a capture shows what the resolver actually got. */
      const prio = dv.getUint16(p);
      const tgt = dnsName(d, p + 2, base, end);
      const svc = { name: nm.name, type: tn, priority: prio, target: tgt.name, alpn: [], port: null, ipv4: [], ipv6: [], ech: 0, keys: [] };
      let q = tgt.next;
      while (q + 4 <= p + rl) {
        const key = dv.getUint16(q), vlen = dv.getUint16(q + 2);
        const vstart = q + 4, vend = Math.min(vstart + vlen, p + rl);
        svc.keys.push(key);
        if (key === 1) {
          let a = vstart;
          while (a < vend) { const l = d[a]; svc.alpn.push(derStr(d, a + 1, Math.min(l, vend - a - 1))); a += 1 + l; }
        } else if (key === 3 && vlen === 2) svc.port = dv.getUint16(vstart);
        else if (key === 4) { for (let a = vstart; a + 4 <= vend; a += 4) svc.ipv4.push(ip4(d, a)); }
        else if (key === 6) { for (let a = vstart; a + 16 <= vend; a += 16) svc.ipv6.push(ip6(d, a)); }
        else if (key === 5) svc.ech = vlen;
        q = vend;
      }
      kids.push(svc);
      c.m.svcb = c.m.svcb || [];
      c.m.svcb.push(svc);
      txt = 'priority ' + prio + ' ' + (tgt.name || '.') + (svc.alpn.length ? ' alpn=' + svc.alpn.join('/') : '') + (svc.port ? ' port ' + svc.port : '') + (svc.ipv4.length ? ' ' + svc.ipv4.join(',') : '');
      kind = tn + ' record';
    }
    else if (type === 41) {
      const udpSize = cls, extRc = (ttl >>> 24) & 255, ver = (ttl >>> 16) & 255, flags = ttl & 0xffff;
      txt = 'EDNS0 udp ' + udpSize + (flags & 0x8000 ? ' DO' : '') + (ver ? ' version ' + ver : '');
      kind = 'EDNS0 option';
      c.m.edns = { udpSize: udpSize, version: ver, do: !!(flags & 0x8000) };
    }
    const rn = sec.add(nm.name + ': type ' + tn + ', class ' + (cls === 1 ? 'IN' : cls) + (txt ? ', ' + (kind === 'Address' ? 'addr ' : '') + txt : ''), '', start, p + rl - start);
    rn.add('Name', nm.name, start, nm.next - start);
    rn.add('Type', tn + ' (' + type + ')', nm.next, 2);
    rn.add('Class', (cls === 1 ? 'IN' : 'Class ' + cls) + ' (' + hex(cls, 4) + ')', nm.next + 2, 2);
    rn.add('Time to live', ttl + ' (' + ttl + ' seconds)', nm.next + 4, 4);
    rn.add('Data length', rl, nm.next + 8, 2);
    if (txt) rn.add(kind, txt, p, rl);
    return { next: p + rl, summary: tn + (txt ? ' ' + txt : '') };
  }

  /* ===========================================================================
     Flow analysis: relative TCP numbers + retransmission detection.
     Call process() on every packet in capture order after dissect(pkt, false).
     ========================================================================= */
  class FlowTracker {
    constructor() { this.dirs = new Map(); }
    process(pkt) {
      const m = pkt.m;
      if (!m.tcp || !m.ipSrc) return;
      const t = m.tcp;
      const k = m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp;
      const rk = m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp;
      let st = this.dirs.get(k);
      if (!st) { st = { isn: t.seq, next: t.seq, segs: new Map() }; this.dirs.set(k, st); }
      const peer = this.dirs.get(rk);
      pkt.rel = { seq: (t.seq - st.isn) >>> 0, ack: (t.flags & 16) && peer ? (t.ack - peer.isn) >>> 0 : t.ack };
      const adv = t.len + (t.flags & 2 ? 1 : 0) + (t.flags & 1 ? 1 : 0);
      /* A keepalive repeats the last byte the peer already acknowledged: one byte or none, with
         a sequence number one behind the next expected one. Without this it looks exactly like a
         retransmission, which is why keepalives used to be counted as one. When the receiver has
         advertised no window at all, the same shape is a zero window probe instead. */
      if (st.data && !(t.flags & 6) && t.len <= 1 && t.seq === ((st.next - 1) >>> 0)) {
        if (t.win === 0) m.zeroWinProbe = true; else m.keepalive = true;
        if (!m.appInfo) m.info = tcpInfoStr(m, pkt.rel);
        if (m.zeroWinProbe) m.info = '[TCP ZeroWindowProbe] ' + m.info; else m.info = '[TCP Keep-Alive] ' + m.info;
        return;
      }
      if (adv > 0 && !(t.flags & 4)) {
        if (((t.seq + adv - st.next) | 0) <= 0) {
          m.retrans = true; m.error = true; m.errKind = 'Retransmission';
          pkt.analysis = { retrans: true };
          /* How long the sender waited before repeating the data. A retransmission that arrives
             long after the original is a lost segment or a stalled path; one that arrives almost
             at once is usually a spurious retransmission caused by a late acknowledgement. */
          const prevSeg = st.segs.get(t.seq);
          if (prevSeg) m.retransDelay = (pkt.sec + pkt.nsec / 1e9) - prevSeg.t;
        } else {
          st.next = (t.seq + adv) >>> 0;
          if (adv > 1) st.data = true;
          if (!st.segs) st.segs = new Map();
          st.segs.set(t.seq, { t: pkt.sec + pkt.nsec / 1e9 });
          if (st.segs.size > 64) st.segs.delete(st.segs.keys().next().value);
        }
      }
      if (!m.appInfo) m.info = tcpInfoStr(m, pkt.rel);
      if (m.retrans) m.info = '[TCP Retransmission] ' + m.info;
    }
  }

  /* ===========================================================================
     Capture readers
     ========================================================================= */
  const LINKTYPES = { 0: 'BSD loopback', 1: 'Ethernet', 101: 'Raw IP', 113: 'Linux cooked', 228: 'Raw IPv4', 229: 'Raw IPv6' };

  function readCapture(buf) {
    if (buf.byteLength < 12) throw new Error('The file is too small to be a capture file.');
    const dv = new DataView(buf);
    const magic = dv.getUint32(0, false);
    if (magic === 0x0a0d0d0a) return readPcapng(buf, dv);
    let le, nano;
    switch (magic) {
      case 0xa1b2c3d4: le = false; nano = false; break;
      case 0xd4c3b2a1: le = true; nano = false; break;
      case 0xa1b23c4d: le = false; nano = true; break;
      case 0x4d3cb2a1: le = true; nano = true; break;
      default: throw new Error('Unrecognized file format. TabShark reads .pcap and .pcapng captures.');
    }
    if (buf.byteLength < 24) throw new Error('The pcap global header is incomplete.');
    const cap = {
      format: 'pcap', littleEndian: le, nano,
      versionMajor: dv.getUint16(4, le), versionMinor: dv.getUint16(6, le),
      thisZone: dv.getInt32(8, le), snaplen: dv.getUint32(16, le),
      linkType: dv.getUint32(20, le) & 0x0fffffff, packets: [], warnings: [], size: buf.byteLength
    };
    let p = 24, no = 0;
    while (p + 16 <= buf.byteLength) {
      const sec = dv.getUint32(p, le), frac = dv.getUint32(p + 4, le);
      let incl = dv.getUint32(p + 8, le);
      const orig = dv.getUint32(p + 12, le);
      if (incl > 0x1000000) { cap.incomplete = true; cap.warnings.push('Stopped at packet ' + (no + 1) + ': implausible captured length.'); break; }
      if (p + 16 + incl > buf.byteLength) {
        incl = buf.byteLength - p - 16;
        cap.incomplete = true;
        cap.warnings.push('The final packet is truncated in the file.');
      }
      cap.packets.push({
        no: ++no, sec, nsec: nano ? frac : frac * 1000, capLen: incl, origLen: orig,
        data: new Uint8Array(buf, p + 16, incl), link: cap.linkType, fileOffset: p
      });
      p += 16 + incl;
    }
    /* Whatever is left is shorter than one record header. The old reader walked past it without a word,
       which turned a file that stopped mid-record into a file that looked finished. */
    if (p < buf.byteLength) {
      cap.incomplete = true;
      cap.warnings.push('The file ends in the middle of a packet header.');
    }
    return cap;
  }

  function readPcapng(buf, dv) {
    const total = buf.byteLength;
    const cap = { format: 'pcapng', littleEndian: true, nano: false, packets: [], warnings: [], size: total, linkType: -1, snaplen: 0, versionMajor: 1, versionMinor: 0, links: [] };
    let p = 0, le = true, ifs = [], no = 0;
    while (p + 12 <= total) {
      let type = dv.getUint32(p, le);
      if (type === 0x0a0d0d0a) {
        le = dv.getUint32(p + 8, true) === 0x1a2b3c4d;
        if (!le && dv.getUint32(p + 8, false) !== 0x1a2b3c4d) { cap.warnings.push('Unknown byte-order magic in section header.'); le = true; }
        cap.littleEndian = le;
        cap.versionMajor = dv.getUint16(p + 12, le); cap.versionMinor = dv.getUint16(p + 14, le);
        ifs = [];
        type = 0x0a0d0d0a;
      }
      const blen = dv.getUint32(p + 4, le);
      if (blen < 12 || blen % 4 || p + blen > total) { cap.incomplete = true; cap.warnings.push('Stopped at a damaged block at byte ' + p + '.'); break; }
      const b = p + 8;
      if (type === 1) {
        const link = dv.getUint16(b, le), snap = dv.getUint32(b + 4, le);
        let ups = 1e6, q = b + 8;
        while (q + 4 <= p + blen - 4) {
          const code = dv.getUint16(q, le), ol = dv.getUint16(q + 2, le);
          if (code === 0) break;
          if (code === 9 && ol >= 1) { const v = dv.getUint8(q + 4); ups = (v & 0x80) ? Math.pow(2, v & 0x7f) : Math.pow(10, v); }
          q += 4 + ((ol + 3) & ~3);
        }
        ifs.push({ link, snap, ups });
        /* A pcapng file can carry several interfaces, and they need not share a link type. The strip used to
           name only the first one, which quietly mislabelled every packet captured on another interface. */
        if (cap.links.indexOf(link) < 0) cap.links.push(link);
        if (cap.linkType < 0) { cap.linkType = link; cap.snaplen = snap; }
      } else if (type === 6 && blen >= 32) {
        const id = dv.getUint32(b, le), hi = dv.getUint32(b + 4, le), lo = dv.getUint32(b + 8, le);
        let incl = dv.getUint32(b + 12, le);
        const orig = dv.getUint32(b + 16, le), itf = ifs[id] || { link: 1, ups: 1e6 };
        incl = Math.min(incl, blen - 32);
        const t = (BigInt(hi) << 32n) | BigInt(lo), ub = BigInt(Math.round(itf.ups));
        const sec = Number(t / ub), rem = Number(t % ub);
        cap.packets.push({
          no: ++no, sec, nsec: Math.round(rem * 1e9 / itf.ups), capLen: incl, origLen: orig,
          data: new Uint8Array(buf, b + 20, incl), link: itf.link, iface: id, fileOffset: p
        });
      } else if (type === 3 && blen >= 16) {
        const orig = dv.getUint32(b, le), itf = ifs[0] || { link: 1 };
        const incl = Math.min(orig, blen - 16);
        cap.packets.push({ no: ++no, sec: 0, nsec: 0, capLen: incl, origLen: orig, data: new Uint8Array(buf, b + 4, incl), link: itf.link, iface: 0, fileOffset: p });
      }
      p += blen;
    }
    if (p < total) {
      cap.incomplete = true;
      cap.warnings.push('The file ends in the middle of a block.');
    }
    if (cap.linkType < 0) cap.linkType = 1;
    return cap;
  }

  /* ===========================================================================
     Sample capture generator - builds a real little-endian microsecond pcap
     in memory, with valid IPv4 / TCP / UDP checksums.
     ========================================================================= */
  function generateSample() {
    const frames = [];
    const be16 = (n) => [(n >> 8) & 255, n & 255];
    const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const ipb = (s) => s.split('.').map(Number);
    const mb = (s) => s.split(':').map((x) => parseInt(x, 16));
    const str = (s) => Array.from(s, (ch) => ch.charCodeAt(0));
    const fin = (a) => (~csum(a, 0, a.length)) & 0xffff;

    const CL = { mac: '3c:22:fb:7a:10:5e', ip: '192.168.1.10' };
    const GW = { mac: 'a4:2b:b0:11:c3:90', ip: '192.168.1.1' };
    const WEB = '93.184.216.34', SEC = '142.250.74.46', PEER = '192.168.1.50';
    const ids = {};
    const nextId = (ip) => (ids[ip] = (ids[ip] || 0x2a00) + 1);

    const eth = (dm, sm, type, pl) => mb(dm).concat(mb(sm), be16(type), pl);
    function ipv4p(src, dst, proto, pl, ttl) {
      const h = [0x45, 0, ...be16(20 + pl.length), ...be16(nextId(src)), 0x40, 0, ttl || 64, proto, 0, 0, ...ipb(src), ...ipb(dst)];
      const ck = fin(h); h[10] = ck >> 8; h[11] = ck & 255;
      return h.concat(pl);
    }
    function l4sum(src, dst, proto, seg, at) {
      const ps = [...ipb(src), ...ipb(dst), 0, proto, ...be16(seg.length)];
      const ck = fin(ps.concat(seg));
      seg[at] = ck >> 8; seg[at + 1] = ck & 255;
      return seg;
    }
    function tcpSeg(src, dst, sp, dp, seq, ack, flags, win, pl, opts) {
      opts = opts || []; pl = pl || [];
      const seg = [...be16(sp), ...be16(dp), ...be32(seq), ...be32(ack), ((20 + opts.length) / 4) << 4, flags, ...be16(win), 0, 0, 0, 0, ...opts, ...pl];
      return l4sum(src, dst, 6, seg, 16);
    }
    function udpSeg(src, dst, sp, dp, pl) {
      const seg = [...be16(sp), ...be16(dp), ...be16(8 + pl.length), 0, 0, ...pl];
      return l4sum(src, dst, 17, seg, 6);
    }
    const out = (t, dm, sm, type, pl) => frames.push({ t, bytes: eth(dm, sm, type, pl) });
    const toWeb = (t, ip, seg) => out(t, GW.mac, CL.mac, 0x0800, ipv4p(CL.ip, ip, 6, seg));
    const fromWeb = (t, ip, seg) => out(t, CL.mac, GW.mac, 0x0800, ipv4p(ip, CL.ip, 6, seg, 57));

    const qname = (n) => n.split('.').flatMap((l) => [l.length, ...str(l)]).concat(0);
    const dnsQuery = (id, name) => [...be16(id), 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, ...qname(name), 0, 1, 0, 1];

    /* ARP */
    out(0.0, 'ff:ff:ff:ff:ff:ff', CL.mac, 0x0806, [0, 1, 8, 0, 6, 4, 0, 1, ...mb(CL.mac), ...ipb(CL.ip), 0, 0, 0, 0, 0, 0, ...ipb(GW.ip)]);
    out(0.000812, CL.mac, GW.mac, 0x0806, [0, 1, 8, 0, 6, 4, 0, 2, ...mb(GW.mac), ...ipb(GW.ip), ...mb(CL.mac), ...ipb(CL.ip)]);

    /* DNS query + response (compressed name pointer) */
    const q1 = dnsQuery(0x1a2b, 'example.com');
    out(0.012104, GW.mac, CL.mac, 0x0800, ipv4p(CL.ip, GW.ip, 17, udpSeg(CL.ip, GW.ip, 53114, 53, q1)));
    const r1 = [...be16(0x1a2b), 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0, ...qname('example.com'), 0, 1, 0, 1, 0xc0, 0x0c, 0, 1, 0, 1, ...be32(3600), 0, 4, ...ipb(WEB)];
    out(0.036421, CL.mac, GW.mac, 0x0800, ipv4p(GW.ip, CL.ip, 17, udpSeg(GW.ip, CL.ip, 53, 53114, r1), 64));

    /* TCP 3-way handshake + HTTP GET + 200 OK + close */
    const synOpts = [2, 4, 0x05, 0xb4, 4, 2, 8, 10, ...be32(884200), ...be32(0), 1, 3, 3, 7];
    const sackOpts = [2, 4, 0x05, 0xb4, 4, 2, 8, 10, ...be32(77310), ...be32(884200), 1, 3, 3, 8];
    const tsOpts = (a, b) => [1, 1, 8, 10, ...be32(a), ...be32(b)];
    const cs = 0x3b9aca01, ss = 0x7c1e4a00, SP = 49722;
    toWeb(0.037102, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs, 0, 0x02, 64240, [], synOpts));
    fromWeb(0.058734, WEB, tcpSeg(WEB, CL.ip, 80, SP, ss, cs + 1, 0x12, 65535, [], sackOpts));
    toWeb(0.058801, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs + 1, ss + 1, 0x10, 502, [], tsOpts(884231, 77310)));
    const get = str('GET / HTTP/1.1\r\nHost: example.com\r\nUser-Agent: TabShark-Sample/1.0\r\nAccept: text/html\r\nConnection: close\r\n\r\n');
    toWeb(0.059377, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs + 1, ss + 1, 0x18, 502, get, tsOpts(884232, 77310)));
    fromWeb(0.081204, WEB, tcpSeg(WEB, CL.ip, 80, SP, ss + 1, cs + 1 + get.length, 0x10, 508, [], tsOpts(77340, 884232)));
    const body = str('<!doctype html><html><head><title>Example Domain</title></head><body><h1>Example Domain</h1><p>Captured with TabShark.</p></body></html>');
    const resp = str('HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Length: ' + body.length + '\r\nConnection: close\r\n\r\n').concat(body);
    fromWeb(0.082311, WEB, tcpSeg(WEB, CL.ip, 80, SP, ss + 1, cs + 1 + get.length, 0x18, 508, resp, tsOpts(77341, 884232)));
    toWeb(0.082544, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs + 1 + get.length, ss + 1 + resp.length, 0x10, 502, [], tsOpts(884260, 77341)));
    toWeb(0.090391, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs + 1 + get.length, ss + 1 + resp.length, 0x11, 502, [], tsOpts(884268, 77341)));
    fromWeb(0.112187, WEB, tcpSeg(WEB, CL.ip, 80, SP, ss + 1 + resp.length, cs + 2 + get.length, 0x11, 508, [], tsOpts(77390, 884268)));
    toWeb(0.112243, WEB, tcpSeg(CL.ip, WEB, SP, 80, cs + 2 + get.length, ss + 2 + resp.length, 0x10, 502, [], tsOpts(884290, 77390)));

    /* UDP datagram */
    const probe = str('TabShark UDP probe #1');
    out(0.204511, 'b8:27:eb:44:19:2c', CL.mac, 0x0800, ipv4p(CL.ip, PEER, 17, udpSeg(CL.ip, PEER, 51515, 5001, probe)));

    /* ICMP echo */
    const echo = (type, id, sq) => { const h = [type, 0, 0, 0, ...be16(id), ...be16(sq), ...str('abcdefghijklmnopqrstuvwabcdefghi')]; const ck = fin(h); h[2] = ck >> 8; h[3] = ck & 255; return h; };
    out(0.402018, GW.mac, CL.mac, 0x0800, ipv4p(CL.ip, GW.ip, 1, echo(8, 0x0001, 1)));
    out(0.402967, CL.mac, GW.mac, 0x0800, ipv4p(GW.ip, CL.ip, 1, echo(0, 0x0001, 1), 64));

    /* DNS error: NXDOMAIN */
    out(0.500114, GW.mac, CL.mac, 0x0800, ipv4p(CL.ip, GW.ip, 17, udpSeg(CL.ip, GW.ip, 53871, 53, dnsQuery(0x5c3d, 'nonexistent.invalid'))));
    const r2 = [...be16(0x5c3d), 0x81, 0x83, 0, 1, 0, 0, 0, 0, 0, 0, ...qname('nonexistent.invalid'), 0, 1, 0, 1];
    out(0.515602, CL.mac, GW.mac, 0x0800, ipv4p(GW.ip, CL.ip, 17, udpSeg(GW.ip, CL.ip, 53, 53871, r2), 64));

    /* TCP RST: connection refused */
    toWeb(0.600231, WEB, tcpSeg(CL.ip, WEB, 49730, 8081, 0x1d4c0a10, 0, 0x02, 64240, [], synOpts));
    fromWeb(0.621874, WEB, tcpSeg(WEB, CL.ip, 8081, 49730, 0, 0x1d4c0a11, 0x14, 0, [], []));

    /* TLS handshake with a retransmitted ClientHello */
    const ext = (t, data) => [...be16(t), ...be16(data.length), ...data];
    const host = str('www.example.org');
    const rnd = (seed) => Array.from({ length: 32 }, (_, i) => (seed + i * 7) & 255);
    const sni = ext(0, [...be16(host.length + 3), 0, ...be16(host.length), ...host]);
    const alpn = ext(16, [...be16(12), 2, ...str('h2'), 8, ...str('http/1.1')]);
    const exts = sni.concat(ext(10, [0, 4, 0, 0x1d, 0, 0x17]), ext(13, [0, 4, 4, 3, 8, 4]), alpn, ext(43, [2, 3, 4]), ext(45, [1, 1]));
    const chBody = [3, 3, ...rnd(11), 32, ...rnd(97), 0, 8, 0x13, 1, 0x13, 2, 0x13, 3, 0xc0, 0x2b, 1, 0, ...be16(exts.length), ...exts];
    const ch = [22, 3, 1, ...be16(chBody.length + 4), 1, 0, ...be16(chBody.length), ...chBody];
    const shBody = [3, 3, ...rnd(201), 32, ...rnd(97), 0x13, 1, 0, 0, 46, 0, 43, 0, 2, 3, 4, 0, 51, 0, 36, 0, 0x1d, 0, 32, ...rnd(5)];
    const sh = [22, 3, 3, ...be16(shBody.length + 4), 2, 0, ...be16(shBody.length), ...shBody];
    const appData = [23, 3, 3, 0, 40, ...rnd(33), ...rnd(9).slice(0, 8)];
    const c2 = 0x4a3b2c10, s2 = 0x91a0b000;
    toWeb(0.800412, SEC, tcpSeg(CL.ip, SEC, 49741, 443, c2, 0, 0x02, 64240, [], synOpts));
    fromWeb(0.811893, SEC, tcpSeg(SEC, CL.ip, 443, 49741, s2, c2 + 1, 0x12, 65535, [], sackOpts));
    toWeb(0.811940, SEC, tcpSeg(CL.ip, SEC, 49741, 443, c2 + 1, s2 + 1, 0x10, 502, [], tsOpts(884800, 77400)));
    toWeb(0.812377, SEC, tcpSeg(CL.ip, SEC, 49741, 443, c2 + 1, s2 + 1, 0x18, 502, ch, tsOpts(884801, 77400)));
    toWeb(1.021904, SEC, tcpSeg(CL.ip, SEC, 49741, 443, c2 + 1, s2 + 1, 0x18, 502, ch, tsOpts(885010, 77400)));
    fromWeb(1.034120, SEC, tcpSeg(SEC, CL.ip, 443, 49741, s2 + 1, c2 + 1 + ch.length, 0x18, 508, sh.concat([20, 3, 3, 0, 1, 1], appData), tsOpts(77620, 885010)));

    /* Serialise as classic little-endian microsecond pcap */
    const base = Math.floor(Date.UTC(2026, 10, 19, 9, 30, 0) / 1000);
    let size = 24;
    frames.forEach((f) => (size += 16 + f.bytes.length));
    const buf = new ArrayBuffer(size), dv = new DataView(buf), u8 = new Uint8Array(buf);
    dv.setUint32(0, 0xa1b2c3d4, true); dv.setUint16(4, 2, true); dv.setUint16(6, 4, true);
    dv.setInt32(8, 0, true); dv.setUint32(12, 0, true); dv.setUint32(16, 65535, true); dv.setUint32(20, 1, true);
    let p = 24;
    frames.forEach((f) => {
      const whole = Math.floor(f.t), us = Math.round((f.t - whole) * 1e6);
      dv.setUint32(p, base + whole, true); dv.setUint32(p + 4, us, true);
      dv.setUint32(p + 8, f.bytes.length, true); dv.setUint32(p + 12, f.bytes.length, true);
      u8.set(f.bytes, p + 16);
      p += 16 + f.bytes.length;
    });
    return buf;
  }

  global.TabShark = { readCapture, dissect, FlowTracker, generateSample, LINKTYPES, hex, ascii };
})(typeof window !== 'undefined' ? window : globalThis);

/* =============================================================================
   TabShark - app.js
   UI layer: splash, file loading, display filter, virtualized packet list,
   protocol tree, hex/ASCII viewer with two-way byte cross-highlighting.
   ============================================================================= */
(function () {
  'use strict';

  const TS = window.TabShark;
  const $ = (id) => document.getElementById(id);
  const ROW = 26, HEAD = 28;

  /* ------------------------------ icons ---------------------------------- */
  const ICONS = {
    upload: '<path d="M12 15V4"/><path d="m7 9 5-5 5 5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r="1"/>',
    shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    tcp: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
    send: '<path d="m21 3-9 18-2-8-8-2z"/><path d="M21 3 10 13"/>',
    book: '<path d="M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    network: '<rect x="9" y="3" width="6" height="5"/><rect x="3" y="16" width="6" height="5"/><rect x="15" y="16" width="6" height="5"/><path d="M12 8v4M6 16v-4h12v4"/>',
    box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    alert: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17h.01"/>'
  };
  const icon = (n, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
  document.querySelectorAll('svg.ic[data-ic]').forEach((s) => {
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[s.dataset.ic] || '';
  });

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hx2 = (n) => n.toString(16).padStart(2, '0');
  const fmtBytes = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

  /* ------------------------------ splash --------------------------------- */
  (function splash() {
    const el = $('splash'), fill = $('splash-fill'), stream = $('splash-hex');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = reduce ? 500 : 2600;
    let seed = 0x5eed, t0 = performance.now(), done = false;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0);
    const timer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / total);
      fill.style.width = (p * 100).toFixed(1) + '%';
      let s = '';
      for (let i = 0; i < 12; i++) s += hx2(rnd() >>> 24) + ' ';
      stream.textContent = s.trim();
      if (p >= 1) finish();
    }, 60);
    function finish() {
      if (done) return;
      done = true;
      clearInterval(timer);
      fill.style.width = '100%';
      $('app').hidden = false;
      el.classList.add('out');
      setTimeout(() => el.remove(), 800);
    }
    el.addEventListener('click', finish);
  })();

  /* ------------------------------ state ---------------------------------- */
  const state = {
    cap: null, name: '', packets: [], view: [], sel: -1, selNode: null, tree: null,
    filterText: '', pred: null, matches: [], matchSet: new Set(), matchPos: -1, animate: false,
    hexEls: [], ascEls: [], nodeEls: new Map(), range: { sel: null, hv: null }, timeMode: 'rel'
  };

  const plist = $('plist'), vrows = $('vrows'), treeEl = $('tree'), hexEl = $('hex');
  window.TabSharkInternals = { state, selectView, toast, setFilter, setTimeMode, timeCell, applyFilter, renderRows, readCapture: TS.readCapture, dissect: TS.dissect, compileFilter };

  /* ---------------------------- protocol style --------------------------- */
  function protoStyle(m) {
    const p = m.proto || '';
    if (p === 'TCP') return { cls: 'tcp', icon: 'tcp' };
    if (p === 'UDP') return { cls: 'udp', icon: 'send' };
    if (p === 'HTTP') return { cls: 'web', icon: 'globe' };
    if (/^(TLS|SSL)/.test(p)) return { cls: 'web', icon: 'lock' };
    if (p === 'DNS' || p === 'MDNS') return { cls: 'dns', icon: 'book' };
    if (p === 'ICMP' || p === 'ICMPv6') return { cls: 'icmp', icon: 'activity' };
    if (p === 'ARP') return { cls: 'icmp', icon: 'network' };
    return { cls: 'other', icon: 'box' };
  }

  /* ------------------------------ toasts --------------------------------- */
  function toast(msg, err) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    $('toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, err ? 6000 : 3500);
  }

  /* ----------------------------- file loading ---------------------------- */
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  /* A parse of a very large capture runs in chunks between frames. Each load takes a number, and a cancel
     bumps the number, so the loop can stop at the next chunk instead of running to the end of a file the
     person has already given up on. */
  let parseSeq = 0;

  /* Khaled's rule, 26 December: nothing works without an account. The file is not read, and the
     sample is not built, until the app knows who is asking. The check sits at the two places a person
     starts from, so the parse path itself stays as it was for the tests and for tools that reload a
     capture they already own. */
  function signedIn() {
    try { const A = window.TabSharkAccount; return !!(A && typeof A.session === 'function' && A.session()); } catch (e) { return false; }
  }
  function askForAccount() {
    try { if (window.TabSharkPages && typeof window.TabSharkPages.open === 'function') window.TabSharkPages.open('account'); } catch (e) { /* none */ }
    toast('Sign in to TabShark to open a capture.', true);
  }

  async function loadFile(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await loadBuffer(buf, file.name);
    } catch (e) {
      toast(e && e.message ? e.message : 'Could not read this file.', true);
      progress(null);
    }
  }

  function progress(p) {
    const bar = $('progress');
    if (p === null) { bar.hidden = true; $('progress-fill').style.width = '0'; return; }
    bar.hidden = false;
    $('progress-fill').style.width = (p * 100).toFixed(1) + '%';
  }

  async function loadBuffer(buf, name) {
    const seq = ++parseSeq;
    const stale = () => seq !== parseSeq;
    progress(0.02);
    await nextFrame();
    if (stale()) { progress(null); return false; }
    let cap;
    try { cap = TS.readCapture(buf); }
    catch (e) { progress(null); toast(e.message, true); return false; }
    if (!cap.packets.length) { progress(null); toast('This capture contains no packets.', true); return false; }
    /* A file with more than one interface says so on each packet, so the frame line can name where it came from. */
    cap.multiIface = !!(cap.links && cap.links.length > 1);
    if (cap.multiIface) for (let i = 0; i < cap.packets.length; i++) cap.packets[i].showIface = true;

    const ft = new TS.FlowTracker(), pk = cap.packets, first = pk[0];
    for (let i = 0; i < pk.length; i++) {
      const p = pk[i];
      p.rel_t = (p.sec - first.sec) + (p.nsec - first.nsec) / 1e9;
      p.m = TS.dissect(p, false).m;
      ft.process(p);
      if (i % 1500 === 1499) {
        if (stale()) { progress(null); return false; }
        progress(0.05 + 0.9 * (i / pk.length));
        await nextFrame();
        if (stale()) { progress(null); return false; }
      }
    }
    /* ARP carries no authentication at all. When two different hardware addresses claim the same
       IP inside one capture, the later claim is either a duplicate address on the wire or someone
       answering for it, so it is flagged on the packet and left for the reader to judge. */
    const arpClaim = new Map();
    for (let i = 0; i < pk.length; i++) {
      const a = pk[i].m && pk[i].m.arp;
      if (!a || !a.spa) continue;
      const prev = arpClaim.get(a.spa);
      if (prev === undefined) arpClaim.set(a.spa, a.sha);
      else if (prev !== a.sha) { pk[i].m.warn = true; pk[i].m.warnKind = 'ARP address conflict'; a.conflict = prev; }
    }
    state.cap = cap; state.raw = buf; state.name = name; state.packets = pk; state.sel = -1; state.selNode = null;
    state.matches = []; state.matchSet = new Set(); state.matchPos = -1;
    $('find').value = ''; $('find-count').textContent = '';
    $('empty').hidden = true; $('workspace').hidden = false; $('filterbar').hidden = false;
    $('fileinfo').hidden = false; $('btn-clear').hidden = false;
    $('fi-name').textContent = name;
    $('fi-format').textContent = (cap.format === 'pcapng' ? 'pcapng' : 'pcap ' + (cap.nano ? 'ns' : 'us') + ', ' + (cap.littleEndian ? 'little' : 'big') + '-endian') + ', ' + fmtBytes(cap.size);
    const linkName = (l) => TS.LINKTYPES[l] || 'Link type ' + l;
    const links = cap.links && cap.links.length ? cap.links : [cap.linkType];
    const fi = $('fi-link');
    fi.textContent = '';
    if (links.length > 1) {
      const lab = document.createElement('span');
      lab.textContent = 'Interfaces';
      fi.appendChild(lab);
      fi.appendChild(document.createTextNode(': ' + links.map(linkName).join(', ')));
    } else {
      fi.textContent = linkName(cap.linkType);
    }
    setFileWarn(cap.incomplete ? 'This file is incomplete: it stops in the middle of a record, so anything after that point is missing.' : null);
    state.animate = true;
    applyFilter($('filter').value, true);
    renderChips();
    if (state.view.length) selectView(0, false);
    progress(1);
    setTimeout(() => progress(null), 250);
    cap.warnings.forEach((w) => toast(w, true));
    plist.focus({ preventScroll: true });
    return true;
  }

  /* A file that stopped early is a fact about the capture, not a passing toast. The note sits in the file
     strip for as long as that capture is open, so a cut-off file is never read as the whole story. */
  function setFileWarn(msg) {
    const box = $('fileinfo');
    if (!box) return;
    let el = $('fi-warn');
    if (!msg) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement('span');
      el.id = 'fi-warn';
      el.className = 'chip-static';
      el.style.cssText = 'background:rgba(214,69,69,.16);color:#ffb4b4;border-color:rgba(214,69,69,.55)';
      box.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
  }

  function closeCapture() {
    state.cap = null; state.raw = null; state.packets = []; state.view = []; state.sel = -1; state.selNode = null;
    $('workspace').hidden = true; $('filterbar').hidden = true; $('empty').hidden = false;
    $('fileinfo').hidden = true; $('btn-clear').hidden = true;
    setFileWarn(null);
    $('filter').value = ''; $('find').value = '';
    treeEl.innerHTML = '<div class="pane-empty">Select a packet to inspect its layers.</div>';
    hexEl.innerHTML = '<div class="pane-empty">Bytes appear here.</div>';
    $('st-main').textContent = 'Ready. Open a capture to begin.';
    $('st-field').textContent = '';
  }

  const loadSample = () => loadBuffer(TS.generateSample(), 'TabShark sample capture.pcap');
  /* The gate sits on the controls a person presses, not on the functions the rest of the app and the
     tests call: opening a capture or building the sample from the window needs an account, while a
     tool reloading a capture it already owns does not. */
  /* `what` says what is about to be opened, so gate.js can check it against the plan first. */
  function requireAccount(then, what) {
    if (signedIn()) { const G = window.TabSharkGate; return G && what ? G.admit(then, what) : then(); }
    askForAccount();
    return undefined;
  }

  /* ============================ display filter ============================ */
  const portOf = (p, which) => (p.m.l4 === 'tcp' || p.m.l4 === 'udp') ? (which === 's' ? p.m.sp : which === 'd' ? p.m.dp : [p.m.sp, p.m.dp]) : undefined;
  const only = (p, proto, v) => (p.m.l4 === proto ? v : undefined);
  const flag = (bit) => (p) => (p.m.tcp ? !!(p.m.flags & bit) : undefined);
  const v4 = (p) => p.m.ipv === 4, v6 = (p) => p.m.ipv === 6;
  const FIELDS = {
    'frame.len': (p) => p.origLen, 'frame.cap_len': (p) => p.capLen, 'frame.number': (p) => p.no, 'frame.marked': (p) => !!p.marked,
    'frame.time_relative': (p) => p.rel_t,
    'eth.src': (p) => p.m.ethSrc || undefined, 'eth.dst': (p) => p.m.ethDst || undefined,
    'eth.addr': (p) => (p.m.ethSrc ? [p.m.ethSrc, p.m.ethDst] : undefined),
    'ip.src': (p) => (v4(p) ? p.m.ipSrc : undefined), 'ip.dst': (p) => (v4(p) ? p.m.ipDst : undefined),
    'ip.addr': (p) => (v4(p) ? [p.m.ipSrc, p.m.ipDst] : undefined), 'ip.ttl': (p) => (v4(p) ? p.m.ttl : undefined),
    'ipv6.src': (p) => (v6(p) ? p.m.ipSrc : undefined), 'ipv6.dst': (p) => (v6(p) ? p.m.ipDst : undefined),
    'ipv6.addr': (p) => (v6(p) ? [p.m.ipSrc, p.m.ipDst] : undefined),
    'tcp.srcport': (p) => only(p, 'tcp', p.m.sp), 'tcp.dstport': (p) => only(p, 'tcp', p.m.dp),
    'tcp.port': (p) => only(p, 'tcp', [p.m.sp, p.m.dp]),
    'udp.srcport': (p) => only(p, 'udp', p.m.sp), 'udp.dstport': (p) => only(p, 'udp', p.m.dp),
    'udp.port': (p) => only(p, 'udp', [p.m.sp, p.m.dp]),
    'port': (p) => portOf(p, 'b'), 'srcport': (p) => portOf(p, 's'), 'dstport': (p) => portOf(p, 'd'),
    'tcp.len': (p) => (p.m.tcp ? p.m.tcp.len : undefined), 'tcp.seq': (p) => (p.rel ? p.rel.seq : undefined),
    'tcp.ack': (p) => (p.rel && (p.m.flags & 16) ? p.rel.ack : undefined), 'tcp.window_size': (p) => (p.m.tcp ? p.m.tcp.win : undefined),
    'tcp.flags.fin': flag(1), 'tcp.flags.syn': flag(2), 'tcp.flags.rst': flag(4), 'tcp.flags.reset': flag(4),
    'tcp.flags.psh': flag(8), 'tcp.flags.push': flag(8), 'tcp.flags.ack': flag(16), 'tcp.flags.urg': flag(32),
    'tcp.analysis.retransmission': (p) => (p.m.tcp ? !!p.m.retrans : undefined),
    'dns.qry.name': (p) => (p.m.dnsNames.length ? p.m.dnsNames : undefined),
    'http.request.method': (p) => p.m.method || undefined, 'http.host': (p) => p.m.host || undefined,
    'http.response.code': (p) => p.m.status || undefined,
    'tls.handshake.extensions_server_name': (p) => p.m.sni || undefined
  };
  const PROTO_ALIAS = { ipv4: 'ip', mdns: 'dns', https: 'tls' };
  const PROTOS = new Set(['eth', 'ip', 'ipv6', 'arp', 'tcp', 'udp', 'icmp', 'icmpv6', 'dns', 'http', 'tls', 'ssl', 'frame', 'ipv4', 'mdns', 'https']);

  const asArr = (v) => (Array.isArray(v) ? v : [v]);
  function eq(a, b) {
    if (typeof a === 'boolean') return a === (b === '1' || b.toLowerCase() === 'true');
    if (typeof a === 'number') return a === Number(b);
    return String(a).toLowerCase() === b.toLowerCase();
  }
  function relOp(a, op, b) {
    const x = Number(a), y = Number(b);
    if (isNaN(x) || isNaN(y)) return false;
    return op === '>' ? x > y : op === '<' ? x < y : op === '>=' ? x >= y : x <= y;
  }
  function haystack(p) {
    if (!p._h) p._h = (p.no + ' ' + p.m.src + ' ' + p.m.dst + ' ' + p.m.proto + ' ' + p.m.info + ' ' + p.m.dnsNames.join(' ') + ' ' + p.m.host + ' ' + p.m.sni).toLowerCase();
    return p._h;
  }

  function compileFilter(src) {
    const text = src.trim();
    if (!text) return null;
    const toks = [], re = /\s*(&&|\|\||==|!=|>=|<=|[()!<>]|"[^"]*"|[^\s()!<>=&|"]+)/y;
    while (re.lastIndex < text.length) {
      const at = re.lastIndex, m = re.exec(text);
      if (!m) throw new Error('Unexpected character near "' + text.slice(at, at + 8).trim() + '"');
      toks.push(m[1]);
    }
    let pos = 0;
    const peek = () => toks[pos], next = () => toks[pos++];
    const low = (t) => (t === undefined ? '' : t.toLowerCase());
    const OPS = ['==', '!=', '>', '<', '>=', '<=', 'contains'];
    const unq = (t) => (t[0] === '"' ? t.slice(1, -1) : t);

    function parseOr() {
      let l = parseAnd();
      while (peek() === '||' || low(peek()) === 'or') { next(); l = ((a, b) => (p) => a(p) || b(p))(l, parseAnd()); }
      return l;
    }
    function parseAnd() {
      let l = parseNot();
      while (peek() === '&&' || low(peek()) === 'and') { next(); l = ((a, b) => (p) => a(p) && b(p))(l, parseNot()); }
      return l;
    }
    function parseNot() {
      if (peek() === '!' || low(peek()) === 'not') { next(); const f = parseNot(); return (p) => !f(p); }
      return parsePrimary();
    }
    function parsePrimary() {
      const w = next();
      if (w === undefined) throw new Error('The filter ends unexpectedly');
      if (w === '(') {
        const f = parseOr();
        if (next() !== ')') throw new Error('Missing closing parenthesis');
        return f;
      }
      if (['&&', '||', ')', '==', '!=', '>', '<', '>=', '<='].includes(w)) throw new Error('Unexpected "' + w + '"');
      if (OPS.includes(low(peek()))) {
        const field = FIELDS[low(w)];
        if (!field) throw new Error('Unknown field "' + w + '"');
        const op = low(next());
        const raw = next();
        if (raw === undefined) throw new Error('Missing value after "' + op + '"');
        const val = unq(raw);
        return (p) => {
          const v = field(p);
          if (op === '!=') return v === undefined ? true : !asArr(v).some((x) => eq(x, val));
          if (v === undefined) return false;
          if (op === '==') return asArr(v).some((x) => eq(x, val));
          if (op === 'contains') return asArr(v).some((x) => String(x).toLowerCase().includes(val.toLowerCase()));
          return asArr(v).some((x) => relOp(x, op, val));
        };
      }
      const lw = low(w);
      if (lw === 'error' || lw === 'errors') return (p) => p.m.error;
      if (lw === 'retransmission') return (p) => p.m.retrans;
      if (PROTOS.has(lw)) { const k = PROTO_ALIAS[lw] || lw; return (p) => p.m.protos.includes(k); }
      if (FIELDS[lw]) return (p) => { const v = FIELDS[lw](p); return v !== undefined && v !== false && v !== 0; };
      const needle = unq(w).toLowerCase();
      return (p) => haystack(p).includes(needle);
    }
    const f = parseOr();
    if (pos < toks.length) throw new Error('Unexpected "' + toks[pos] + '"');
    return f;
  }

  let filterTimer = 0;
  function applyFilter(text, quiet) {
    const field = $('filter-field'), msg = $('filter-msg');
    let pred = null;
    try { pred = compileFilter(text); }
    catch (e) {
      field.classList.add('bad'); field.classList.remove('ok');
      msg.textContent = e.message; msg.classList.add('show');
      return;
    }
    msg.classList.remove('show');
    field.classList.remove('bad');
    field.classList.toggle('ok', !!pred);
    $('filter-clear').hidden = !text;
    state.filterText = text.trim();
    state.pred = pred;
    const v = [];
    const pk = state.packets;
    for (let i = 0; i < pk.length; i++) if (!pred || pred(pk[i])) v.push(i);
    state.view = v;
    vrows.style.height = v.length * ROW + 'px';
    $('list-empty').hidden = v.length > 0;
    $('list-empty').style.marginTop = '0';
    $('list-meta').textContent = v.length.toLocaleString() + ' of ' + pk.length.toLocaleString() + ' packets';
    if (!quiet) plist.scrollTop = 0;
    renderRows();
    renderChips();
    runFind(false);
    updateStatus();
  }

  const CHIPS = [
    ['TCP', 'tcp', '--c-tcp'], ['UDP', 'udp', '--c-udp'], ['DNS', 'dns', '--c-dns'], ['HTTP', 'http', '--c-web'],
    ['TLS', 'tls', '--c-web'], ['ICMP', 'icmp', '--c-icmp'], ['ARP', 'arp', '--c-icmp'], ['Errors', 'error', '--c-err'],
    ['SYN', 'tcp.flags.syn && !tcp.flags.ack', '--c-tcp']
  ];
  function renderChips() {
    const box = $('chips');
    const cur = state.filterText;
    const preset = CHIPS.some((c) => c[1] === cur);
    box.innerHTML = CHIPS.map((c) => '<button type="button" class="chip' + (c[1] === cur ? ' on' : '') + '" style="--c:var(' + c[2] + ')" data-f="' + esc(c[1]) + '"><i></i>' + c[0] + '</button>').join('') +
      (cur && !preset ? '<button type="button" class="chip active-filter" data-clear="1" title="Remove this filter">' + esc(cur.length > 48 ? cur.slice(0, 47) + '...' : cur) + icon('x') + '</button>' : '');
  }
  $('chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const f = b.dataset.clear ? '' : b.dataset.f === state.filterText ? '' : b.dataset.f;
    setFilter(f);
  });
  function setFilter(f) { $('filter').value = f; applyFilter(f); }

  $('filter').addEventListener('input', (e) => {
    clearTimeout(filterTimer);
    $('filter-clear').hidden = !e.target.value;
    filterTimer = setTimeout(() => applyFilter(e.target.value), 140);
  });
  /* Filters you type are worth keeping. Arrow up in the box walks back through the filters you
     used, arrow down walks forward again, and the draft you had typed comes back at the end.
     Only filters you finished with are stored: Enter, leaving the box, or pressing a chip. */
  const FH_KEY = 'tabshark.filterHistory';
  function filterHistory() {
    try {
      const v = JSON.parse(localStorage.getItem(FH_KEY) || '[]');
      return Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s.trim()) : [];
    } catch (e) { return []; }
  }
  function rememberFilter(f) {
    const t = String(f || '').trim();
    if (!t) return;
    const h = filterHistory().filter((s) => s !== t);
    h.unshift(t);
    try { localStorage.setItem(FH_KEY, JSON.stringify(h.slice(0, 25))); } catch (e) { /* session only */ }
  }
  let histAt = -1, histDraft = '';
  function setFilterLive(f) {
    $('filter').value = f;
    $('filter-clear').hidden = !f;
    clearTimeout(filterTimer);
    applyFilter(f);
  }
  function walkHistory(step) {
    const h = filterHistory();
    if (!h.length) return false;
    if (step < 0) {
      if (histAt === -1) { histDraft = $('filter').value; histAt = 0; }
      else if (histAt < h.length - 1) histAt += 1;
    } else {
      if (histAt === -1) return false;
      histAt -= 1;
    }
    setFilterLive(histAt === -1 ? histDraft : h[histAt]);
    return true;
  }

  $('filter').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { clearTimeout(filterTimer); applyFilter(e.target.value); rememberFilter(e.target.value); histAt = -1; plist.focus(); return; }
    if (e.key === 'Escape') { setFilter(''); histAt = -1; e.target.blur(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (walkHistory(e.key === 'ArrowUp' ? -1 : 1)) e.preventDefault();
    }
  });
  $('filter').addEventListener('blur', () => { rememberFilter($('filter').value); histAt = -1; });
  $('filter-clear').addEventListener('click', () => { setFilter(''); $('filter').focus(); });

  /* ============================== packet list ============================= */
  let rafPending = false;
  function utcClock(p) {
    if (!p.sec) return 'n/a';
    const dt = new Date(p.sec * 1000);
    if (isNaN(dt)) return 'n/a';
    return dt.toISOString().slice(11, 19) + '.' + String(Math.floor(p.nsec / 1000)).padStart(6, '0');
  }
  function timeCell(p) {
    const mode = state.timeMode;
    if (mode === 'delta') { const q = state.packets[p.no - 2]; return (q ? (p.rel_t - q.rel_t) : 0).toFixed(6); }
    if (mode === 'utc') return utcClock(p);
    return p.rel_t.toFixed(6);
  }
  function setTimeMode(m) { state.timeMode = m === 'delta' || m === 'utc' ? m : 'rel'; renderRows(); }

  /* A screen reader cannot read a row of divs as a sentence, so each packet carries a spoken
     label of its own: number, protocol, endpoints and the summary line. The two words it needs
     come from the interface language; the protocol names and the summary stay as they are. */
  function uiLang() { try { return (window.TabSharkI18n && window.TabSharkI18n.getLang && window.TabSharkI18n.getLang()) || 'en'; } catch (e) { return 'en'; } }
  function rowLabel(p) {
    const m = p.m || {}, ar = uiLang() === 'ar';
    const arrow = ar ? ' إلى ' : ' to ';
    return (ar ? 'حزمة ' : 'Packet ') + p.no + (ar ? '، ' : ', ') + tProto(m.proto || '?') + (ar ? '، ' : ', ') + (m.src || '') + arrow + (m.dst || '') + (m.info ? '. ' + tInfo(m.info) : '');
  }

  /* The packet list's protocol badge and Information column read the dictionary's wording when
     there is one; anything it does not know keeps the English the capture builder produced. */
  function dictWord(name, s) {
    try {
      const I = window.TabSharkI18n, f = I && I[name];
      if (f) { const t = f(s); if (t) return t; }
      const P = window.TabSharkTreeAr, g = P && P[name];
      if (g) { const u = g(s); if (u) return u; }
      return s;
    } catch (e) { return s; }
  }
  function tProto(s) { return dictWord('proto', s); }
  function tInfo(s) { return dictWord('info', s); }

  /* an address the reader named shows its name first; the address stays beside it and in the tip */
  const named = (a) => { const N = window.TabSharkPack60, n = a && N && N.name ? N.name(a) : ''; return n ? '<b class="dn" dir="auto">' + esc(n) + '</b> ' + esc(a) : esc(a); };
  function renderRows() {
    rafPending = false;
    const n = state.view.length;
    if (!n) { vrows.innerHTML = ''; return; }
    const top = plist.scrollTop, h = plist.clientHeight;
    const first = Math.max(0, Math.floor(top / ROW) - 4);
    const last = Math.min(n - 1, Math.ceil((top + h - HEAD) / ROW) + 4);
    const anim = state.animate;
    let html = '';
    for (let vi = first; vi <= last; vi++) {
      const idx = state.view[vi], p = state.packets[idx], m = p.m, st = protoStyle(m);
      const cls = 'row p-' + (m.error ? 'err' : st.cls) + (idx === state.sel ? ' sel' : '') + (p.marked ? ' marked' : '') + (state.matchSet.has(idx) ? ' match' : '') + (anim ? ' enter' : '');
      const d = anim ? ' --d:' + Math.min(420, (vi - first) * 16) + 'ms;' : '';
      html += '<div class="' + cls + '" role="row" aria-label="' + esc(rowLabel(p)) + '" aria-selected="' + (idx === state.sel ? 'true' : 'false') + '" data-v="' + vi + '" style="top:' + vi * ROW + 'px;' + d + '">' +
        '<div class="c-no">' + p.no + '</div><div class="c-time">' + timeCell(p) + '</div>' +
        '<div class="c-src" title="' + esc(m.src) + '">' + named(m.src) + '</div><div class="c-dst" title="' + esc(m.dst) + '">' + named(m.dst) + '</div>' +
        '<div><span class="badge b-' + st.cls + '">' + icon(st.icon) + esc(tProto(m.proto)) + '</span></div>' +
        '<div class="c-len">' + p.origLen + '</div>' +
        '<div class="c-info" title="' + esc(tInfo(m.info)) + '">' + (m.error ? icon('alert', 'eic') : '') + esc(tInfo(m.info)) + '</div></div>';
    }
    vrows.innerHTML = html;
    if (anim) { state.animate = false; }
  }
  const scheduleRows = () => { if (!rafPending) { rafPending = true; requestAnimationFrame(renderRows); } };
  plist.addEventListener('scroll', scheduleRows, { passive: true });
  new ResizeObserver(scheduleRows).observe(plist);

  vrows.addEventListener('click', (e) => {
    const r = e.target.closest('.row');
    if (r) selectView(+r.dataset.v, false);
  });

  function ensureVisible(vi) {
    const h = plist.clientHeight;
    if (vi * ROW < plist.scrollTop) plist.scrollTop = vi * ROW;
    else if (HEAD + (vi + 1) * ROW > plist.scrollTop + h) plist.scrollTop = HEAD + (vi + 1) * ROW - h;
  }

  function selectView(vi, scroll) {
    if (vi < 0 || vi >= state.view.length) return;
    const idx = state.view[vi];
    state.sel = idx;
    if (scroll !== false) ensureVisible(vi);
    renderRows();
    showPacket(state.packets[idx]);
    updateStatus();
  }
  const selectedViewIndex = () => state.view.indexOf(state.sel);

  plist.addEventListener('keydown', (e) => {
    const cur = selectedViewIndex(), n = state.view.length;
    const page = Math.max(1, Math.floor(plist.clientHeight / ROW) - 2);
    let t = null;
    if (e.key === 'ArrowDown') t = cur + 1;
    else if (e.key === 'ArrowUp') t = cur - 1;
    else if (e.key === 'PageDown') t = cur + page;
    else if (e.key === 'PageUp') t = cur - page;
    else if (e.key === 'Home') t = 0;
    else if (e.key === 'End') t = n - 1;
    if (t === null) return;
    e.preventDefault();
    selectView(Math.max(0, Math.min(n - 1, t)));
  });

  function updateStatus() {
    if (!state.cap) return;
    const p = state.sel >= 0 ? state.packets[state.sel] : null;
    $('st-main').textContent = 'Packets: ' + state.packets.length.toLocaleString() + '   Displayed: ' + state.view.length.toLocaleString() +
      (p ? '   Selected: frame ' + p.no + ', ' + p.origLen + ' bytes' : '');
  }

  /* ============================ protocol tree ============================= */
  function showPacket(pkt) {
    const r = TS.dissect(pkt, true);
    state.tree = r.root;
    state.selNode = null;
    state.nodeEls = new Map();
    treeEl.innerHTML = '';
    r.root.children.forEach((n, i) => treeEl.appendChild(buildNode(n, 0, i === 0)));
    buildHex(pkt.data);
    $('hex-meta').textContent = pkt.capLen + ' bytes';
    $('st-field').textContent = '';
  }

  const has0 = (n) => n.children.length > 0;

  /* The tree's words come from i18n.js when the interface is Arabic: layer names, the frame line,
     the units and the field labels. Anything it does not know stays as the dissector wrote it. */
  /* An address or a hex run after an Arabic label is a left-to-right island: without an isolate
     the bidi algorithm reorders it, so 2001:db8:1::/64 comes out as db8:1::/64:2001. */
  function isolateValue(v) {
    try {
      if (uiLang() !== 'ar' || !v) return v;
      if (v.charCodeAt(0) === 0x2068) return v;
      return '\u2068' + v + '\u2069';
    } catch (e) { return v; }
  }

  function treeValue(s) {
    try {
      const I = window.TabSharkI18n;
      const t = I && I.treeValue ? I.treeValue(s) : null;
      if (t) return t;
      const P = window.TabSharkTreeAr;
      const u = P && P.value ? P.value(s) : null;
      return u || s;
    } catch (e) { return s; }
  }

  function treeLabel(s) {
    try {
      const I = window.TabSharkI18n;
      const t = I && I.treeLabel ? I.treeLabel(s) : null;
      if (t) return t;
      const P = window.TabSharkTreeAr;
      const u = P && P.label ? P.label(s) : null;
      return u || s;
    } catch (e) { return s; }
  }

  function buildNode(n, depth, collapsed) {
    const wrap = document.createElement('div');
    wrap.className = 'tnode' + (depth === 0 ? ' layer' : '') + (n.bit ? ' bit' : '') + (depth === 0 && !collapsed ? ' open' : '');
    const row = document.createElement('div');
    row.className = 'trow' + (n.err ? ' err' : '');
    row.style.paddingInlineStart = depth * 16 + 4 + 'px';
    row.setAttribute('role', 'treeitem');
    /* a treeitem that can open says whether it is open, and reads as its label and value */
    if (has0(n)) row.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    const lbl = treeLabel(n.label);
    row.setAttribute('aria-label', lbl + (n.value ? ': ' + n.value : ''));
    const has = n.children.length > 0;
    const val = treeValue(n.value);
    row.innerHTML = '<span class="tw' + (has ? ' has' : '') + '">' + (has ? icon('right') : '') + '</span><span class="tl">' + esc(lbl) + '</span>' +
      (val ? '<span class="tv">' + esc(isolateValue(val)) + '</span>' : '');
    wrap.appendChild(row);
    row._n = n;
    state.nodeEls.set(n, { wrap, row });
    if (has) {
      const kids = document.createElement('div'), inner = document.createElement('div');
      kids.className = 'tkids';
      n.children.forEach((c) => inner.appendChild(buildNode(c, depth + 1, true)));
      kids.appendChild(inner);
      wrap.appendChild(kids);
    }
    return wrap;
  }

  treeEl.addEventListener('click', (e) => {
    const row = e.target.closest('.trow');
    if (!row) return;
    const wrap = row.parentElement;
    if (e.target.closest('.tw.has')) {
      wrap.classList.toggle('open');
      const tr = wrap.querySelector('.trow');
      if (tr) tr.setAttribute('aria-expanded', wrap.classList.contains('open') ? 'true' : 'false');
      return;
    }
    selectNode(row._n, false);
  });
  treeEl.addEventListener('dblclick', (e) => {
    const row = e.target.closest('.trow');
    if (row && row._n.children.length) row.parentElement.classList.toggle('open');
  });
  treeEl.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.trow');
    if (row) setRange('hv', row._n.start, row._n.end);
  });
  treeEl.addEventListener('mouseleave', () => setRange('hv', 0, 0));
  treeEl.addEventListener('keydown', (e) => {
    const n = state.selNode;
    if (!n) return;
    const els = state.nodeEls.get(n);
    if (e.key === 'ArrowRight' && n.children.length) { els.wrap.classList.add('open'); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { els.wrap.classList.remove('open'); e.preventDefault(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const rows = Array.from(treeEl.querySelectorAll('.trow')).filter((r) => r.offsetParent !== null && r.getClientRects().length && r.getBoundingClientRect().height > 0);
      const i = rows.indexOf(els.row), t = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (t) { selectNode(t._n, false); e.preventDefault(); }
    }
  });
  $('tree-expand').addEventListener('click', () => treeEl.querySelectorAll('.tnode').forEach((w) => { if (w.querySelector(':scope > .tkids')) w.classList.add('open'); }));
  $('tree-collapse').addEventListener('click', () => treeEl.querySelectorAll('.tnode').forEach((w) => w.classList.remove('open')));

  function selectNode(n, fromHex) {
    if (state.selNode) { const o = state.nodeEls.get(state.selNode); if (o) o.row.classList.remove('sel'); }
    state.selNode = n;
    const els = state.nodeEls.get(n);
    if (els) {
      els.row.classList.add('sel');
      for (let p = n.parent; p; p = p.parent) { const pe = state.nodeEls.get(p); if (pe) pe.wrap.classList.add('open'); }
      if (fromHex) els.row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    setRange('sel', n.start, n.end);
    const len = n.end - n.start;
    $('st-field').textContent = n.label.replace(/\s+/g, ' ').slice(0, 90) + (len > 0 ? '  |  ' + len + (len === 1 ? ' byte' : ' bytes') + '  |  offset ' + n.start + (len > 1 ? '-' + (n.end - 1) : '') : '');
    if (len > 0 && state.hexEls[n.start]) state.hexEls[n.start].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* =========================== hex and ASCII viewer ======================= */
  function buildHex(d) {
    let h = '';
    for (let off = 0; off < d.length; off += 16) {
      let hx = '', as = '';
      for (let i = 0; i < 16; i++) {
        const k = off + i;
        if (k < d.length) {
          const c = d[k];
          hx += '<span class="hb" data-i="' + k + '">' + hx2(c) + '</span>';
          as += '<span class="ab" data-i="' + k + '">' + (c >= 32 && c < 127 ? esc(String.fromCharCode(c)) : '.') + '</span>';
        } else hx += '<span class="hb">&nbsp;&nbsp;</span>';
      }
      h += '<div class="hrow"><span class="off">' + off.toString(16).padStart(4, '0') + '</span><span class="hx">' + hx + '</span><span class="asc">' + as + '</span></div>';
    }
    hexEl.innerHTML = h;
    state.hexEls = new Array(d.length); state.ascEls = new Array(d.length);
    hexEl.querySelectorAll('.hb[data-i]').forEach((e) => { state.hexEls[+e.dataset.i] = e; });
    hexEl.querySelectorAll('.ab').forEach((e) => { state.ascEls[+e.dataset.i] = e; });
    state.range = { sel: null, hv: null };
  }

  function setRange(kind, s, e) {
    const old = state.range[kind];
    if (old) for (let i = old[0]; i < old[1]; i++) { if (state.hexEls[i]) { state.hexEls[i].classList.remove(kind); state.ascEls[i].classList.remove(kind); } }
    if (e > s) {
      if (kind === 'sel') void hexEl.offsetWidth; /* restart the glow animation */
      for (let i = s; i < e && i < state.hexEls.length; i++) { state.hexEls[i].classList.add(kind); state.ascEls[i].classList.add(kind); }
      state.range[kind] = [s, Math.min(e, state.hexEls.length)];
    } else state.range[kind] = null;
  }

  function deepest(n, i, skipFirst) {
    for (let k = skipFirst ? 1 : 0; k < n.children.length; k++) {
      const c = n.children[k];
      if (c.bit || c.end <= c.start) continue;
      if (c.start <= i && i < c.end) return deepest(c, i, false) || c;
    }
    return null;
  }
  const byteOf = (e) => { const t = e.target.closest('[data-i]'); return t ? +t.dataset.i : -1; };

  hexEl.addEventListener('click', (e) => {
    const i = byteOf(e);
    if (i < 0 || !state.tree) return;
    const n = deepest(state.tree, i, true);
    if (n) selectNode(n, true);
  });
  hexEl.addEventListener('mouseover', (e) => {
    const i = byteOf(e);
    if (i < 0 || !state.tree) return;
    const n = deepest(state.tree, i, true);
    if (n) setRange('hv', n.start, n.end);
    $('st-field').textContent = 'Offset 0x' + i.toString(16).padStart(4, '0') + ' (' + i + ')' + (n ? '  |  ' + n.label.replace(/\s+/g, ' ').slice(0, 70) : '');
  });
  hexEl.addEventListener('mouseleave', () => {
    setRange('hv', 0, 0);
    const n = state.selNode;
    $('st-field').textContent = n ? n.label.replace(/\s+/g, ' ').slice(0, 90) : '';
  });

  /* ================================= find ================================= */
  function payloadText(p) {
    if (!p._a) { let s = ''; const d = p.data; for (let i = 0; i < d.length; i++) s += d[i] >= 32 && d[i] < 127 ? String.fromCharCode(d[i]) : '.'; p._a = s.toLowerCase(); }
    return p._a;
  }
  function runFind(jump) {
    const q = $('find').value.trim().toLowerCase();
    state.matches = []; state.matchSet = new Set(); state.matchPos = -1;
    if (q) {
      state.view.forEach((idx, vi) => {
        const p = state.packets[idx];
        if (haystack(p).includes(q) || payloadText(p).includes(q)) { state.matches.push(vi); state.matchSet.add(idx); }
      });
    }
    $('find-count').textContent = q ? (state.matches.length ? '0 / ' + state.matches.length : 'No matches') : '';
    if (jump && state.matches.length) stepFind(1);
    else renderRows();
  }
  function stepFind(dir) {
    const m = state.matches;
    if (!m.length) return;
    const cur = selectedViewIndex();
    let pos;
    if (state.matchPos < 0) pos = dir > 0 ? m.findIndex((v) => v >= cur) : m.length - 1 - m.slice().reverse().findIndex((v) => v <= cur);
    else pos = state.matchPos + dir;
    if (pos < 0 || pos >= m.length || (state.matchPos < 0 && pos === -1)) pos = (pos + m.length) % m.length;
    state.matchPos = pos;
    $('find-count').textContent = (pos + 1) + ' / ' + m.length;
    selectView(m[pos]);
  }
  $('find').addEventListener('input', () => runFind(true));
  $('find').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') { e.target.value = ''; runFind(false); e.target.blur(); }
  });
  $('find-next').addEventListener('click', () => stepFind(1));
  $('find-prev').addEventListener('click', () => stepFind(-1));

  /* ============================== splitters =============================== */
  function dragSplit(el, move) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('drag');
      const mv = (ev) => move(ev.clientX, ev.clientY);
      const up = () => { el.classList.remove('drag'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
    });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const root = document.documentElement;
  const moveH = (x, y) => { const r = $('workspace').getBoundingClientRect(); root.style.setProperty('--list-h', clamp(y - r.top, 110, r.height - 150) + 'px'); };
  const moveV = (x, y) => {
    const r = $('lower').getBoundingClientRect();
    if (getComputedStyle($('lower')).flexDirection === 'column') root.style.setProperty('--tree-w', clamp(y - r.top, 80, r.height - 80) + 'px');
    else root.style.setProperty('--tree-w', clamp(x - r.left, 240, r.width - 240) + 'px');
  };
  dragSplit($('split-h'), moveH);
  dragSplit($('split-v'), moveV);
  [['split-h', 'h'], ['split-v', 'v']].forEach(([id, k]) => $(id).addEventListener('keydown', (e) => {
    const step = { ArrowUp: -24, ArrowLeft: -24, ArrowDown: 24, ArrowRight: 24 }[e.key];
    if (!step) return;
    e.preventDefault();
    const r = $(id).getBoundingClientRect();
    if (k === 'h') moveH(0, r.top + step); else moveV(r.left + step, r.top + step);
  }));

  /* ============================= onboarding =============================== */
  const STEPS = [
    { ic: 'shield', tab: 'Open', title: 'Drag and drop, 100% private',
      text: 'Drop a .pcap or .pcapng file anywhere on this page. TabShark reads it with your browser and parses every byte locally. There is no upload and no server: the file stays on this device. You sign in only to sync your saved filters and language.',
      demo: '<button class="btn primary" data-act="open">' + icon('upload') + '<span>Open capture</span></button><button class="btn" data-act="sample">' + icon('zap') + '<span>Load Sample Capture</span></button><span class="note">The sample holds ARP, DNS, a TCP handshake, HTTP, UDP, ICMP, TLS and a TCP reset.</span>' },
    { ic: 'filter', tab: 'Filter', title: 'Filter packets',
      text: 'Type in the filter bar, or tap a chip. Combine terms with && and ||, negate with !, compare with ==, !=, > and <. Plain words search the packet list. Try one:',
      demo: ['tcp', 'dns', 'tcp.port == 80', 'ip.addr == 93.184.216.34 && http', 'error', 'frame.len > 200'].map((f) => '<button class="btn" data-act="filter" data-f="' + esc(f) + '">' + esc(f) + '</button>').join('') + '<span class="note">Each button loads the sample capture if needed and applies the filter.</span>' },
    { ic: 'layers', tab: 'Inspect', title: 'Inspect protocol layers',
      text: 'Select a packet in the list. The protocol tree shows every layer from Ethernet up to the application, with each field decoded. Use the arrows to expand a layer, or Expand all.',
      demo: '<button class="btn" data-act="show-syn">Show a TCP SYN packet</button><button class="btn" data-act="show-dns">Show a DNS response</button><button class="btn" data-act="show-tls">Show a TLS Client Hello</button>' },
    { ic: 'code', tab: 'Bytes', title: 'Cross-highlight hex bytes',
      text: 'Click any layer or field in the tree and its exact bytes light up in the hex and ASCII view. It works both ways: click a byte and the tree jumps to the field that owns it.',
      demo: '<button class="btn" data-act="hl-flags">Highlight the TCP flags</button><button class="btn" data-act="hl-ip">Highlight an IPv4 address</button><button class="btn" data-act="hl-sni">Highlight the TLS server name</button>' }
  ];
  let step = 0;
  (function buildSteps() {
    $('steps-nav').innerHTML = STEPS.map((s, i) => '<button type="button" role="tab" data-s="' + i + '">' + icon(s.ic) + '<span>' + s.tab + '</span></button>').join('');
    $('steps').innerHTML = STEPS.map((s) => '<div class="step"><h3>' + s.title + '</h3><p>' + s.text + '</p><div class="demo">' + s.demo + '</div></div>').join('');
  })();
  function showStep(i) {
    step = clamp(i, 0, STEPS.length - 1);
    document.querySelectorAll('#steps-nav button').forEach((b, k) => { b.classList.toggle('on', k === step); b.setAttribute('aria-selected', k === step); });
    document.querySelectorAll('.step').forEach((s, k) => s.classList.toggle('on', k === step));
    $('step-prev').disabled = step === 0;
    $('step-prev').style.visibility = step === 0 ? 'hidden' : 'visible';
    const last = step === STEPS.length - 1;
    $('step-next').querySelector('span').textContent = last ? 'Done' : 'Next';
  }
  function openModal() { showStep(0); $('modal').hidden = false; $('step-next').focus(); }
  function closeModal() { $('modal').hidden = true; }
  $('btn-help').addEventListener('click', openModal);
  $('modal').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
  $('steps-nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showStep(+b.dataset.s); });
  $('step-prev').addEventListener('click', () => showStep(step - 1));
  $('step-next').addEventListener('click', () => (step === STEPS.length - 1 ? closeModal() : showStep(step + 1)));

  function findNode(n, test) {
    for (const c of n.children) { if (test(c)) return c; const r = findNode(c, test); if (r) return r; }
    return null;
  }
  async function ensureSample() {
    if (!state.cap || state.cap.packets.length !== 27 || !/sample/i.test(state.name)) await requireAccount(loadSample, { sample: true });
    if (!state.cap) return false;
    if (state.filterText) setFilter('');
    return true;
  }
  function gotoPacket(no) {
    const vi = state.view.findIndex((i) => state.packets[i].no === no);
    if (vi >= 0) selectView(vi);
  }
  function gotoNode(no, test) {
    gotoPacket(no);
    const n = state.tree && findNode(state.tree, test);
    if (n) selectNode(n, true);
  }
  $('steps').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'open') { closeModal(); $('file').click(); return; }
    if (a === 'sample') { closeModal(); requireAccount(loadSample, { sample: true }); return; }
    closeModal();
    if (a === 'filter') { if (!(await ensureSample())) return; setFilter(b.dataset.f); $('filter').focus(); return; }
    if (!(await ensureSample())) return;
    if (a === 'show-syn') gotoNode(5, (n) => /^Transmission/.test(n.label));
    else if (a === 'show-dns') gotoNode(4, (n) => /^Domain Name/.test(n.label));
    else if (a === 'show-tls') gotoNode(25, (n) => /Record Layer/.test(n.label));
    else if (a === 'hl-flags') gotoNode(5, (n) => n.label === 'Flags' && n.parent && /^Transmission/.test(n.parent.label));
    else if (a === 'hl-ip') gotoNode(5, (n) => n.label === 'Source Address');
    else if (a === 'hl-sni') gotoNode(25, (n) => n.label === 'Server Name');
  });

  /* ============================ wiring and events ========================= */
  $('btn-open').addEventListener('click', () => $('file').click());
  $('empty-open').addEventListener('click', (e) => { e.stopPropagation(); $('file').click(); });
  $('btn-sample').addEventListener('click', () => requireAccount(loadSample, { sample: true }));
  $('empty-sample').addEventListener('click', (e) => { e.stopPropagation(); requireAccount(loadSample, { sample: true }); });
  $('btn-clear').addEventListener('click', closeCapture);
  $('file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) requireAccount(() => loadFile(f), { file: f }); });
  $('drop-target').addEventListener('click', () => $('file').click());
  $('drop-target').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });

  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; $('dropveil').hidden = false; $('drop-target').classList.add('over'); });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; $('dropveil').hidden = true; $('drop-target').classList.remove('over'); } });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0;
    $('dropveil').hidden = true; $('drop-target').classList.remove('over');
    const dropped = e.dataTransfer.files[0];
    if (dropped) requireAccount(() => loadFile(dropped), { file: dropped });
  });

  /* Every shortcut the app offers, in one table: the guide is drawn from it and the tests press each key
     in it, so the help cannot drift away from what the keys actually do. */
  const SHORTCUTS = [
    { keys: ['/', 'f'], key: 'f', where: 'filter', label: 'Filter box' },
    { keys: ['l'], key: 'l', where: 'list', label: 'Packet list' },
    { keys: ['d'], key: 'd', where: 'tree', label: 'Detail pane' },
    { keys: ['↑', '↓'], key: 'ArrowDown', where: 'list', label: 'Move through the packets' },
    { keys: ['PgUp', 'PgDn', 'Home', 'End'], key: 'Home', where: 'list', label: 'Jump through the list' },
    { keys: ['?'], key: '?', where: 'guide', label: 'This guide' },
    { keys: ['Esc'], key: 'Escape', where: 'guide', label: 'Close this guide' }
  ];
  function shortcutTarget(where) {
    if (where === 'filter') return $('filter');
    if (where === 'list') return $('plist');
    if (where === 'tree') return $('tree');
    return null;
  }
  function goShortcut(where) {
    const el = shortcutTarget(where);
    if (!el || !state.cap) {
      toast('Open a capture first. The filter bar, the packet list and the detail pane appear once a capture is loaded.', true);
      return false;
    }
    try { el.focus({ preventScroll: false }); } catch (e) { /* none */ }
    if (where === 'filter') { try { el.select(); } catch (e) { /* none */ } }
    return true;
  }
  function shortcutGuide() {
    const m = $('modal'); if (!m) return;
    let box = $('shortcut-list');
    if (!box) {
      box = document.createElement('div');
      box.id = 'shortcut-list';
      box.className = 'xnote';
      box.style.cssText = 'margin:14px auto 0;max-width:640px;text-align:left';
      box.innerHTML = '<h3 style="margin:0 0 6px">Keyboard shortcuts</h3><ul style="margin:0;padding-inline-start:18px">' +
        /* the label sits in its own element so the Arabic pass sees exactly the word it has a translation for */
        SHORTCUTS.map((x) => '<li><b dir="ltr">' + x.keys.join('</b> or <b dir="ltr">') + '</b> — <span>' + x.label + '</span></li>').join('') +
        '</ul>';
      (m.querySelector('.dialog') || m).appendChild(box);
    }
  }
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (e.key === 'Escape' && !$('modal').hidden) { closeModal(); return; }
    if (tag === 'input' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/' && state.cap) { e.preventDefault(); $('filter').focus(); $('filter').select(); return; }
    if (e.key === 'f') { e.preventDefault(); goShortcut('filter'); return; }
    if (e.key === 'l') { e.preventDefault(); goShortcut('list'); return; }
    if (e.key === 'd') { e.preventDefault(); goShortcut('tree'); return; }
    if (e.key === '?' ) { openModal(); shortcutGuide(); }
  });

  /* cancelParse stops a parse at its next chunk: the workspace is left exactly as it was, and nothing
     half-parsed is ever shown as if it were a capture. */
  window.TabSharkApp = { requireAccount: requireAccount, signedIn: signedIn, loadBuffer: loadBuffer, loadSample: loadSample, closeCapture: closeCapture, cancelParse: function () { parseSeq++; }, shortcuts: SHORTCUTS };
  showStep(0);
  renderChips();
})();
