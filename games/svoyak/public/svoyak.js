import {escapeHtml as esc} from '../../../public/html.js';
const $ = s => document.querySelector(s);
const root = $('#sv');
const notice = text => { $('#message').textContent = text; };
const preview = JSON.parse(root.dataset.board);
let room, stream, busy = false, offset = 0;
const btn = (act,label,disabled=false) => `<button data-act="${act}" ${disabled?'disabled':''}>${label}</button>`;
const playerName = id => esc(room.players.find(p=>p.id===id)?.name || 'Участник');
const standings = () => [...room.players].sort((a,b)=>b.score-a.score).map(p =>
  `<li><span><b>${esc(p.name)}</b>${p.id===room.you?' · вы':''}${p.online?'':' · нет связи'}</span><strong>${p.score}</strong></li>`).join('');

function board(cells, playable=false) {
  return `<div class="sv-board">${[...new Set(cells.map(c=>c.topic))].map(topic =>
    `<div class="sv-row"><strong>${esc(topic)}</strong>${cells.filter(c=>c.topic===topic).map(c=>
      `<button data-cell="${c.id}" class="sv-cell" ${playable&&!c.used?'':'disabled'} aria-label="${esc(topic)}, ${c.value}${c.used?', сыграно':''}">${c.used?'—':c.value}</button>`).join('')}</div>`
  ).join('')}</div>`;
}
function home() {
  root.innerHTML = `<div class="sv-intro"><div><p class="sv-label">Онлайн · Голосовая игра</p><h1>Свояк</h1>
    <p>В каждом раунде пять случайных тем. Ведущий открывает вопрос. Кто первым нажмёт «Знаю ответ», отвечает вслух. Верный ответ приносит цену вопроса, ошибка снимает столько же. Перед игрой соберитесь в голосовом звонке.</p>
    ${btn('create','Создать комнату ведущего')}<form id="join-form"><label for="code">Или войдите по коду</label>
    <div class="row"><input id="code" maxlength="6" pattern="[A-Fa-f0-9]{6}" placeholder="Код комнаты" required><button class="secondary">Войти</button></div></form></div>
    <section class="sv-preview"><p class="sv-label">Пример раунда</p>${board(preview)}<p>Тем — ${new Set(preview.map(cell => cell.topic)).size} · Вопросов — ${preview.length} · ведущий и 2–11 игроков</p></section></div>`;
}
function lobby() {
  const me = room.players.find(p=>p.id===room.you);
  const onlineCount = room.players.filter(p=>p.online).length;
  const nameForm = me ? `<form id="name-form" class="stack"><label for="nickname">Ваше имя</label><div class="row"><input id="nickname" value="${esc(me.name)}" maxlength="24" required><button class="secondary">Сохранить</button></div></form>` : '';
  return `<h2>${room.host ? 'Вы ведёте игру' : 'Собираем игроков'}</h2>
    <p>Подключитесь к общему голосовому звонку. На нажатие кнопки даётся 20 секунд. ${room.host ? 'Вы выбираете вопросы и решаете, засчитать ли устный ответ.' : 'Ответьте вслух, когда на экране появится ваше имя.'}</p>
    ${nameForm}
    <label for="invite">Приглашение</label><div class="invite"><input id="invite" readonly><button data-act="copy">Скопировать ссылку</button></div>
    <p class="subtle">Игроков в сети: ${onlineCount}. Для старта нужны ведущий и минимум два игрока.</p>
    ${room.host ? btn('start','Начать раунд',onlineCount<2) : '<p>Раунд начнёт ведущий.</p>'}`;
}
function stage() {
  if (room.phase==='lobby') return lobby();
  if (room.paused) return '<h2>Игра на паузе</h2><p>Ждём возвращения ведущего. Вопрос и оставшееся время сохранены.</p>';
  if (room.phase==='board') return `<p class="sv-label">Раунд ${room.round} · сыграно ${room.board.filter(c=>c.used).length} из ${room.board.length}</p>
    <h2>${room.host?'Выберите вопрос':'Ведущий выбирает вопрос'}</h2>${board(room.board,room.host)}`;
  if (room.phase==='finished') {
    const top = Math.max(...room.players.map(p=>p.score));
    const leaders = room.players.filter(p=>p.score===top);
    return `<p class="sv-label">Раунд ${room.round} завершён</p><h2>${leaders.length===1?'Победа · ':'Ничья · '}${leaders.map(p=>esc(p.name)).join(', ')}</h2><p>Лучший результат — ${top}.</p>
    ${room.host ? btn('start','Начать следующий раунд',room.players.filter(p=>p.online).length<2) : '<p>Следующий раунд начнёт ведущий.</p>'}
    <p class="subtle">Для продолжения нужны два игрока в сети. Счёт начнётся с нуля.</p><a href="/svoyak">Новая комната</a>`;
  }
  const q = room.question;
  const solution = q.answer ? `<div class="sv-solution"><small>Правильный ответ</small><strong>${esc(q.answer)}</strong></div>` : '';
  let controls;
  if (room.phase==='buzz') {
    if (room.host) controls = '<p>Ждём первого нажатия.</p>';
    else if (!room.you) controls = '<p>Ждём ответа игроков.</p>';
    else controls = room.attempted.includes(room.you) ? '<p>Вы уже отвечали. Соперники могут перехватить вопрос.</p>' : btn('buzz','Знаю ответ');
  } else if (room.phase==='answer') {
    controls = `<p role="status">Отвечает <strong>${playerName(room.responder)}</strong>${room.you===room.responder?' · ваш ответ вслух':''}</p>`;
    if (room.host) controls += `<div class="row">${btn('correct','Верно')}${btn('wrong','Неверно')}</div>`;
  } else {
    controls = room.host ? btn('next',room.board.every(c=>c.used)?'К результатам':'К табло') : '<p>Ведущий завершает разбор.</p>';
  }
  return `<div class="sv-meta"><p class="sv-label">${esc(q.topic)} · ${q.value} очков</p><span id="clock"></span></div>
    <h2 class="sv-question">${esc(q.text)}</h2>${q.picture ? `<pre class="sv-picture">${esc(q.picture)}</pre>` : ''}${solution}${room.notice?`<p role="status">${esc(room.notice)}</p>`:''}${controls}`;
}
function tickClock() {
  const clock = $('#clock');
  if (clock && room.deadline !== null) clock.textContent = Math.max(0,Math.ceil((room.deadline-Date.now()-offset)/1000))+' с';
}
function render() {
  const active = document.activeElement;
  const draft = active?.id === 'nickname' ? {id:active.id,value:active.value,pos:active.selectionStart} : null;
  root.innerHTML = `<div class="sv-title"><h1>Свояк</h1><span>Комната <b>${room.code}</b></span></div>
    <div class="sv-game"><section class="sv-stage">${stage()}</section><aside class="sv-score"><h2>Счёт</h2><ul>${standings()}</ul></aside></div>`;
  if ($('#invite')) $('#invite').value = new URL('/svoyak?room='+room.code,room.inviteOrigin||location.origin).href;
  if (draft && document.getElementById(draft.id)) {
    const input = document.getElementById(draft.id);
    input.value = draft.value; input.focus(); input.setSelectionRange(draft.pos,draft.pos);
  }
  tickClock();
}
function accept(snapshot) {
  if (room && snapshot.version <= room.version) return;
  room = snapshot; offset = room.serverNow-Date.now(); render();
}
async function post(path, body) {
  const response = await fetch('/api/svoyak'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
async function enter(code) {
  const snapshot = await post(code?'/'+code+'/join':'',{});
  history.replaceState(null,'','/svoyak?room='+snapshot.code);
  accept(snapshot);
  stream?.close();
  stream = new EventSource('/api/svoyak/'+room.code+'/events');
  stream.onmessage = event => accept(JSON.parse(event.data));
  stream.onopen = () => $('#connection').textContent = '● В сети';
  stream.onerror = () => $('#connection').textContent = 'Переподключение…';
}
async function execute(work) {
  if (busy) return;
  busy = true; notice('');
  try { await work(); } catch (e) { notice(e.message || 'Не удалось подключиться'); } finally {busy=false;}
}
const act = (type,extra={}) => execute(async()=>accept(await post('/'+room.code+'/action',{type,step:room.step,...extra})));
root.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.hasAttribute('data-cell')) return act('pick',{cell:Number(b.dataset.cell)});
  if (b.dataset.act==='create') return execute(()=>enter());
  if (b.dataset.act==='copy') return execute(async()=>{
    const input=$('#invite');input.select();
    try {await navigator.clipboard.writeText(input.value);notice('Ссылка скопирована');}
    catch {notice('Ссылка выделена. Скопируйте её для друзей.');}
  });
  if (b.dataset.act==='correct' || b.dataset.act==='wrong') return act('judge',{correct:b.dataset.act==='correct'});
  if (b.dataset.act) act(b.dataset.act);
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  if (e.target.id==='join-form') return execute(()=>enter($('#code').value.trim().toUpperCase()));
  if (e.target.id==='name-form') return act('name',{name:$('#nickname').value});
});
setInterval(tickClock,250);
home();
const code=new URLSearchParams(location.search).get('room');
if (code) execute(()=>enter(encodeURIComponent(code.toUpperCase())));
