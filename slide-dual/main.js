const { app, BrowserWindow, ipcMain, dialog, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ICON = path.join(__dirname, 'build', 'icon.png');
const { execFile } = require('child_process');

// ───────── 상태 ─────────
const state = { pdf: null, name: '', index: 0, blank: false, displayId: null };
let win = null;   // 컨트롤 창 (내 모니터: 썸네일 격자)
let proj = null;  // 프로젝터 창 (확장 모니터: 선택한 슬라이드)

// ───────── PPT → PDF 변환 ─────────
function findSoffice() {
  const candidates = process.platform === 'win32'
    ? ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe']
    : process.platform === 'darwin'
      ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
      : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/opt/libreoffice/program/soffice'];
  return candidates.find((p) => fs.existsSync(p)) || 'soffice';
}

function run(cmd, args, timeout = 180000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) =>
      err ? reject(new Error((stderr || err.message).toString().slice(0, 400))) : resolve(stdout));
  });
}

async function viaPowerPoint(input, outPdf) {
  const ps = path.join(os.tmpdir(), 'slidedual-export.ps1');
  fs.writeFileSync(ps, [
    'param([string]$in,[string]$out)',
    '$app = New-Object -ComObject PowerPoint.Application',
    'try {',
    '  $pres = $app.Presentations.Open($in, -1, 0, 0)', // ReadOnly, 제목없음 X, 창 없이
    '  $pres.SaveAs($out, 32)',                          // ppSaveAsPDF
    '  $pres.Close()',
    '} finally { $app.Quit() }',
  ].join('\r\n'));
  await run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps, input, outPdf]);
}

async function viaLibreOffice(input, outDir) {
  const profile = 'file://' + path.join(os.tmpdir(), 'slidedual-lo-profile').replace(/\\/g, '/');
  await run(findSoffice(), [`-env:UserInstallation=${profile}`, '--headless', '--convert-to', 'pdf', '--outdir', outDir, input]);
}

async function toPdf(input) {
  if (input.toLowerCase().endsWith('.pdf')) return input;
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slidedual-'));
  const outPdf = path.join(outDir, path.basename(input).replace(/\.[^.]+$/, '') + '.pdf');
  if (process.platform === 'win32') {
    try { await viaPowerPoint(input, outPdf); if (fs.existsSync(outPdf)) return outPdf; } catch (e) { /* LibreOffice 로 폴백 */ }
  }
  try { await viaLibreOffice(input, outDir); } catch (e) {
    throw new Error('PPT를 변환하지 못했습니다. PowerPoint(Windows) 또는 LibreOffice가 설치되어 있어야 합니다.\n' + e.message);
  }
  if (!fs.existsSync(outPdf)) throw new Error('변환 결과 PDF를 찾지 못했습니다.');
  return outPdf;
}

async function loadFile(file) {
  win.webContents.send('status', `변환 중… ${path.basename(file)}`);
  try {
    const pdfPath = await toPdf(file);
    state.pdf = fs.readFileSync(pdfPath);
    state.name = path.basename(file);
    state.index = 0;
    state.blank = false;
    for (const w of [win, proj]) w && !w.isDestroyed() && w.webContents.send('deck', deckPayload());
    win.webContents.send('status', '');
  } catch (e) {
    win.webContents.send('status', '');
    dialog.showErrorBox('열기 실패', e.message);
  }
}

const deckPayload = () => ({ pdf: state.pdf, name: state.name, index: state.index, blank: state.blank });

// ───────── 모니터 / 창 ─────────
function displayList() {
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `모니터 ${i + 1} (${d.bounds.width}×${d.bounds.height})${d.id === primary ? ' · 주 모니터' : ''}`,
  }));
}

// 컨트롤 창이 있는 모니터가 아닌 "다른" 모니터를 기본 목표로 선택
function targetDisplay() {
  const all = screen.getAllDisplays();
  if (state.displayId != null) {
    const d = all.find((x) => x.id === state.displayId);
    if (d) return d;
  }
  const here = screen.getDisplayMatching(win.getBounds());
  return all.find((d) => d.id !== here.id) || null; // null = 모니터 1개뿐
}

function notifyProjector() {
  win && !win.isDestroyed() && win.webContents.send('proj-status', {
    open: !!proj && !proj.isDestroyed(),
    displays: displayList(),
    selected: (targetDisplay() || {}).id ?? null,
    single: screen.getAllDisplays().length === 1,
  });
}

function openProjector() {
  if (proj && !proj.isDestroyed()) { proj.focus(); return; }
  const d = targetDisplay();
  const b = d ? d.bounds : { x: 80, y: 80, width: 960, height: 540 };
  proj = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    icon: ICON, frame: !d, backgroundColor: '#000000', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  proj.loadFile(path.join(__dirname, 'renderer', 'projector.html'));
  proj.once('ready-to-show', () => { proj.show(); if (d) proj.setFullScreen(true); });
  proj.on('closed', () => { proj = null; notifyProjector(); });
  notifyProjector();
}

function closeProjector() { if (proj && !proj.isDestroyed()) proj.close(); }

function moveProjector() {
  if (!proj || proj.isDestroyed()) return;
  closeProjector();
  setTimeout(openProjector, 200);
}

function broadcastSlide() {
  const msg = { index: state.index, blank: state.blank };
  for (const w of [win, proj]) w && !w.isDestroyed() && w.webContents.send('slide', msg);
}

// ───────── IPC ─────────
ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '슬라이드 파일 선택',
    filters: [{ name: '프레젠테이션', extensions: ['pptx', 'ppt', 'pps', 'ppsx', 'odp', 'pdf'] }],
    properties: ['openFile'],
  });
  if (!r.canceled && r.filePaths[0]) await loadFile(r.filePaths[0]);
});
ipcMain.handle('load-path', (_e, p) => loadFile(p));
ipcMain.handle('get-deck', () => deckPayload());
ipcMain.on('goto', (_e, i) => { state.index = i; state.blank = false; broadcastSlide(); });
ipcMain.on('blank', (_e, b) => { state.blank = b ?? !state.blank; broadcastSlide(); });
ipcMain.on('nav', (_e, cmd) => win && win.webContents.send('nav', cmd)); // 프로젝터 키 입력 → 컨트롤러
ipcMain.on('proj-toggle', () => (proj && !proj.isDestroyed() ? closeProjector() : openProjector()));
ipcMain.on('proj-display', (_e, id) => { state.displayId = id; if (proj && !proj.isDestroyed()) moveProjector(); else notifyProjector(); });
ipcMain.on('proj-query', notifyProjector);

// ───────── 앱 시작 ─────────
app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1280, height: 800, title: 'SlideDual', icon: ICON, backgroundColor: '#14161a',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => { win = null; app.quit(); });

  screen.on('display-added', notifyProjector);
  screen.on('display-removed', () => { notifyProjector(); });

  const arg = process.argv.slice(app.isPackaged ? 1 : 2).find((a) => /\.(pptx?|ppsx?|odp|pdf)$/i.test(a));
  if (arg) win.webContents.once('did-finish-load', () => loadFile(path.resolve(arg)));
});
app.on('window-all-closed', () => app.quit());
