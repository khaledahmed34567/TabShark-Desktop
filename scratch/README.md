# scratch

One-off scripts kept as they were written. They are not part of the app, nothing in the app imports or requires them, and the build and the tests do not touch this folder.

Most of them were written to poke at one thing and answer one question, then left alone. They are here because they were worth keeping, not because they are a tool.

| Script | What it was for |
| --- | --- |
| `amkind.py`, `amkind2.py` | Pulling one function out of a built bundle to read it |
| `ctx.py`, `ctx2.py`, `ctx3.py` | Dumping the surrounding code of a name in a bundle |
| `hc2.py`, `hc3.py`, `hc4.py` | Reading a hash or a count out of a file |
| `holes.py` | Looking for gaps in a list of entries |
| `htmlcontent.py` | Reading a page's content as text |
| `mailprobe.py` | Checking what the mail path answers |
| `patch-worker.py` | Patching one worker file by hand |

Run one with `python3 <script>` if you need it. They read local files by path and are not wired to anything else.
