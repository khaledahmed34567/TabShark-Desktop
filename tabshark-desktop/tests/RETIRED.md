# Retired tests

Two toolbox entries that the suite used to test no longer exist as their own tools in the live
bundle (the code the app now ships), so their test files were retired rather than left asserting
a tool that is not there.

- **fragments** (was `tests/fragments-tool.test.js`): no tool registers with id `fragments` any
  more, and none of the 304 registered tool ids is fragment-related. Fragment handling did not
  disappear: the dissector still decodes IPv4 and IPv6 fragments per packet and labels each piece
  in the packet list ("Fragmented IP protocol ... off=... ID=..." and "Fragmented IPv6 protocol"),
  which is where that behaviour now lives (src/app.js).
- **dup** (asserted inside `tests/dedupe-tool.test.js`): no tool registers with id `dup` any more.
  The behaviour it protected, one entry per tool title in the toolbox, now lives in
  `src/pack-dedupe.js`, which removes a repeated title at registration time.
