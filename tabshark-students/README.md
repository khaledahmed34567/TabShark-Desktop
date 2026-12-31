# TabShark Students

The Windows app for students. It signs in with the ordinary TabShark account and opens once the student form is approved.

- `src/`: the app's own pages (home, practice, library, Layth, study desk, community, notes, profile, support), served on `app://students`.
- `src/engine/`: the analyzer, copied from `../tabshark-desktop/src` by `npm run engine`. It is not in git: change the desktop app, not the copy.
- `engine-extra/`: one stylesheet and one script added to that copy.
- `src/js/desk.js`: the study desk, ten tools that are only here; its sums are in `desk-core.js`, with tests in `tests/desk.test.js`.
- `site-window.js`: the site's pages in a window of the app; `tabshark-students://page/<site or subdomain>/<path>` opens one. The same file is in the desktop app.
- The training files page shows only while the server says they are open (`training` in `/v1/student/status`).

`npm install`, then `npm start`. `npm test` runs the checks. `students.yml` builds the installer and the Store package, and publishes them under the release tag `students`.
