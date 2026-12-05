import {escapeHtml as esc} from '../../../public/html.js';
const $=s=>document.querySelector(s), root=$('#quiz');
const drafts=new Map();
let state, stream, busy=false;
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
 <aside class="ticket"><p class="kicker">Программа игры</p><h2>12 вопросов</h2><ol><li><b>Разминка</b><small>4 вопроса</small></li><li><b>Логика</b><small>4 вопроса</small></li><li><b>Картинки</b><small>4 вопроса</small></li></ol><small>Без таймера · 1 балл за верный ответ</small></aside></div>`;
}
function participants() {
 return state.teams.filter(t=>t.players.length).map(t=>`<section class="box"><h3 class="team-name">${esc(t.name)}</h3><ul class="team-list">${t.players.map(p=>
  `<li><div><strong>${esc(p.name)}</strong><div class="small-info">${[p.id===t.captain?'Капитан':'Игрок',state.local.includes(p.id)?'на этом устройстве':'',p.online?'':'нет связи'].filter(Boolean).join(' · ')}</div></div>
  ${state.phase==='lobby'&&(state.host||state.local.includes(p.id))?`<button type="button" data-remove="${p.id}" class="secondary small" aria-label="Убрать ${esc(p.name)}">Убрать</button>`:''}</li>`
 ).join('')}</ul></section>`).join('');
}
function lobby() {
 const team=teamHere(), me=localPlayers();
 return `<div class="play-grid"><div><section class="box"><h2>Соберите команду</h2>
 <p>Пригласите друзей по ссылке. Для совместной игры на разных устройствах выберите одну и ту же команду.</p>
 <div class="inline"><input aria-label="Приглашение" id="invite" readonly value="${esc(location.href)}">${btn('copy','Скопировать ссылку',true)}</div>
 <form id="choose-team"><label for="team">Команда этого устройства</label><div class="inline"><select id="team">${state.teams.map(t=>option(t.id,t.name,t.id===state.team)).join('')}</select><button class="secondary">Выбрать</button></div></form>
 <form id="new-team"><label for="team-name">Или соберите отдельную команду</label><div class="inline"><input id="team-name" maxlength="30" placeholder="Название команды" required><button class="secondary">Создать команду</button></div></form>
 <form id="add"><label for="name">Кто играет за этим экраном?</label><div class="inline"><input id="name" maxlength="24" placeholder="Имя игрока" autocomplete="off" required><button>Добавить</button></div></form>
 ${me.length?`<form id="choose-captain"><label for="captain">Капитан команды «${esc(team.name)}»</label><div class="inline"><select id="captain">${team.players.map(p=>option(p.id,p.name,p.id===team.captain)).join('')}</select><button class="secondary">Назначить</button></div></form>`:''}
 </section><div class="box">${state.host?`<p>Начинайте, когда все добавили имена. Для кооператива достаточно одной команды.</p>${btn('start','Начать квиз')}`:'<p>Когда все соберутся, ведущий начнёт квиз.</p>'}</div></div><aside>${participants()}</aside></div>`;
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
 return `<section class="question"><p class="kicker">${state.rounds[Math.floor(state.index/4)]} · Вопрос ${state.index%4+1} из 4</p><h2>${esc(q.text)}</h2>
 ${q.image?`<img src="/quiz-images/${q.image}.png" width="760" height="320" alt="${esc(q.alt)}">`:''}${controls}</section>${ideas}${offline}`;
}
function review() {
 return `<section class="question"><p class="kicker">Разбор · Вопрос ${state.index+1} из ${state.total}</p><h2>${esc(state.question.text)}</h2>
 <p class="solution">${esc(state.solution.answer)}</p><p>${esc(state.solution.why)}</p></section>
 <section class="box"><h3>Ответы команд</h3><ul class="review-list">${state.teams.map(t=>`<li><strong>${esc(t.name)}</strong> · ${esc(t.result.answer??'Пропуск')} · ${t.result.correct?'+1':'0'}</li>`).join('')}</ul>
 ${state.host?btn('next',state.index===state.total-1?'Показать итоги':'Следующий вопрос'):'<p>Продолжит ведущий комнаты.</p>'}</section>`;
}
function finished() {
 const sorted=[...state.teams].sort((a,b)=>sum(b)-sum(a));
 const single=sorted.length===1;
 return `<section class="box"><p class="kicker">Квиз завершён</p><h2>${single?'Результат команды «'+esc(sorted[0].name)+'»':'Итоги команд'}</h2>
 ${single?`<p class="result-number">${sum(sorted[0])} из ${state.total}</p>`:''}
 ${sorted.map(t=>`<div class="label-row">${single?'':`<h3>${sorted.findIndex(x=>sum(x)===sum(t))+1} место · ${esc(t.name)} · ${sum(t)} из ${state.total}</h3>`}
 <ul class="team-list">${t.points.map((n,i)=>`<li>${state.rounds[i]} <b>${n} из 4</b></li>`).join('')}</ul></div>`).join('')}
 <p><a href="/quiz">Вернуться к квизу</a></p></section>`;
}
function render() {
 const focused=document.activeElement, focus=focused?.id, pos=focused?.selectionStart;
 root.innerHTML=`<div class="top"><h1>Квиз</h1><span>Комната <b class="code">${state.code}</b></span></div>`+
 (state.phase==='lobby'?lobby():state.phase==='finished'?finished():`<div class="play-grid"><div>${claimBox()}${state.phase==='review'?review():active()}</div><aside>${scoreBoard()}${participants()}</aside></div>`);
 for(const [id,value] of drafts) {
  if(id==='radio') {for(const radio of root.querySelectorAll('[name=answer]')) radio.checked=radio.value===value;}
  else {const input=document.getElementById(id);if(input && (input.tagName!=='SELECT'||[...input.options].some(o=>o.value===value)))input.value=value;}
 }
 const next=document.getElementById(focus);
 if(next){next.focus({preventScroll:true});if(next.tagName==='INPUT'&&typeof pos==='number')next.setSelectionRange(pos,pos);}
}
function accept(s) {
 if(state && s.version<=state.version)return;
 if(!state||s.phase!==state.phase||s.index!==state.index||s.team!==state.team)drafts.clear();
 state=s;render();
}
async function post(path,body) {
 const response=await fetch('/api/quiz'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw Error(data.error);return data;
}
async function enter(code) {
 const s=await post(code?'/'+encodeURIComponent(code)+'/join':'',{});
 history.replaceState(null,'','/quiz?room='+s.code);accept(s);
 stream?.close();stream=new EventSource('/api/quiz/'+s.code+'/events');
 stream.onmessage=e=>accept(JSON.parse(e.data));
 stream.onopen=()=>$('#connection').textContent='● В комнате';
 stream.onerror=()=>$('#connection').textContent='Переподключение…';
}
async function run(work) {
 if(busy)return;busy=true;info('');
 try {await work();}catch(e){info(e.message||'Ошибка связи');}finally{busy=false;}
}
const act=(type,body={},clear=[])=>run(async()=>{
 const s=await post('/'+state.code+'/action',{type,index:state.index,...body});
 for(const id of clear){drafts.delete(id);const el=document.getElementById(id);if(el?.tagName==='INPUT')el.value='';}
 accept(s);
});
root.addEventListener('input',e=>{const el=e.target;if(el.name==='answer')drafts.set('radio',el.value);else if(el.id)drafts.set(el.id,el.value);});
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.remove)return act('remove',{player:b.dataset.remove});
 if(b.dataset.offline)return act('offlineSkip',{team:b.dataset.offline});
 if(b.dataset.do==='create')return run(()=>enter());
 if(b.dataset.do==='copy')return run(async()=>{const el=$('#invite');el.select();try{await navigator.clipboard.writeText(el.value);info('Ссылка скопирована');}catch{info('Ссылка выделена. Скопируйте её для друзей.');}});
 if(b.dataset.do)act(b.dataset.do);
});
root.addEventListener('submit',e=>{
 e.preventDefault();
 switch(e.target.id){
 case 'join':return run(()=>enter($('#code').value.trim().toUpperCase()));
 case 'add':return act('add',{name:$('#name').value},['name']);
 case 'new-team':return act('team',{name:$('#team-name').value},['team-name','team']);
 case 'choose-team':return act('team',{team:$('#team').value},['team']);
 case 'choose-captain':return act('captain',{player:$('#captain').value},['captain']);
 case 'claim':return act('claim',{player:$('#successor').value});
 case 'idea-form':return act('idea',{player:$('#author').value,text:$('#idea').value},['idea']);
 case 'answer-form':return act('answer',{text:state.question.options?root.querySelector('[name=answer]:checked').value:$('#text-answer').value});
 }
});
home();
const code=new URLSearchParams(location.search).get('room');
if(code)run(()=>enter(code.toUpperCase()));
