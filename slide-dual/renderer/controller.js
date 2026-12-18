pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/build/pdf.worker.min.js';
const $ = (id) => document.getElementById(id);
const grid = $('grid');
let doc = null, thumbs = [], cur = 0, blank = false, token = 0;

// ───── 덱 로드 & 썸네일 ─────
async function loadDeck(d) {
  if (!d || !d.pdf) return;
  const my = ++token;
  doc = await pdfjsLib.getDocument({ data: new Uint8Array(d.pdf) }).promise;
  if (my !== token) return;
  $('title').textContent = `${d.name} · ${doc.numPages}장`;
  grid.innerHTML = ''; thumbs = [];
  const first = await doc.getPage(1);
  const v = first.getViewport({ scale: 1 });
  grid.style.setProperty('--ratio', `${v.width} / ${v.height}`);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); renderThumb(e.target, my); }
  }, { root: grid, rootMargin: '600px' });

  for (let i = 0; i < doc.numPages; i++) {
    const t = document.createElement('div');
    t.className = 'thumb'; t.dataset.i = i;
    t.innerHTML = `<canvas></canvas><span class="n">${i + 1}</span>`;
    t.onclick = () => api.goto(i);   // ★ 클릭 → 확장 모니터에 즉시 표시
    grid.appendChild(t); thumbs.push(t); io.observe(t);
  }
  setCurrent(d.index, d.blank);
}

async function renderThumb(el, my) {
  if (my !== token) return;
  const page = await doc.getPage(+el.dataset.i + 1);
  const cv = el.querySelector('canvas');
  const base = page.getViewport({ scale: 1 });
  const scale = (480 * Math.min(devicePixelRatio, 2)) / base.width;
  const vp = page.getViewport({ scale });
  cv.width = vp.width; cv.height = vp.height;
  await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
}

function setCurrent(i, b) {
  cur = i; blank = b;
  thumbs.forEach((t, k) => t.classList.toggle('cur', k === i && !b));
  thumbs[i]?.scrollIntoView({ block: 'nearest' });
  $('blank').classList.toggle('on', b);
}

// ───── 이벤트 ─────
api.onDeck(loadDeck);
api.onSlide(({ index, blank }) => setCurrent(index, blank));
api.onStatus((s) => ($('status').textContent = s));
api.onNav((c) => nav(c));

function nav(c) {
  if (!doc) return;
  const n = doc.numPages;
  if (c === 'next') api.goto(Math.min(cur + 1, n - 1));
  else if (c === 'prev') api.goto(Math.max(cur - 1, 0));
  else if (c === 'first') api.goto(0);
  else if (c === 'last') api.goto(n - 1);
  else if (c === 'blank') api.blank();
}
const keys = { ArrowRight:'next', ArrowDown:'next', PageDown:'next', ' ':'next', ArrowLeft:'prev', ArrowUp:'prev', PageUp:'prev', Home:'first', End:'last', b:'blank', B:'blank', '.':'blank' };
addEventListener('keydown', (e) => { if (keys[e.key] && e.target.tagName !== 'SELECT') { e.preventDefault(); nav(keys[e.key]); } });

$('open').onclick = () => api.openDialog();
$('proj').onclick = () => api.projToggle();
$('blank').onclick = () => api.blank();
$('disp').onchange = (e) => api.projDisplay(+e.target.value);
$('zoom').oninput = (e) => document.documentElement.style.setProperty('--w', e.target.value + 'px');

api.onProj(({ open, displays, selected, single }) => {
  $('proj').classList.toggle('on', open);
  $('proj').textContent = open ? '🖥 확장 모니터 끄기' : (single ? '🖥 미리보기 창 열기 (모니터 1개)' : '🖥 확장 모니터 켜기');
  const sel = $('disp');
  sel.innerHTML = displays.map((d) => `<option value="${d.id}">${d.label}</option>`).join('');
  if (selected != null) sel.value = selected;
});
api.projQuery();

// ───── 드래그 앤 드롭 ─────
addEventListener('dragover', (e) => { e.preventDefault(); $('drop').style.display = 'flex'; });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').style.display = 'none'; });
addEventListener('drop', (e) => {
  e.preventDefault(); $('drop').style.display = 'none';
  const f = e.dataTransfer.files[0]; if (f) api.loadPath(api.pathOf(f));
});
api.getDeck().then(loadDeck);
