import {escapeHtml as esc} from '../../../public/html.js';
const $=s=>document.querySelector(s), root=$('#quiz');
const drafts=new Map();
let state, stream, busy=false, addingPlayer=false, reviewDeadline=0;
const info=text=>{ $('#feedback').textContent=text; };
const btn=(action,label,secondary=false)=>`<button type="button" data-do="${action}" class="${secondary?'secondary':''}">${label}</button>`;
const option=(value,label,selected=false)=>`<option value="${esc(value)}" ${selected?'selected':''}>${esc(label)}</option>`;
const sum=team=>team.points.reduce((a,b)=>a+b,0);
const teamHere=()=>state.teams.find(t=>t.id===state.team);
const localPlayers=()=>teamHere()?.players.filter(p=>state.local.includes(p.id)) || [];
function home() {
 root.innerHTML=`<div class="quiz-intro"><section><p class="kicker">Командная игра онлайн</p><h1>Квиз</h1>
 <p class="lead">Обсудите вопросы с друзьями и сдайте ответ капитаном. Соберите одну команду на нескольких устройствах или сыграйте против других команд.</p>
 ${btn('create','Создать комнату')}<form id="join"><label for="code">Войти по коду комнаты</label><div class="inline"><input id="code" maxlength="6" pattern="[A-Fa-f0-9]{6}" placeholder="Код из 6 символов" required><button class="secondary">Войти</button></div></form></section>
 <aside class="ticket"><p class="kicker">Программа игры</p>${$('#quiz-program').innerHTML}<small>Без таймера · 1 балл за верный ответ</small></aside></div>`;
}
function participants() {
 return state.teams.filter(t=>t.players.length).map(t=>`<section class="box"><h3 class="team-name">${esc(t.name)}</h3><ul class="team-list">${t.players.map(p=>
  `<li><div><strong>${esc(p.name)}</strong><div class="small-info">${[p.id===t.captain?'Капитан':'Игрок',state.local.includes(p.id)?'на этом устройстве':'',p.online?'':'нет связи'].filter(Boolean).join(' · ')}</div></div>
  ${state.phase==='lobby'&&(state.host||state.local.includes(p.id))?`<button type="button" data-remove="${p.id}" class="secondary small" aria-label="Убрать ${esc(p.name)}">Убрать</button>`:''}</li>`
 ).join('')}</ul></section>`).join('');
}
function nameEntry() {
 const names=state.localNames || [];
 const extra=names.length>0;
 return `<section class="box name-card"><h2>${extra?'Вы в комнате':'Как вас зовут?'}</h2>
 ${extra?`<p class="registered">${names.map(esc).join(', ')}</p>`:''}
 ${!extra||addingPlayer?`<form id="add"><label for="name">${extra?'Имя ещё одного игрока':'Ваше имя'}</label><div class="inline"><input id="name" maxlength="24" autocomplete="off" required><button>${extra?'Добавить':'Присоединиться'}</button></div></form>`:btn('another','Добавить игрока за этим экраном',true)}
 </section>`;
}
function hostLobby() {
 const seats=state.seats.filter(s=>s.players.length);
 const missing=state.seats.some(s=>s.online && !s.players.length);
 const occupied=state.teams.filter(t=>t.players.length);
 let startHint='';
 if(!state.local.length)startHint='Введите своё имя для участия в квизе.';
 else if(missing)startHint='Ждём имена подключившихся игроков.';
 else if(!state.teams.length)startHint='Создайте первую команду.';
 else if(seats.some(s=>!s.team))startHint='Назначьте команду каждому устройству.';
 else if(occupied.some(t=>!t.players.some(p=>p.id===t.captain && p.online)))startHint='У каждой команды должен быть капитан в сети.';
 return `<div class="play-grid lobby-grid"><div>
 <section class="box"><h2>Команды</h2><form id="new-team"><label for="team-name">Название команды</label><div class="inline"><input id="team-name" maxlength="30" required placeholder="Например, Знатоки"><button>Создать команду</button></div></form>
 ${state.teams.map(t=>`<div class="team-setup"><h3>${esc(t.name)}</h3>${t.players.length?`<p>${t.players.map(p=>esc(p.name)).join(', ')}</p>
 <label for="cap-${t.id}">Капитан</label><select id="cap-${t.id}" data-captain="${t.id}"><option value="" disabled ${!t.captain?'selected':''}>Выберите капитана</option>${t.players.map(p=>option(p.id,p.name,p.id===t.captain)).join('')}</select>`:'<p>Пока без участников</p>'}</div>`).join('')}</section>
 <section class="box"><h2>Распределение участников</h2>${seats.length?'':'<p>Здесь появятся игроки, когда введут свои имена.</p>'}
 ${seats.map(s=>`<div class="seat"><div><div class="seat-players">${s.players.map(p=>`<span><strong>${esc(p.name)}</strong> <button class="secondary small" data-remove="${p.id}" aria-label="Убрать ${esc(p.name)}">×</button></span>`).join('')}</div><small>${s.players.length>1?'За одним устройством · ':''}${s.online?'В сети':'Нет связи'}</small></div>
 <label><span>Команда</span><select data-seat="${s.id}" aria-label="Команда для ${s.players.map(p=>esc(p.name)).join(', ')}" ${!state.teams.length?'disabled':''}><option value="" disabled ${!s.team?'selected':''}>Выберите команду</option>${state.teams.map(t=>option(t.id,t.name,t.id===s.team)).join('')}</select></label></div>`).join('')}</section>
 <section class="box start-box">${startHint?`<p>${startHint}</p>`:''}<button data-do="start" ${startHint?'disabled':''}>Начать квиз</button></section>
 </div><aside><section class="box"><h2>Пригласить друзей</h2><label for="invite">Ссылка на комнату</label><div class="invite-row"><input id="invite" readonly value="${esc(location.href)}">${btn('copy','Скопировать ссылку',true)}</div></section>${nameEntry()}</aside></div>`;
}
function lobby() {
 if(state.host)return hostLobby();
 const team=teamHere();
 const captain=team?.players.find(p=>p.id===team.captain);
 return `<div class="guest-lobby">${nameEntry()}${state.local.length?`<section class="box"><h3>${team?esc(team.name):'Ожидаем распределения'}</h3>
 <p>${team?(captain?'Капитан · '+esc(captain.name):'Ведущий выбирает капитана.'):'Ведущий добавит вас в команду.'}</p></section>`:''}</div>`;
}
function scoreBoard(){
 return `<section class="box"><h2>Счёт</h2><ul class="team-list">${state.teams.map(t=>`<li><div><strong>${esc(t.name)}</strong><div class="small-info">${t.submitted?'Ответ сдан':state.phase==='question'?'Обсуждают':''}</div></div><b>${sum(t)}</b></li>`).join('')}</ul></section>`;
}
function claimBox() {
 if (!state.mine?.canClaim || !localPlayers().length) return '';
 return `<form id="claim" class="box"><label for="successor">Устройство капитана вне сети более 30 секунд. Кто примет роль?</label><select id="successor">${localPlayers().map(p=>option(p.id,p.name)).join('')}</select><button>Стать капитаном</button></form>`;
}
function active() {
 const q=state.question, mine=state.mine, canAnswer=mine?.captain&&!mine.entry;
 const choiceList=q.options?`<div class="quiz-options">${q.options.map(s=>canAnswer?`<label class="option"><input type="radio" name="answer" value="${esc(s)}" required>${esc(s)}</label>`:`<div class="option static-option">${esc(s)}</div>`).join('')}</div>`:'';
 const controls=canAnswer?`<form id="answer-form"><fieldset><legend>Ответ вашей команды</legend>${choiceList||'<input id="text-answer" aria-label="Короткий ответ" maxlength="160" required autocomplete="off">'}</fieldset><div class="inline"><button>Сдать ответ</button>${btn('skip','Пропустить',true)}</div></form>`
 : `${choiceList}<p>${mine?.entry?'Команда сдала: '+esc(mine.entry.answer??'пропуск')+'. Ждём остальные команды.':'Ответ подтверждает капитан команды.'}</p>`;
 const ideas=mine?`<section class="box"><h3>Предложения своей команды</h3>${mine.ideas.length?`<ul class="idea-list">${mine.ideas.map(i=>`<li><b>${esc(i.author)}</b> · ${esc(i.text)}</li>`).join('')}</ul>`:''}
 ${!mine.entry?`<form id="idea-form"><label for="author">От кого</label><select id="author">${localPlayers().map(p=>option(p.id,p.name)).join('')}</select>
 <label for="idea">Предложить ответ</label><div class="inline"><input id="idea" maxlength="240" required placeholder="Ваша версия"><button class="secondary">Предложить</button></div></form>`:''}</section>`:'';
 const offline=state.host?state.teams.filter(t=>!t.online&&!t.submitted).map(t=>`<div class="box"><p>У команды «${esc(t.name)}» нет связи.</p><button class="secondary" data-offline="${t.id}">Засчитать пропуск на этот вопрос</button></div>`).join(''):'';
 return `<section class="question"><p class="kicker">${esc(state.rounds[Math.floor(state.index/state.perRound)])} · Вопрос ${state.index%state.perRound+1} из ${state.perRound}</p><h2>${esc(q.text)}</h2>
 ${q.image?`<img src="/quiz-images/${q.image}.png" width="760" height="320" alt="${esc(q.alt)}">`:''}${controls}</section>${ideas}${offline}`;
}
function review() {
 return `<section class="question"><p class="kicker">Разбор · Вопрос ${state.index+1} из ${state.total}</p><h2>${esc(state.question.text)}</h2>
 <p class="solution">${esc(state.solution.answer)}</p><p>${esc(state.solution.why)}</p></section>
 <section class="box"><h3>Ответы команд</h3><ul class="review-list">${state.teams.map(t=>`<li><strong>${esc(t.name)}</strong> · ${esc(t.result.answer??'Пропуск')} · ${t.result.correct?'+1':'0'}</li>`).join('')}</ul>
 <div class="review-controls"><span class="countdown">${state.index===state.total-1?'Итоги':'Следующий вопрос'} через <b id="review-seconds" role="timer"></b> с</span>
 ${state.host?btn('next',state.index===state.total-1?'Показать итоги сейчас':'Перейти сейчас'):''}</div></section>`;
}
function finished() {
 const sorted=[...state.teams].sort((a,b)=>sum(b)-sum(a));
 const single=sorted.length===1;
 return `<section class="box"><p class="kicker">Квиз завершён</p><h2>${single?'Результат команды «'+esc(sorted[0].name)+'»':'Итоги команд'}</h2>
 ${single?`<p class="result-number">${sum(sorted[0])} из ${state.total}</p>`:''}
 ${sorted.map(t=>`<div class="label-row">${single?'':`<h3>${sorted.findIndex(x=>sum(x)===sum(t))+1} место · ${esc(t.name)} · ${sum(t)} из ${state.total}</h3>`}
 <ul class="team-list">${t.points.map((n,i)=>`<li>${esc(state.rounds[i])} <b>${n} из ${state.perRound}</b></li>`).join('')}</ul></div>`).join('')}
 ${state.host?btn('replay','Сыграть ещё раз'):'<p>Следующую партию может начать ведущий.</p>'}
 </section>`;
}
function render() {
 const focused=document.activeElement, focus=focused?.id, pos=focused?.selectionStart;
 root.innerHTML=`<div class="top"><h1>Квиз</h1><span>Комната <b class="code">${state.code}</b></span></div>`+
 (state.phase==='lobby'?lobby():state.phase==='finished'?finished():`<div class="play-grid"><div>${claimBox()}${state.phase==='review'?review():active()}</div><aside>${scoreBoard()}${participants()}</aside></div>`);
 root.insertAdjacentHTML('beforeend',`<div class="room-controls">${btn('exitRoom','Выйти из комнаты',true)}${state.canClose?btn('closeRoom','Закрыть комнату',true):''}</div>`);
 for(const [id,value] of drafts) {
  if(id==='radio') {for(const radio of root.querySelectorAll('[name=answer]')) radio.checked=radio.value===value;}
  else {const input=document.getElementById(id);if(input && (input.tagName!=='SELECT'||[...input.options].some(o=>o.value===value)))input.value=value;}
 }
 updateCountdown();
 const next=document.getElementById(focus);
 if(next){next.focus({preventScroll:true});if(next.tagName==='INPUT'&&typeof pos==='number')next.setSelectionRange(pos,pos);}
}
function updateCountdown() {
 const clock=$('#review-seconds');
 if(clock)clock.textContent=Math.max(0,Math.ceil((reviewDeadline-performance.now())/1000));
}
setInterval(updateCountdown,200);
const roomKey='quiz.activeRoom';
function savedRoom(){
 try{return localStorage.getItem(roomKey);}catch{return null;}
}
function remember(code){
 try{localStorage.setItem(roomKey,code);}catch{}
}
function forget(code){
 try{if(savedRoom()===code)localStorage.removeItem(roomKey);}catch{}
}
function leaveRoom(code,message) {
 forget(code);
 stream?.close();stream=null;state=null;addingPlayer=false;drafts.clear();
 history.replaceState(null,'','/quiz');$('#connection').textContent='';
 home();info(message);
}
function accept(s,entering=false) {
 if(!entering && (!state||state.code!==s.code))return;
 if(state && s.code===state.code && s.version<=state.version)return;
 if(s.phase==='closed'){leaveRoom(s.code,s.reason);return;}
 if(!state||s.gameNumber!==state.gameNumber||s.phase!==state.phase||s.index!==state.index||s.team!==state.team)drafts.clear();
 if(s.phase==='review')reviewDeadline=performance.now()+Math.max(0,s.reviewEndsAt-s.serverNow);
 state=s;render();updateCountdown();
}
async function post(path,body) {
 const response=await fetch('/api/quiz'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});
 return data;
}
function connect(code) {
 stream?.close();
 const source=stream=new EventSource('/api/quiz/'+code+'/events');
 source.onmessage=e=>{if(stream===source)accept(JSON.parse(e.data));};
 source.onopen=()=>{if(stream===source)$('#connection').textContent='● В комнате';};
 source.onerror=async()=>{
  if(stream!==source)return;
  $('#connection').textContent='Переподключение…';
  if(source.readyState!==EventSource.CLOSED)return;
  try {
   const res=await fetch('/api/quiz/'+code+'/resume',{cache:'no-store'});
   if(stream!==source)return;
   if(res.status===404||res.status===403){leaveRoom(code,'Комната или её сессия уже недоступна.');return;}
  } catch { /* Retry once the server is reachable. */ }
  setTimeout(()=>{if(stream===source)connect(code);},2000);
 };
}
async function enter(code,{resume=false}={}) {
 let s;
 try{s=await post(code?'/'+encodeURIComponent(code)+(resume?'/resume':'/join'):'',{});}
 catch(error){
  if(code && (error.status===404||(resume && error.status===403)))leaveRoom(code,error.message);
  throw error;
 }
 remember(s.code);history.replaceState(null,'','/quiz?room='+s.code);
 accept(s,true);connect(s.code);
}
async function run(work) {
 if(busy)return;busy=true;info('');
 try {await work();}catch(e){if(state)render();info(e.message||'Ошибка связи');}finally{busy=false;}
}
const act=(type,body={},clear=[])=>run(async()=>{
 const s=await post('/'+state.code+'/action',{type,index:state.index,gameNumber:state.gameNumber,...body});
 if(type==='add')addingPlayer=false;
 for(const id of clear){drafts.delete(id);const el=document.getElementById(id);if(el?.tagName==='INPUT')el.value='';}
 if(state && s.version<=state.version)render();
 else accept(s);
});
root.addEventListener('input',e=>{const el=e.target;if(el.name==='answer')drafts.set('radio',el.value);else if(el.id && !el.hasAttribute('data-captain') && !el.hasAttribute('data-seat'))drafts.set(el.id,el.value);});
// Keep rapid roster edits in the order the host made them.
let rosterEdits=Promise.resolve();
root.addEventListener('change',e=>{
 const el=e.target;
 if(!el.matches('[data-seat],[data-captain]'))return;
 const edit=el.dataset.seat ? {type:'assignTeam',device:el.dataset.seat,team:el.value}
   : {type:'captain',team:el.dataset.captain,player:el.value};
 const path='/'+state.code+'/action';
 rosterEdits=rosterEdits.then(async()=>{
   info('');
   accept(await post(path,edit));
 }).catch(error=>{if(state)render();info(error.message);});
});
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.do==='exitRoom')return leaveRoom(state.code,'Вы вышли. Для возвращения откройте приглашение.');
 if(b.dataset.do==='closeRoom'){
  if(confirm('Закрыть эту комнату для всех участников?'))act('closeRoom');
  return;
 }
 if(b.dataset.remove)return act('remove',{player:b.dataset.remove});
 if(b.dataset.offline)return act('offlineSkip',{team:b.dataset.offline});
 if(b.dataset.do==='another'){addingPlayer=true;render();$('#name').focus();return;}
 if(b.dataset.do==='create')return run(()=>enter());
 if(b.dataset.do==='copy')return run(async()=>{const el=$('#invite');el.select();try{await navigator.clipboard.writeText(el.value);info('Ссылка скопирована');}catch{info('Ссылка выделена. Скопируйте её для друзей.');}});
 if(b.dataset.do==='start')return rosterEdits.then(()=>act('start'));
 if(b.dataset.do)act(b.dataset.do);
});
root.addEventListener('submit',e=>{
 e.preventDefault();
 switch(e.target.id){
 case 'join':return run(()=>enter($('#code').value.trim().toUpperCase()));
 case 'add':return act('add',{name:$('#name').value},['name']);
 case 'new-team':return act('createTeam',{name:$('#team-name').value},['team-name','team']);
 case 'claim':return act('claim',{player:$('#successor').value});
 case 'idea-form':return act('idea',{player:$('#author').value,text:$('#idea').value},['idea']);
 case 'answer-form':return act('answer',{text:state.question.options?root.querySelector('[name=answer]:checked').value:$('#text-answer').value});
 }
});
window.addEventListener('pagehide',()=>{
 stream?.close();stream=null;
});
window.addEventListener('pageshow',event=>{
 if(event.persisted && state)run(()=>enter(state.code,{resume:true}));
});
home();
const invited=new URLSearchParams(location.search).get('room')?.toUpperCase();
const remembered=savedRoom();
const code=invited||remembered;
if(code)run(()=>enter(code,{resume:code===remembered}));
