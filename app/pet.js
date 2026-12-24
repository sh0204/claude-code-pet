const $ = id => document.getElementById(id);
// Built-in character, used until there are images in the images folder.
const MOCHI = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M24 15V8" stroke="#3B6D11" stroke-width="2.5"/><path d="M24 9q-9 1-10-6 9-1 10 6zM24 9q8 0 9-6-8 0-9 6z" fill="#97C459" stroke="#3B6D11" stroke-width="1.5"/><path d="M5 39C3 25 13 14 24 14s21 11 19 25q-1 7-19 7T5 39z" fill="#9FE1CB" stroke="#085041" stroke-width="2"/><path d="M15 29v4M31 29v4M21 35q3 3 6 0" fill="none" stroke="#04342C" stroke-width="2.5" stroke-linecap="round"/></svg>');

let data = { state: 'idle', images: {}, size: 48 }, press = null, dragging = false, shown = null, hovering = false;

function draw() {
  const key = dragging ? 'drag' : data.state, own = data.images[key];
  const src = own || data.images.idle || data.images.any || MOCHI;
  if ($('img').src !== src) $('img').src = src;
  const love = $('pet').classList.contains('love');
  $('pet').className = `${key}${own ? '' : ' still'}${love ? ' love' : ''}`;
  document.body.style.setProperty('--size', data.size + 'px');
}

pet.onUpdate(d => {
  data = d;
  draw();
  $('bubble').hidden = !d.ask;
  $('notes').hidden = !!d.ask || !d.notes.length;
  $('notes').replaceChildren(...d.notes.map((n, i) => {
    const row = document.createElement('div'), go = document.createElement('button'), x = document.createElement('button'), name = document.createElement('b'), text = document.createElement('span');
    row.className = 'note';
    go.className = 'go';
    go.title = n.canOpen ? '눌러서 대화 열기' : '눌러서 지우기';
    x.className = 'x';
    x.textContent = '×';
    x.setAttribute('aria-label', '알림 지우기');
    name.textContent = (n.kind === 'done' ? '완료 · ' : '확인 필요 · ') + n.name;
    text.textContent = n.text + (d.moreNotes && i === d.notes.length - 1 ? ` (외 ${d.moreNotes}개)` : '');
    go.append(name, text);
    row.append(go, x);
    go.addEventListener('click', () => pet.open(n.id));
    x.addEventListener('click', () => pet.dismiss(n.id));
    return row;
  }));
  if (!d.ask) { shown = null; return; }
  $('title').textContent = `${d.ask.tool} 실행을 허용할까요?`;
  $('where').textContent = d.ask.folder + (d.more ? ` · 뒤에 ${d.more}개 더 있음` : '');
  if (shown === d.ask.id) return;
  shown = d.ask.id;
  $('detail').textContent = d.ask.detail;
  $('detail').scrollTop = 0;
  // A new request may slide under the pointer, so ignore clicks for a moment.
  $('allow').disabled = $('deny').disabled = true;
  const id = shown;
  setTimeout(() => { if (shown === id) $('allow').disabled = $('deny').disabled = false; }, 700);
});
pet.onSide(s => { document.body.classList.toggle('left', s.left); document.body.classList.toggle('top', s.top); });

for (const v of ['allow', 'deny']) $(v).addEventListener('click', e => {
  if (!e.isTrusted || !shown) return;
  $('allow').disabled = $('deny').disabled = true;
  pet.answer(shown, v);
});

// Clicks pass through to other windows except on the pet and its bubble.
document.addEventListener('mousemove', e => {
  if (press && !dragging && Math.hypot(e.screenX - press.x, e.screenY - press.y) > 4) { dragging = true; pet.drag(true); draw(); }
  const on = !!press || !!e.target.closest('#pet, #bubble, #notes');
  if (on !== hovering) { hovering = on; pet.hover(on); }
});
document.addEventListener('mouseleave', () => { if (!press && hovering) { hovering = false; pet.hover(false); } });

$('pet').addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  press = { x: e.screenX, y: e.screenY };
  $('pet').setPointerCapture(e.pointerId);
});
function release() {
  if (!press) return;
  if (dragging) { dragging = false; pet.drag(false); }
  else { $('pet').classList.add('love'); setTimeout(() => $('pet').classList.remove('love'), 1700); }
  press = null;
  draw();
}
$('pet').addEventListener('pointerup', release);
$('pet').addEventListener('pointercancel', release);
document.addEventListener('contextmenu', e => { e.preventDefault(); if (e.target.closest('#pet')) pet.menu(); });
draw();
