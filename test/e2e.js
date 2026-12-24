// Runs the real pet and the real hook script against temporary folders. Never touches ~/.claude.
const { app, shell } = require('electron');
const { spawn } = require('child_process');
const assert = require('assert'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-pet-test-'));
const home = (process.env.CLAUDE_PET_HOME = path.join(tmp, '.claude-pet'));
const file = (process.env.CLAUDE_PET_SETTINGS = path.join(tmp, 'settings.json'));
const shots = process.env.CLAUDE_PET_SHOTS;
const store = (process.env.CLAUDE_PET_SESSIONS = path.join(tmp, 'sessions')), local = 'local_00000000-0000-4000-8000-000000000001';
fs.mkdirSync(path.join(store, 'a', 'b'), { recursive: true });
fs.writeFileSync(path.join(store, 'a', 'b', local + '.json'), JSON.stringify({ cliSessionId: 'x', title: '쇼핑몰 로그인' }));
fs.writeFileSync(path.join(store, 'a', 'b', 'local_00000000-0000-4000-8000-000000000002.json'), '{broken x');
const opened = [];
shell.openExternal = async link => { opened.push(link); };
fs.mkdirSync(path.join(home, 'images'), { recursive: true });
const own = path.join(root, 'images');
if (fs.existsSync(own)) fs.cpSync(own, path.join(home, 'images'), { recursive: true });

const wait = ms => new Promise(r => setTimeout(r, ms));
function run(cmd, args, input, env) {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, windowsHide: true });
  let out = '', err = '';
  p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (err += d));
  p.stdin.end(JSON.stringify(input));
  return { p, done: new Promise((r, j) => { p.on('error', j); p.on('close', code => r({ out, err, code })); }) };
}
const sh = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : '/bin/sh';
const script = path.join(home, 'hook.sh').replace(/\\/g, '/');
fs.copyFileSync(path.join(root, 'app', 'hook.sh'), script);
const hook = e => run(sh, [script], { session_id: 's1', cwd: '/work/demo', ...e });
const ask = (command, id = 's1') => hook({ hook_event_name: 'PermissionRequest', session_id: id, tool_name: 'Bash', tool_input: { command, description: 'demo' } });

async function main() {
  const win = await require('../app/main.js').ready;
  const js = c => win.webContents.executeJavaScript(c);
  const cls = () => js(`document.getElementById('pet').className`);
  const until = async (c, what) => { for (let i = 0; i < 80; i++) { if (await js(c)) return; await wait(50); } throw new Error('timed out: ' + what); };
  const open = `!document.getElementById('bubble').hidden`;
  const shot = async n => { if (shots) { await wait(250); fs.writeFileSync(path.join(shots, n + '.png'), (await win.webContents.capturePage()).toPNG()); } };
  const click = async id => {
    await until(`!document.getElementById('${id}').disabled`, id + ' enabled');
    const r = await js(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
    for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, ...r, button: 'left', clickCount: 1 });
  };
  const ok = n => console.log('ok  ' + n);

  assert.match(await cls(), /^idle/); await shot('idle'); ok('starts idle');
  await hook({ hook_event_name: 'UserPromptSubmit' }).done; await until(`document.getElementById('pet').className.startsWith('working')`, 'working'); await shot('working'); ok('working state');

  const long = 'echo 안녕 && echo ' + 'x'.repeat(3000) + ' END\u202e';
  let h = ask(long); await until(open, 'bubble');
  const text = await js(`document.getElementById('detail').textContent`);
  assert.equal(text, long.replace('\u202e', '\\u202e')); ok('shows the whole command, hidden characters included');
  assert.equal(await js(`document.getElementById('allow').disabled`), true); ok('buttons are locked at first');
  await click('allow');
  assert.deepEqual(JSON.parse((await h.done).out).hookSpecificOutput, { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } }); ok('allow');

  h = ask('npm install'); await until(open, 'bubble'); await wait(750); await shot('ask'); await click('deny');
  assert.equal(JSON.parse((await h.done).out).hookSpecificOutput.decision.behavior, 'deny'); ok('deny');

  const a = ask('first', 'a'); await until(open, 'first'); const b = ask('second', 'b');
  await until(`document.getElementById('where').textContent.includes('1')`, 'queue count');
  await hook({ hook_event_name: 'Stop', session_id: 'a' }).done; assert.equal((await a.done).out, ''); await until(`document.getElementById('detail').textContent==='second'`, 'next request');
  await click('deny'); await b.done; await until(`!(${open})`, 'closed'); ok('answered elsewhere: request goes away, next one shows');

  const q = await hook({ hook_event_name: 'PermissionRequest', tool_name: 'AskUserQuestion', tool_input: {} }).done;
  assert.equal(q.out, ''); assert.equal(await js(open), false); ok('questions stay in Claude');

  const port = /127.0.0.1:(\d+)/.exec(fs.readFileSync(path.join(home, 'connection.cfg'), 'utf8'))[1];
  const status = await new Promise(r => http.request({ host: '127.0.0.1', port, path: '/event', method: 'POST', headers: { 'x-pet-token': 'wrong' } }, s => { s.resume(); r(s.statusCode); }).end('{}'));
  assert.equal(status, 403); ok('rejects a wrong token');

  await hook({ hook_event_name: 'Stop' }).done; await hook({ hook_event_name: 'SessionEnd', session_id: 'a' }).done; await hook({ hook_event_name: 'SessionEnd', session_id: 'b' }).done;
  await until(`document.getElementById('pet').className.startsWith('done')`, 'done'); await shot('done');
  await until(`document.getElementById('pet').className.startsWith('done')`, 'done');
  await wait(8300); assert.match(await cls(), /^idle/); ok('done, then idle');

  await js(`document.querySelectorAll('.x').forEach(n => n.click())`); await until(`document.getElementById('notes').hidden`, 'notices cleared');
  const rows = `[...document.querySelectorAll('.note')].map(n => n.textContent).join('|')`;
  await hook({ hook_event_name: 'UserPromptSubmit', session_id: 'x', prompt: '로그인 버그 고쳐줘' }).done;
  await Promise.all([
    hook({ hook_event_name: 'Stop', session_id: 'x', last_assistant_message: '<b>고쳤어</b>' }).done,
    hook({ hook_event_name: 'Notification', session_id: 'y', cwd: '/work/shop', message: 'Claude needs your permission' }).done]);
  await until(`document.querySelectorAll('.note').length === 2`, 'two notices'); await shot('notes');
  const seen = await js(rows);
  assert(seen.includes('완료 · 쇼핑몰 로그인<b>고쳤어</b>') && seen.includes('확인 필요 · shop'), seen); ok('notices from several sessions, shown as plain text');
  const over = ask('ls', 'z'); await until(open, 'ask over notices'); assert.equal(await js(`document.getElementById('notes').hidden`), true);
  await click('deny'); await over.done; await until(`!document.getElementById('notes').hidden`, 'notices return'); ok('permission request goes first');
  await hook({ hook_event_name: 'PostToolUse', session_id: 'y' }).done; await until(`document.querySelectorAll('.note').length === 1`, 'answered notice');
  await js(`document.querySelector('.go').click()`); await until(`document.getElementById('notes').hidden`, 'opened');
  assert.deepEqual(opened, ['claude://claude.ai/epitaxy/' + local]); ok('clicking a notice opens that conversation');
  await hook({ hook_event_name: 'Stop', session_id: 'x' }).done; await until(`!!document.querySelector('.x')`, 'notice');
  await js(`document.querySelector('.x').click()`); await until(`document.getElementById('notes').hidden`, 'dismissed');
  assert.equal(opened.length, 1); ok('x only clears the notice');

  const settings = require('../app/settings.js');
  const before = { model: 'x', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] } };
  fs.writeFileSync(file, JSON.stringify(before));
  settings.connect(file, script); settings.connect(file, script);
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(s.model, 'x'); assert.equal(s.hooks.Stop.length, 2); assert.equal(s.hooks.PermissionRequest.length, 1); assert(settings.connected(file));
  {
    const r = run(sh, ['-c', s.hooks.PermissionRequest[0].hooks[0].command], { hook_event_name: 'PermissionRequest', session_id: 'c', cwd: '/x', tool_name: 'Bash', tool_input: { command: 'ls' } });
    await until(open, 'installed command'); await click('allow');
    assert.match((await r.done).out, /"allow"/); ok('installed command works from the shell');
  }
  settings.disconnect(file); assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), before); ok('connect and disconnect keep other settings');

  const fd = fs.openSync(file, 'r');
  try { settings.connect(file, script); assert(settings.connected(file)); settings.disconnect(file); } finally { fs.closeSync(fd); }
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), before); assert(!fs.existsSync(file + '.claude-pet-tmp')); ok('saves while another program has the settings open');

  const t = Date.now(); for (let i = 0; i < 5; i++) await hook({ hook_event_name: 'PostToolUse' }).done;
  console.log('    hook time: ' + Math.round((Date.now() - t) / 5) + ' ms');
  fs.unlinkSync(path.join(home, 'connection.cfg'));
  const off = await ask('ls').done; assert.equal(off.out, ''); assert.equal(off.code, 0); ok('pet closed: Claude asks as usual');
  console.log('ALL PASSED');
}
const limit = setTimeout(() => { console.error('FAILED: took over 60 s'); app.exit(1); }, 60000);
main().then(() => 0, e => { console.error('FAILED', e); return 1; }).then(code => { clearTimeout(limit); app.exit(code); });
