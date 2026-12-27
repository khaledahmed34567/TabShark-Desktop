'use strict';
/* A picture of the screen for the reviewer, while a training file is being solved. The exam window is kept out of
   screenshots, so that is lifted for the moment it takes. Where the system would ask each time (Wayland) or has not
   allowed it (macOS), the picture is of the app's own window. */
module.exports = function examShot({ desktopCapturer, screen, systemPreferences }) {
  const wayland = process.platform === 'linux' && (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY);
  const small = (img) => {
    if (!img || img.isEmpty()) return '';
    const s = img.getSize(), pic = s.width > 1280 ? img.resize({ width: 1280 }) : img;
    for (const q of [65, 50, 35, 20]) { const t = 'data:image/jpeg;base64,' + pic.toJPEG(q).toString('base64'); if (t.length <= 350000) return t; }
    return '';
  };
  let busy = false;
  return async function shot(win, on) {
    if (!win || win.isDestroyed() || !on || busy) return '';
    busy = true;
    try {
      const barred = wayland || (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') !== 'granted');
      if (!barred) {
        const d = screen.getDisplayMatching(win.getBounds()), k = Math.min(1, 1280 / d.size.width);
        win.setContentProtection(false);
        try {
          await new Promise((ok) => setTimeout(ok, 120));
          const list = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) } });
          const s = small((list.find((x) => x.display_id === String(d.id)) || list[0] || {}).thumbnail);
          if (s) return s;
        } finally { if (!win.isDestroyed()) win.setContentProtection(true); }
      }
      return small(await win.webContents.capturePage());
    } catch (e) { return ''; } finally { busy = false; }
  };
};
