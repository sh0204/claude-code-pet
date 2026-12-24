// Adds or removes the pet's hooks in Claude Code's settings.json, leaving everything else alone.
const fs = require('fs'), path = require('path');
const MARK = '.claude-pet/hook.sh';
const EVENTS = {
  UserPromptSubmit: {}, PostToolUse: { async: true }, Stop: {}, SessionEnd: {},
  Notification: { matcher: 'permission_prompt|elicitation_dialog|agent_needs_input' },
  PermissionRequest: { timeout: 120 }
};
const mine = h => typeof h.command === 'string' && h.command.replace(/\\/g, '/').includes(MARK);
const read = file => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) : {});

function strip(settings) {
  for (const [event, groups] of Object.entries(settings.hooks || {})) {
    if (!Array.isArray(groups)) continue;
    const kept = groups
      .map(g => (Array.isArray(g.hooks) && g.hooks.some(mine) ? { ...g, hooks: g.hooks.filter(h => !mine(h)) } : g))
      .filter(g => !Array.isArray(g.hooks) || g.hooks.length);
    if (kept.length) settings.hooks[event] = kept; else delete settings.hooks[event];
  }
  if (settings.hooks && !Object.keys(settings.hooks).length) delete settings.hooks;
  return settings;
}

function write(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = JSON.stringify(settings, null, 2) + '\n', tmp = `${file}.claude-pet-tmp`;
  const old = fs.existsSync(file) ? fs.readFileSync(file) : null;
  if (old) fs.writeFileSync(`${file}.claude-pet-backup-${Date.now()}`, old);
  fs.writeFileSync(tmp, text);
  try {
    // On Windows a rename fails while another program has the file open, so try again for a moment.
    for (let i = 0; ; i++) {
      try { return fs.renameSync(tmp, file); } catch (err) {
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
        if (i === 5) break;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      }
    }
    // Still open elsewhere: write into the existing file, and put the old text back if that fails.
    try { fs.writeFileSync(file, text); } catch (err) {
      try { if (old) fs.writeFileSync(file, old); } catch {}
      throw err;
    }
  } finally { fs.rmSync(tmp, { force: true }); }
}

const connected = file => {
  try { return Object.values(read(file).hooks || {}).flat().some(g => (g.hooks || []).some(mine)); } catch { return false; }
};

function connect(file, hook) {
  const s = strip(read(file));
  s.hooks = s.hooks || {};
  const command = `sh "${hook.replace(/\\/g, '/')}"`;
  for (const [event, o] of Object.entries(EVENTS)) {
    const h = { type: 'command', command, shell: 'bash', timeout: o.timeout || 5 };
    if (o.async) h.async = true;
    (s.hooks[event] = s.hooks[event] || []).push({ ...(o.matcher ? { matcher: o.matcher } : {}), hooks: [h] });
  }
  write(file, s);
}

const disconnect = file => write(file, strip(read(file)));
module.exports = { connect, disconnect, connected };
