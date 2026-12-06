/* Shared screenshot lightbox for the portal tours (added 2026-12-02).
 * Clicking a screenshot opens it in an overlay instead of navigating to the bare PNG.
 * Close: the X button, a click on the image or the background, or Esc. Left/Right keys step
 * through the page's screenshots. Ctrl/Cmd/Shift/middle-click still open the image normally.
 * Included by every portal-tour hub page: <script src="../../../_hub/lightbox.js" defer></script>
 */
(() => {
  const SEL = 'figure a[href$=".png"], figure a[href$=".jpg"], figure a[href$=".jpeg"], figure a[href$=".webp"]';
  const css = `
#lb{position:fixed;inset:0;z-index:1000;display:none;flex-direction:column;align-items:center;justify-content:center;
  background:rgba(10,16,20,.88);padding:56px 16px 16px;cursor:zoom-out}
#lb.open{display:flex}
#lb img{max-width:min(96vw,1600px);max-height:calc(100vh - 120px);object-fit:contain;border-radius:8px;
  box-shadow:0 10px 40px rgba(0,0,0,.5);background:#fff}
#lb .cap{color:#e8eef0;font:500 14px/1.4 system-ui,sans-serif;margin-top:10px;max-width:90ch;text-align:center}
#lb .x{position:fixed;top:12px;right:14px;width:40px;height:40px;border:0;border-radius:999px;background:#fff;
  color:#18232b;font:600 22px/40px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.35)}
#lb .x:focus-visible{outline:3px solid #7fd3d3;outline-offset:2px}
#lb .n{position:fixed;top:20px;left:16px;color:#c9d4d8;font:500 13px system-ui,sans-serif}`;
  let box, img, cap, num, links = [], idx = -1, lastFocus = null;

  function build() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'lb';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Screenshot');
    box.innerHTML = '<button class="x" type="button" aria-label="Close">&#10005;</button><span class="n"></span><img alt=""><div class="cap"></div>';
    img = box.querySelector('img'); cap = box.querySelector('.cap'); num = box.querySelector('.n');
    box.addEventListener('click', close);            // background, image and X all close
    document.body.appendChild(box);
  }
  function show(i) {
    idx = (i + links.length) % links.length;
    const a = links[idx], im = a.querySelector('img'), fc = a.closest('figure')?.querySelector('figcaption');
    img.src = a.getAttribute('href'); img.alt = im?.alt || '';
    cap.textContent = fc ? fc.textContent : (im?.alt || '');
    num.textContent = links.length > 1 ? `${idx + 1} / ${links.length}  ·  ← → to browse, Esc to close` : 'Esc to close';
  }
  function open(a) {
    if (!box) build();
    links = [...document.querySelectorAll(SEL)];
    lastFocus = document.activeElement;
    show(links.indexOf(a));
    box.classList.add('open'); document.documentElement.style.overflow = 'hidden';
    box.querySelector('.x').focus();
  }
  function close() {
    if (!box || !box.classList.contains('open')) return;
    box.classList.remove('open'); document.documentElement.style.overflow = ''; img.removeAttribute('src');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest(SEL);
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); open(a);
  });
  document.addEventListener('keydown', e => {
    if (!box || !box.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
    else if (e.key === 'Tab') { e.preventDefault(); box.querySelector('.x').focus(); }
  });
})();
