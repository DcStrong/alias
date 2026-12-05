import {escapeHtml as esc} from '../../../public/html.js';
const $ = s => document.querySelector(s);
const root = $('#sv');
const notice = text => { $('#message').textContent = text; };
const preview = ['Космос','Слова','Числа'].flatMap((topic,i) => [100,200,300].map((value,j) => ({id:i*3+j,topic,value})));
let room, stream, busy = false, offset = 0;
const btn = (act,label,disabled=false) => `<button data-act="${act}" ${disabled?'disabled':''}>${label}</button>`;
const playerName = id => esc(room.players.find(p=>p.id===id)?.name || 'Участник');
const standings = () => [...room.players].sort((a,b)=>b.score-a.score).map(p =>
  `<li><span><b>${esc(p.name)}</b>${p.id===room.you?' · вы':''}${p.online?'':' · нет связи'}</span><strong>${p.score}</strong></li>`).join('');

function board(cells, playable=false) {
  return `<div class="sv-board">${[...new Set(cells.map(c=>c.topic))].map(topic =>
    `<div class="sv-row"><strong>${topic}</strong>${cells.filter(c=>c.topic===topic).map(c=>
      `<button data-cell="${c.id}" class="sv-cell" ${playable&&!c.used?'':'disabled'} aria-label="${topic}, ${c.value}${c.used?', сыграно':''}">${c.used?'—':c.value}</button>`).join('')}</div>`
  ).join('')}</div>`;
}
function home() {
  root.innerHTML = `<div class="sv-intro"><div><p class="sv-label">Онлайн · Один раунд</p><h1>Свояк</h1>
    <p>Выбирайте тему и цену на табло. Кто первым нажмёт кнопку, тот получает право ответить. Верный ответ приносит стоимость вопроса, ошибка снимает столько же.</p>
    ${btn('create','Создать комнату')}<form id="join-form"><label for="code">Или войдите по коду</label>
    <div class="row"><input id="code" maxlength="6" pattern="[A-Fa-f0-9]{6}" placeholder="Код комнаты" required><button class="secondary">Войти</button></div></form></div>
    <section class="sv-preview"><p class="sv-label">Игровое табло</p>${board(preview)}<p>3 темы · 9 вопросов · от 2 игроков</p></section></div>`;
}
function lobby() {
  const me = room.players.find(p=>p.id===room.you);
  const onlineCount = room.players.filter(p=>p.online).length;
  return `<h2>Собираем игроков</h2><p>Откройте ссылку каждый на своём устройстве. Имена и очки будут видны всем.</p>
    <form id="name-form" class="stack"><label for="nickname">Ваше имя</label><div class="row"><input id="nickname" value="${esc(me?.name)}" maxlength="24" required><button class="secondary">Сохранить</button></div></form>
    <label for="invite">Приглашение</label><div class="invite"><input id="invite" readonly><button data-act="copy">Скопировать ссылку</button></div>
    <p class="subtle">Для старта нужны хотя бы два игрока в сети. Первый вопрос выбирает организатор. На кнопку и на ввод короткого ответа даётся по 20 секунд. После верного ответа вы выбираете следующую ячейку.</p>
    ${room.host?btn('start','Начать раунд',onlineCount<2):'<p>Раунд начнёт организатор.</p>'}`;
}
function stage() {
  const ownChoice = room.chooser===room.you;
  if (room.phase==='lobby') return lobby();
  if (room.phase==='board') return `<p class="sv-label">Табло · сыграно ${room.board.filter(c=>c.used).length} из ${room.board.length}</p>
    <h2>${ownChoice?'Выберите вопрос':'Выбирает ' + playerName(room.chooser)}</h2>${board(room.board,ownChoice)}`;
  if (room.phase==='finished') {
    const top = Math.max(...room.players.map(p=>p.score));
    const leaders = room.players.filter(p=>p.score===top);
    return `<p class="sv-label">Раунд завершён</p><h2>${leaders.length===1?'Победа · ':'Ничья · '}${leaders.map(p=>esc(p.name)).join(', ')}</h2><p>Лучший результат — ${top}.</p>
    <a class="button" href="/svoyak">Новая комната</a>`;
  }
  const q = room.question;
  let controls = '';
  if (room.phase==='buzz') {
    controls = room.attempted.includes(room.you) ? '<p>Вы уже отвечали. Кнопка открыта для соперников.</p>' : btn('buzz','Я знаю ответ!');
  } else if (room.phase==='answer') {
    controls = room.responder===room.you ? `<form id="answer-form"><label for="answer">Ваш ответ</label><div class="row"><input id="answer" maxlength="100" required autocomplete="off"><button>Ответить</button></div></form>`
      : `<p>Отвечает <strong>${playerName(room.responder)}</strong></p>`;
  } else {
    controls = `<div class="sv-solution"><small>Правильный ответ</small><strong>${esc(q.answer)}</strong></div>
      ${ownChoice?btn('next',room.board.every(c=>c.used)?'К результатам':'К табло'):'<p>Скоро откроется следующий экран.</p>'}`;
  }
  return `<div class="sv-meta"><p class="sv-label">${q.topic} · ${q.value} очков</p><span id="clock"></span></div>
    <h2 class="sv-question">${esc(q.text)}</h2>${room.notice?`<p role="status">${esc(room.notice)}</p>`:''}${controls}`;
}
function tickClock() {
  if ($('#clock')) $('#clock').textContent = Math.max(0,Math.ceil((room.deadline-Date.now()-offset)/1000))+' с';
}
function render() {
  const active = document.activeElement;
  const draft = ['answer','nickname'].includes(active?.id) ? {id:active.id,value:active.value,pos:active.selectionStart} : null;
  const wasAnswer = !!$('#answer');
  root.innerHTML = `<div class="sv-title"><h1>Свояк</h1><span>Комната <b>${room.code}</b></span></div>
    <div class="sv-game"><section class="sv-stage">${stage()}</section><aside class="sv-score"><h2>Счёт</h2><ul>${standings()}</ul></aside></div>`;
  if ($('#invite')) $('#invite').value = new URL('/svoyak?room='+room.code,room.inviteOrigin||location.origin).href;
  if (draft && document.getElementById(draft.id)) {
    const input = document.getElementById(draft.id);
    input.value = draft.value; input.focus(); input.setSelectionRange(draft.pos,draft.pos);
  } else if (!wasAnswer && $('#answer')) $('#answer').focus();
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
  if (b.dataset.act) act(b.dataset.act);
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  if (e.target.id==='join-form') return execute(()=>enter($('#code').value.trim().toUpperCase()));
  if (e.target.id==='name-form') return act('name',{name:$('#nickname').value});
  if (e.target.id==='answer-form') return act('answer',{text:$('#answer').value});
});
setInterval(tickClock,250);
home();
const code=new URLSearchParams(location.search).get('room');
if (code) execute(()=>enter(encodeURIComponent(code.toUpperCase())));
