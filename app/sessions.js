// Finds a conversation in the Claude desktop app by its Claude Code session id. Read-only.
// The app's storage layout is not documented, so anything unexpected just means "not found".
const fs = require('fs'), os = require('os'), path = require('path');

function roots() {
  if (process.env.CLAUDE_PET_SESSIONS) return [process.env.CLAUDE_PET_SESSIONS];
  if (process.platform === 'darwin') return [path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude-code-sessions')];
  const list = [path.join(process.env.APPDATA || '', 'Claude', 'claude-code-sessions')];
  const data = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  try { for (const d of fs.readdirSync(data)) list.push(path.join(data, d, 'claude-code-sessions')); } catch {}
  return list;
}

function* files(dir, depth = 3) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.isDirectory() && depth) yield* files(path.join(dir, e.name), depth - 1);
    else if (/^local_[0-9a-f-]{36}\.json$/i.test(e.name)) yield path.join(dir, e.name);
  }
}

function find(session) {
  if (!session) return null;
  for (const root of roots()) for (const file of files(root)) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      if (!text.includes(session)) continue;
      const s = JSON.parse(text);
      if (s.cliSessionId === session) return { link: 'claude://claude.ai/epitaxy/' + path.basename(file, '.json'), title: s.title };
    } catch {}
  }
  return null;
}
module.exports = { find };
