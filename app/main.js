const { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell } = require('electron');
const crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const { pathToFileURL } = require('url');
const settings = require('./settings'), conversations = require('./sessions');

const HOME = process.env.CLAUDE_PET_HOME || path.join(os.homedir(), '.claude-pet');
const CLAUDE = process.env.CLAUDE_PET_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
const IMAGES = path.join(HOME, 'images'), CONN = path.join(HOME, 'connection.cfg'), PREFS = path.join(HOME, 'prefs.json');
const WIN = { w: 340, h: 430 }, STATES = ['idle', 'working', 'waiting', 'done', 'drag'];
const token = crypto.randomBytes(24).toString('hex');

let win, server, prefs = { size: 48 }, drag = null;
const sessions = new Map();
const queue = [];
const names = new Map(); // session -> what to call it in a notice
const notes = new Map(); // session -> notice shown until it is clicked or the session moves on

app.setPath('userData', path.join(HOME, 'app-data'));
fs.mkdirSync(IMAGES, { recursive: true });
try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(PREFS, 'utf8')) }; } catch {}
const savePrefs = () => fs.writeFileSync(PREFS, JSON.stringify(prefs));

function images() {
  const found = {};
  for (const f of fs.readdirSync(IMAGES).sort()) {
    const { name, ext } = path.parse(f);
    if (!/^\.(png|gif|webp|apng|jpe?g)$/i.test(ext)) continue;
    const url = pathToFileURL(path.join(IMAGES, f)).href;
    if (STATES.includes(name.toLowerCase())) found[name.toLowerCase()] = url;
    else found.any = found.any || url;
  }
  return found;
}

function state() {
  if (queue.length) return 'waiting';
  const now = Date.now(), all = [...sessions.values()];
  if (all.some(s => s.state === 'waiting')) return 'waiting';
  if (all.some(s => s.state === 'working' && now - s.at < 30 * 60000)) return 'working';
  if (all.some(s => s.state === 'done' && now - s.at < 8000)) return 'done';
  return 'idle';
}

// Control and direction-changing characters could hide part of a command, so show them as codes.
const visible = s => String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,
  c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

function push() {
  if (!win || win.isDestroyed()) return;
  const q = queue[0];
  win.webContents.send('update', {
    state: state(), images: images(), size: prefs.size, more: Math.max(0, queue.length - 1),
    notes: [...notes].reverse().slice(0, 3).map(([id, n]) => ({ id, ...n })), moreNotes: Math.max(0, notes.size - 3),
    ask: q && { id: q.id, tool: visible(q.tool), folder: visible(path.basename(q.cwd || '')), detail: q.detail }
  });
}

const short = (s, n) => { const t = visible(String(s || '').replace(/\s+/g, ' ').trim()); return t.length > n ? t.slice(0, n) + '…' : t; };

function note(e, kind, text) {
  notes.delete(e.session);
  const found = conversations.find(e.session);
  notes.set(e.session, { kind, canOpen: !!found, name: short(found && found.title, 40) || names.get(e.session) || short(path.basename(e.cwd || ''), 40) || 'Claude', text: short(text, 90) });
}

function detail(tool, input) {
  if ((tool === 'Bash' || tool === 'PowerShell') && input && typeof input.command === 'string') {
    const { command, description, ...rest } = input;
    return visible(command + (Object.keys(rest).length ? '\n\n' + JSON.stringify(rest, null, 2) : ''));
  }
  return visible(JSON.stringify(input || {}, null, 2));
}

function answer(id, value) {
  const i = queue.findIndex(q => q.id === id);
  if (i < 0) return;
  const [q] = queue.splice(i, 1);
  if (!q.res.writableEnded) {
    const decision = value === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: 'The user pressed Deny on the desktop pet.' };
    q.res.end(value ? JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } }) : '');
  }
  if (value) sessions.set(q.session, { state: 'working', at: Date.now() });
  push();
}

function onEvent(raw, res) {
  const e = { event: raw.hook_event_name, session: raw.session_id, cwd: raw.cwd, tool: raw.tool_name, input: raw.tool_input };
  if (raw.session_title) names.set(e.session, short(raw.session_title, 40));
  else if (e.event === 'UserPromptSubmit' && !names.has(e.session) && raw.prompt) names.set(e.session, short(raw.prompt, 40));
  // The session has moved on, so anything it was still asking was settled in Claude's window.
  if (e.event !== 'PermissionRequest' && e.event !== 'Notification') {
    for (const q of queue.filter(q => q.session === e.session)) answer(q.id, null);
  }
  const set = s => sessions.set(e.session, { state: s, at: Date.now() });
  if (e.event === 'PermissionRequest') {
    // Questions and plans need a written answer, so they stay in Claude's window.
    if (['AskUserQuestion', 'ExitPlanMode'].includes(e.tool)) { set('waiting'); note(e, 'waiting', 'Claude 창에서 답을 기다리고 있어요'); res.end(); return push(); }
    const q = { id: crypto.randomUUID(), session: e.session, cwd: e.cwd, tool: e.tool, detail: detail(e.tool, e.input), res };
    queue.push(q);
    res.on('close', () => answer(q.id, null));
    setTimeout(() => answer(q.id, null), 110000);
    return push();
  }
  if (e.event === 'UserPromptSubmit') { set('working'); notes.delete(e.session); }
  else if (e.event === 'PostToolUse') {
    if ((sessions.get(e.session) || {}).state !== 'done') set('working');
    if ((notes.get(e.session) || {}).kind === 'waiting') notes.delete(e.session);
  }
  else if (e.event === 'Notification') {
    set('waiting');
    if (!queue.some(q => q.session === e.session)) note(e, 'waiting', raw.message || '확인이 필요해요');
  }
  else if (e.event === 'Stop') { set('done'); note(e, 'done', raw.last_assistant_message || '작업이 끝났어요'); setTimeout(push, 8100); }
  else if (e.event === 'SessionEnd') { sessions.delete(e.session); names.delete(e.session); notes.delete(e.session); }
  res.end();
  push();
}

function listen() {
  server = http.createServer((req, res) => {
    const sent = Buffer.from(String(req.headers['x-pet-token'] || '')), want = Buffer.from(token);
    if (req.method !== 'POST' || req.url !== '/event' || sent.length !== want.length || !crypto.timingSafeEqual(sent, want)) {
      res.statusCode = 403; return res.end();
    }
    const parts = [];
    req.on('data', d => parts.push(d));
    req.on('end', () => {
      let e;
      try { e = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { res.statusCode = 400; return res.end(); }
      onEvent(e, res);
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => {
    fs.writeFileSync(CONN, [
      `url = "http://127.0.0.1:${server.address().port}/event"`, `header = "x-pet-token: ${token}"`,
      'header = "content-type: application/json"', 'header = "Expect:"', 'noproxy = "*"', 'silent', 'fail', 'max-time = 115', ''
    ].join('\n'), { mode: 0o600 });
    ok();
  }));
}

// prefs.x / prefs.y is the pet's bottom-right corner. The bubble opens toward the roomier side.
function place() {
  const area = screen.getDisplayNearestPoint({ x: prefs.x ?? 0, y: prefs.y ?? 0 }).workArea;
  if (prefs.x == null) { prefs.x = area.x + area.width - 24; prefs.y = area.y + area.height - 8; }
  prefs.x = Math.min(Math.max(prefs.x, area.x + prefs.size + 8), area.x + area.width);
  prefs.y = Math.min(Math.max(prefs.y, area.y + prefs.size + 8), area.y + area.height);
  const left = prefs.x - WIN.w < area.x, top = prefs.y - WIN.h < area.y;
  win.setBounds({
    x: Math.round(left ? prefs.x - prefs.size - 8 : prefs.x - WIN.w),
    y: Math.round(top ? prefs.y - prefs.size - 8 : prefs.y - WIN.h), width: WIN.w, height: WIN.h
  });
  win.webContents.send('side', { left, top });
}

async function toggleConnection() {
  const on = settings.connected(CLAUDE);
  const { response } = await dialog.showMessageBox({
    type: 'question', buttons: [on ? '연결 해제' : '연결', '취소'], defaultId: 1, cancelId: 1,
    message: on ? 'Claude Code 연결을 해제할까요?' : 'Claude Code에 연결할까요?',
    detail: `${CLAUDE}\n\n이 설정 파일에서 펫 훅만 ${on ? '지웁니다' : '추가합니다'}. 바꾸기 전에 같은 폴더에 백업을 남깁니다.`
  });
  if (response !== 0) return;
  try {
    if (on) settings.disconnect(CLAUDE);
    else {
      const hook = path.join(HOME, 'hook.sh');
      fs.writeFileSync(hook, fs.readFileSync(path.join(__dirname, 'hook.sh')));
      settings.connect(CLAUDE, hook);
    }
  } catch (err) { dialog.showErrorBox('설정을 바꾸지 못했습니다', String(err.message)); }
}

function menu() {
  Menu.buildFromTemplate([
    { label: '크기', submenu: [32, 48, 64, 96].map(n => ({ label: `${n}px`, type: 'radio', checked: prefs.size === n, click: () => { prefs.size = n; savePrefs(); place(); push(); } })) },
    { label: '이미지 폴더 열기', click: () => shell.openPath(IMAGES) },
    { label: '이미지 새로고침', click: push },
    { type: 'separator' },
    { label: settings.connected(CLAUDE) ? 'Claude Code 연결 해제' : 'Claude Code에 연결', click: toggleConnection },
    { type: 'separator' },
    { label: '펫 끄기', click: () => app.quit() }
  ]).popup({ window: win });
}

function moveDrag() {
  if (!drag) return;
  const c = screen.getCursorScreenPoint();
  prefs.x = c.x + drag.dx; prefs.y = c.y + drag.dy;
  place();
}

async function start() {
  if (process.platform === 'darwin') app.dock.hide();
  await listen();
  win = new BrowserWindow({
    width: WIN.w, height: WIN.h, show: false, frame: false, transparent: true, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false, maximizable: false, fullscreenable: false, title: 'Claude Pet',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ipcMain.on('hover', (_, on) => win.setIgnoreMouseEvents(!on, { forward: true }));
  ipcMain.on('answer', (_, id, value) => { if (value === 'allow' || value === 'deny') answer(id, value); });
  ipcMain.on('open', (_, id) => {
    if (!notes.has(id)) return;
    const found = conversations.find(id);
    if (found) shell.openExternal(found.link).catch(() => {});
    notes.delete(id);
    push();
  });
  ipcMain.on('dismiss', (_, id) => { notes.delete(id); push(); });
  ipcMain.on('menu', menu);
  ipcMain.on('drag', (_, on) => {
    if (drag) { clearInterval(drag.timer); drag = null; savePrefs(); }
    if (!on) return;
    const c = screen.getCursorScreenPoint();
    drag = { dx: prefs.x - c.x, dy: prefs.y - c.y, timer: setInterval(moveDrag, 16) };
  });
  screen.on('display-metrics-changed', place);
  screen.on('display-removed', place);
  await win.loadFile(path.join(__dirname, 'pet.html'));
  place(); push();
  win.showInactive();
  setInterval(push, 60000);
  return win;
}

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  try { if (fs.readFileSync(CONN, 'utf8').includes(token)) fs.unlinkSync(CONN); } catch {}
});

let ready;
if (app.requestSingleInstanceLock()) ready = app.whenReady().then(start);
else app.quit();
module.exports = { ready };
