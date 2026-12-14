pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/build/pdf.worker.min.js';
const cv = document.getElementById('cv');
let doc = null, index = 0, blank = false, seq = 0;

async function draw() {
  const my = ++seq;
  if (!doc || blank) { cv.style.visibility = 'hidden'; return; }
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const dpr = devicePixelRatio || 1;
  const fit = Math.min(innerWidth / base.width, innerHeight / base.height);   // 화면에 꽉 차게(비율 유지)
  const vp = page.getViewport({ scale: fit * dpr });
  const off = document.createElement('canvas');                                // 깜박임 방지: 오프스크린에 그린 뒤 교체
  off.width = vp.width; off.height = vp.height;
  await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
  if (my !== seq) return;
  cv.width = off.width; cv.height = off.height;
  cv.style.width = vp.width / dpr + 'px'; cv.style.height = vp.height / dpr + 'px';
  cv.getContext('2d').drawImage(off, 0, 0);
  cv.style.visibility = 'visible';
}

async function loadDeck(d) {
  if (!d || !d.pdf) return;
  doc = await pdfjsLib.getDocument({ data: new Uint8Array(d.pdf) }).promise;
  index = d.index; blank = d.blank; draw();
}
api.onDeck(loadDeck);
api.onSlide((s) => { index = s.index; blank = s.blank; draw(); });
api.getDeck().then(loadDeck);
addEventListener('resize', draw);

const keys = { ArrowRight:'next', ArrowDown:'next', PageDown:'next', ' ':'next', ArrowLeft:'prev', ArrowUp:'prev', PageUp:'prev', Home:'first', End:'last', b:'blank', B:'blank', '.':'blank' };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return api.projToggle();
  if (keys[e.key]) { e.preventDefault(); api.nav(keys[e.key]); }
});
addEventListener('click', () => api.nav('next'));
