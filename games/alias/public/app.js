import {escapeHtml as esc} from '../../../public/html.js';
import {guesserButtons,createCardSubmitter} from './guesser.js';
import {turnRoles,rotationEstimate,historyMarkup,settingsMarkup,createSettingsDraft} from './turns.js';
const app=document.querySelector('#app'), connection=document.querySelector('#connection');
const homeMarkup=app.innerHTML;
let state,events,busy=false,clockOffset=0,toastTimer,me=null,providers={};
const $=s=>document.querySelector(s);
const settingsDraft=createSettingsDraft();let settingsBaseline=null;
function toast(s){$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',5000);}
async function request(path,body){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error);return data;}
function accept(s){if(state&&s.version<state.version)return;if(s.phase!=='lobby'||state?.phase!=='lobby'||s.code!==state?.code||s.host!==s.you){settingsDraft.clear();settingsBaseline=null;}state=s;clockOffset=s.serverNow-Date.now();render();}
async function enter(code){try{accept(await request(`/api/rooms/${code}/join`,{}));attach();}catch(e){history.replaceState(null,'','/');state=null;home();toast(e.message);}}
function attach(){history.replaceState(null,'',`/?room=${state.code}`);renderAccount();events?.close();events=new EventSource(`/api/rooms/${state.code}/events`);events.onmessage=e=>accept(JSON.parse(e.data));events.onopen=()=>connection.textContent='● В комнате';events.onerror=()=>{connection.textContent='● Восстанавливаем связь…';};}
async function act(type,data={}){if(busy)return;busy=true;disableCardActions();try{const s=await request(`/api/rooms/${state.code}/action`,{type,version:state.version,...data});if(type==='leave'){events?.close();state=null;history.replaceState(null,'','/');home();connection.textContent='Можно играть локально';}else {if(['settings','endGame','restart','start'].includes(type)){settingsDraft.clear();settingsBaseline=null;}accept(s);}}catch(e){toast(e.message);}finally{busy=false;disableCardActions();}}
function currentCardIntent(){
 if(!state)return null;
 if(state.phase==='playing'&&state.card)return {type:'card',card:state.card.id};
 if(['summary','finished'].includes(state.phase)&&state.lastCard?.claimable)return {type:'awardLast',card:state.lastCard.id};
 return null;
}
const submitCard=createCardSubmitter({current:()=>busy?null:currentCardIntent(),send:act});
function disableCardActions(){app.querySelectorAll('[data-winner],[data-result],#award-last').forEach(button=>button.disabled=busy);}
// Enter repeats produce click events without a repeat flag: stop them at keydown.
app.addEventListener('keydown',event=>{if(event.repeat&&['Enter',' '].includes(event.key)&&event.target.closest('[data-winner],[data-result],#award-last'))event.preventDefault();});
function home(){
 connection.textContent='Можно играть локально';
 app.innerHTML=homeMarkup;
 $('#home-account').innerHTML=loginOffer();
 $('#create').onclick=async()=>{
  try {accept(await request('/api/rooms',{}));attach();}
  catch(error){toast(error.message);}
 };
 $('#join').onsubmit=event=>{
  event.preventDefault();
  enter($('#code').value.trim().toUpperCase());
 };
}
const rules=s=>s.mode==='pair'?'Вы играете вдвоём. За угаданное слово +1 в общий счёт пары. Объясняйте друг другу по очереди.':s.mode==='rotating'?'Сменные пары: угадывает только назначенный участник. За слово +1 каждому из пары. За полный цикл каждый объяснит каждому и угадает у каждого.':s.mode==='ffa'?'Каждый играет за себя. Угадывают все, кроме объясняющего. За слово +1 объясняющему и +1 первому угадавшему; объясняющий выбирает его имя.':'Объясняющий играет для своей команды. Угадывают только его товарищи по команде. За слово +1 команде. В каждой команде нужно хотя бы два игрока. Для двух или трёх людей выберите другой режим.';
function rosterList(players){return `<ul class="players">${players.map((p,index)=>`<li class="player">${p.avatar?`<img class="avatar-img" src="${esc(p.avatar)}" alt="">`:`<span class="avatar">${esc(p.name[0])}</span>`}<div class="grow"><strong>${esc(p.name)}</strong>${p.username?` <span class="subtle">@${esc(p.username)}</span>`:''}<div class="subtle ${p.online?'':'offline'}">${p.left?'Вышел':p.device===state.you?'На этом компьютере':p.online?'Онлайн':'Нет связи'}${p.device===state.host?' · ведущий':''}</div></div>${state.phase==='lobby'&&state.settings.mode==='teams'?`<select aria-label="Команда ${esc(p.name)}" class="teamselect" data-team="${p.id}" ${p.device!==state.you&&state.host!==state.you?'disabled':''}><option ${p.team==='A'?'selected':''}>A</option><option ${p.team==='B'?'selected':''}>B</option></select>`:''}${state.phase==='lobby'&&state.settings.mode==='teams'&&state.host===state.you?`<span class="team-order"><button class="secondary small" data-move="${p.id}" data-direction="up" aria-label="Поднять ${esc(p.name)} в команде ${p.team}" ${index===0?'disabled':''}>↑</button><button class="secondary small" data-move="${p.id}" data-direction="down" aria-label="Опустить ${esc(p.name)} в команде ${p.team}" ${index===players.length-1?'disabled':''}>↓</button></span>`:''}${state.phase==='lobby'&&(p.device===state.you||state.host===state.you)?`<button class="secondary small" data-remove="${p.id}" aria-label="Удалить ${esc(p.name)}">×</button>`:''}</li>`).join('')}</ul>`;}
function roster(){
 if(state.settings.mode!=='teams')return rosterList(state.players);
 return ['A','B'].map(team=>`<section class="team-roster"><h3>Команда ${team}</h3>${rosterList(state.players.filter(p=>p.team===team))}</section>`).join('');
}
function turnPreview(){
 if(state.settings.mode!=='teams')return '';
 const names=state.turnOrder.map(id=>state.players.find(p=>p.id===id)).filter(Boolean).map(p=>`${esc(p.name)} (${p.team})`);
 return `<div class="rule"><strong>Очередь в каждом круге</strong><br>${names.join(' → ')||'Добавьте игроков в команды.'}</div>`;
}
function scoreboard(){let entries=state.settings.mode==='pair'?[['Общий счёт пары',state.scores.pair||0]]:state.settings.mode==='teams'?['A','B'].map(t=>[`Команда ${t}`,state.scores[t]||0]):state.players.map(p=>[p.name,state.scores[p.id]||0]);entries.sort((a,b)=>b[1]-a[1]);return entries.map(([name,score])=>`<div class="player"><strong class="grow">${esc(name)}</strong><span class="score">${score}</span></div>`).join('');}
function render(){if(!state)return;
 if(settingsBaseline&&$('#settings'))settingsDraft.capture(Object.fromEntries(Object.keys(settingsBaseline).filter(id=>$('#'+id)).map(id=>[id,fieldValue($('#'+id))])),settingsBaseline);
const s=state.settings,host=state.host===state.you,active=state.players.find(p=>p.id===state.active),mine=active?.device===state.you;
 const selectedDifficulty=state.difficulties.find(d=>d.id===s.difficulty);
 const header=`<div class="roomhead"><div><div class="eyebrow">Приватная комната <span class="code">${state.code}</span></div><h1>${state.phase==='lobby'?'Все свои — можно начинать':state.phase==='finished'?'Хорошо поговорили!':`${s.mode==='rotating'?'Цикл':'Круг'} ${state.round} из ${s.mode==='rotating'?s.cycles:s.rounds}`}</h1><p class="subtle">Сложность: ${esc(selectedDifficulty.label)} · карточек в наборе: ${selectedDifficulty.count}</p></div><div class="row wrap"><button class="secondary small" id="copy">Скопировать ссылку</button>${host&&state.phase!=='lobby'?'<button class="secondary small" id="end-game">Завершить игру</button>':''}<button class="secondary small" id="leave">Выйти</button></div></div>`;
 let content;
 if(state.phase==='lobby')content=`<div class="grid"><section class="panel"><h2>Кто играет <span class="muted">/ ${state.players.length}</span></h2>${roster()}${turnPreview()}<form id="add" class="row" style="margin-top:20px"><input id="name" maxlength="24" placeholder="Имя игрока на этом компьютере" required aria-label="Имя игрока"><button>Добавить</button></form>${addMeMarkup()}<p class="subtle">Добавьте всех, кто сидит с вами. У каждого будет свой ход и свой результат.</p><div class="divider"></div><div class="row wrap"><button id="ready">${state.devices.find(d=>d.id===state.you)?.ready?'✓ Готовы · отменить':'Мы готовы'}</button>${host?'<button id="start" class="secondary">Начать партию</button>':''}</div>${host&&state.devices.some(d=>!d.online)?`<div class="divider"></div>${state.devices.filter(d=>!d.online).map(d=>`<p class="subtle">Нет связи: ${esc(state.players.filter(p=>p.device===d.id).map(p=>p.name).join(', ')||'Устройство без игроков')}</p><button class="secondary small" data-disconnect="${d.id}">Исключить после 15 секунд</button>`).join('')}`:''}<p class="subtle">Готовы устройства: ${state.devices.filter(d=>d.ready).length} из ${state.devices.length}. ${host?'Вы ведущий.':'Партию начнёт ведущий.'}</p></section><aside class="panel"><h2>Ваша игра</h2>${settingsMarkup(state)}<div class="divider"></div><div class="rule"><span id="mode-rules">${rules(s)}</span><br><span id="mode-count"></span> ${s.penalty?'Пропуск и нарушение: −1 объясняющему / его команде / паре.':'Пропуски и нарушения без штрафа.'}</div></aside></div>`;
 else {
  let stage='';
  if(state.phase==='handoff')stage=`<div class="center"><div class="eyebrow">Ход ${(state.turn||0)+1} из ${state.turnCount}</div>${turnRoles(state)}<div class="bigicon">↗</div><h2>Объясняет ${esc(active?.name)}</h2><p>${mine?'Передайте устройство объясняющему.<br>Остальным рядом с экраном нужно отвернуться.':'Ждём готовности объясняющего.<br>Дождитесь начала хода.'}</p><div class="rule">Слово появится только после подтверждения, одновременно с запуском таймера.</div>${mine?'<button id="begin" style="margin-top:24px">Я готов · показать слово</button>':''}</div>`;
  if(state.phase==='playing')stage=`<div class="row"><div class="grow"><div class="eyebrow">Объясняет</div><h2>${esc(active?.name)}</h2></div><div class="timer" id="timer"></div></div>${turnRoles(state)}${mine?`${state.paused?'<div class="wordcard"><div class="word">Пауза</div><p>Слово скрыто, таймер остановлен.</p></div>':`<div class="wordcard"><div class="subtle">Объясните, не называя</div><div class="word">${esc(state.card?.word)}</div>${state.card?.hint?`<p class="hint">${esc(state.card.word)} — ${esc(state.card.hint)}</p>`:''}</div>`}${state.paused?'':`${s.mode==='ffa'?`<p>Кто первым угадал?</p>${guesserButtons(state.players,state.active)}<br>`:''}<div class="actions">${s.mode==='ffa'?'':'<button data-result="guess">✓ Угадано</button>'}<button class="secondary" data-result="skip">Пропуск ${s.penalty?'−1':''}</button><button class="danger" data-result="violation">Нарушение ${s.penalty?'−1':''}</button></div>`}`:`<div class="wordcard"><div class="word">${state.paused?'Пауза':'Слушайте…'}</div><p>${state.paused?'Таймер остановлен. Ход продолжит объясняющий или ведущий.':'Слово видит только объясняющий'}</p></div><div class="rule">${rules(s)}</div>`}${mine||host?`<div class="row" style="margin-top:16px"><button class="secondary" id="${state.paused?'resume':'pause'}">${state.paused?'▶ Продолжить':'❚❚ Пауза'}</button></div>`:''}`;
  if(state.phase==='summary')stage=`<div class="eyebrow">Ход завершён</div><h2>${esc(active?.name)} — итоги</h2><p>${esc(state.reason)}</p>${lastWordBlock()}${historyList()}${host?'<button id="next">Продолжить</button>':'<p>Следующий ход откроет ведущий.</p>'}`;
  if(state.phase==='finished')stage=`<div class="eyebrow">Партия завершена</div><h2>Партия сыграна. Счёт на табло.</h2><p>${esc(state.reason||'Запланированные круги завершены. Посмотрите итоговый счёт справа.')}</p>${lastWordBlock()}${historyList()}${host?'<button id="restart">Новая игра</button>':'<p>Новую игру создаст ведущий.</p>'}`;
  content=`<div class="grid"><section class="panel">${stage}${['playing','summary','finished'].includes(state.phase)?completedWordBlock():''}${host&&[active,state.players.find(p=>p.id===state.guesser)].filter(Boolean).some(p=>!p.online)&&['playing','handoff'].includes(state.phase)?'<div class="divider"></div><p class="subtle">Устройство участника хода отключено. Через 15 секунд можно завершить его ход.</p><button class="secondary" id="recover">Завершить отсутствующий ход</button>':''}</section><aside class="panel"><h2>Счёт партии</h2>${scoreboard()}<div class="divider"></div><h3>За столом</h3>${roster()}<p class="subtle">Общайтесь в своём звонке. Однокоренные слова и спорные ответы проверяют участники.${s.difficulty!=='basic'?' Словосочетание нужно угадать целиком; нельзя произносить его части.':''}</p></aside></div>`;
 }
 // Preserve unfinished forms across presence updates and reconnects.
 const drafts={};app.querySelectorAll('input,select').forEach(el=>{if(el.id)drafts[el.id]={value:el.value,focused:document.activeElement===el,start:el.selectionStart};});
 app.innerHTML=header+content;
 for(const [id,draft]of Object.entries(drafts)){const el=document.getElementById(id);if(el&&(id==='name'||draft.focused)){if(el.tagName==='INPUT')el.value=draft.value;if(draft.focused){el.focus();if(el.tagName==='INPUT')el.setSelectionRange(draft.start,draft.start);}}}
 for(const [id,value] of Object.entries(settingsDraft.values())){const el=$('#'+id);if(!el)continue;if(el.type==='checkbox')el.checked=value==='true';else el.value=value;}
 settingsBaseline=state.phase==='lobby'&&state.host===state.you?{...state.settings}:null;
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('Ссылка скопирована');}catch{toast(location.href);}};
 $('#leave').onclick=()=>{if(confirm('Выйти из комнаты? Ваши игроки покинут партию.'))act('leave');};
 if($('#end-game'))$('#end-game').onclick=()=>{if(confirm('Завершить игру? Результаты и незачтённое последнее слово будут потеряны. Все вернутся в лобби этой комнаты.'))act('endGame');};
 if($('#add-me'))$('#add-me').onclick=async()=>{const name=$('#name').value.trim();await act('addPlayer',{asAccount:true,...(name?{name}:{})});if(state.players.some(p=>p.linked&&p.device===state.you))$('#name').value='';};
 const bind=(id,type)=>{if($(id))$(id).onclick=()=>act(type);};for(const id of ['ready','start','begin','recover','pause','resume'])bind('#'+id,id);
 for(const type of ['next','restart'])if($('#'+type))$('#'+type).onclick=()=>{
  const discard=state.pendingLast&&(type==='restart'||state.turn+1<state.turnCount);
  if(!discard||confirm('Последнее слово ещё можно зачесть. Продолжить без этого очка?'))act(type,discard?{discardLast:true}:{});
 };

 if($('#add'))$('#add').onsubmit=async e=>{e.preventDefault();const name=$('#name').value;await act('addPlayer',{name});if(state.players.some(p=>p.name===name.trim()))$('#name').value='';};
 if($('#difficulty')){const describeDifficulty=()=>{const d=state.difficulties.find(d=>d.id===$('#difficulty').value);$('#difficulty-description').textContent=d.description+' Карточек в наборе: '+d.count+'. Сохраните правила перед стартом.';};$('#difficulty').onchange=()=>{describeDifficulty();if($('#hints-field'))$('#hints-field').hidden=$('#difficulty').value!=='hard';};describeDifficulty();if($('#hints-field'))$('#hints-field').hidden=$('#difficulty').value!=='hard';}
 if($('#settings'))$('#settings').onsubmit=e=>{e.preventDefault();act('settings',{mode:$('#mode').value,difficulty:$('#difficulty').value,seconds:+$('#seconds').value,rounds:+$('#rounds').value,cycles:+$('#cycles').value,penalty:+$('#penalty').value,hints:$('#difficulty').value==='hard'&&$('#hints')?.checked===true});};
 if($('#mode')){
  const updateMode=()=>{
   const rotating=$('#mode').value==='rotating';
   $('#rounds-field').hidden=rotating;$('#cycles-field').hidden=!rotating;
   $('#rotation-estimate').textContent=rotating?rotationEstimate(state.players.length,+$('#cycles').value,+$('#seconds').value):'';
   $('#mode-rules').textContent=rules({...s,mode:$('#mode').value});
   $('#mode-count').textContent=rotating?'':`Каждый объясняет ${$('#rounds').value} раз(а).`;
  };
  $('#mode').onchange=updateMode;$('#cycles').onchange=updateMode;$('#rounds').onchange=updateMode;$('#seconds').onchange=updateMode;updateMode();
 }
 app.querySelectorAll('[data-award]').forEach(button=>button.onclick=()=>act('setAward',{entry:button.dataset.award,awarded:button.dataset.awarded==='true'}));
 app.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>act('movePlayer',{player:b.dataset.move,direction:b.dataset.direction}));
 app.querySelectorAll('[data-disconnect]').forEach(b=>b.onclick=()=>act('removeDevice',{device:b.dataset.disconnect}));
 app.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>act('removePlayer',{player:b.dataset.remove}));app.querySelectorAll('[data-team]').forEach(b=>b.onchange=()=>act('team',{player:b.dataset.team,team:b.value}));
 // Capture the card rendered with these buttons, never read its replacement on click.
 const intent=currentCardIntent();
 app.querySelectorAll('[data-winner]').forEach(button=>button.onclick=event=>submitCard({...intent,...(intent?.type==='card'?{result:'guess'}:{}),winner:button.dataset.winner},event));
 app.querySelectorAll('[data-result]').forEach(button=>button.onclick=event=>submitCard({...intent,result:button.dataset.result},event));
 if($('#award-last'))$('#award-last').onclick=event=>submitCard(intent,event);
 disableCardActions();updateTimer();
}
function lastWordBlock(){const card=state.lastCard;return card?`<div class="wordcard"><div class="subtle">Последнее слово хода</div><div class="word">${esc(card.word)}</div>${card.hint?`<p class="hint">${esc(card.hint)}</p>`:''}<p class="subtle">${card.result==='guess'&&card.awarded===false?'Зачёт отменён':card.result==='unplayed'?'Время закончилось. Карточка не засчитана.':({guess:'Угадано',skip:'Пропуск',violation:'Нарушение'})[card.result]}</p>${card.claimable?`${state.settings.mode==='ffa'?`<p>Кто первым угадал?</p>${guesserButtons(state.players,card.explainer)}`:'<button id="award-last">Зачесть последнее слово · +1</button>'}`:''}</div>`:'';}
function completedWordBlock(){const card=state.lastCompleted;return card?`<div class="rule completed-word" aria-live="polite"><div class="subtle">${card.result==='guess'&&card.awarded===false?'Зачёт последнего слова отменён':card.result==='guess'?'Последнее угаданное слово':'Последнее пропущенное слово'}</div><strong>${esc(card.word)}</strong></div>`:'';}
function historyList(){return historyMarkup(state);}
function updateTimer(){if(!$('#timer'))return;$('#timer').textContent=state.paused?`${Math.ceil((state.pausedRemaining||0)/1000)} с · пауза`:`${Math.max(0,Math.ceil((state.deadline-Date.now()-clockOffset)/1000))} с`;}
function fieldValue(el){return el.type==='checkbox'?String(el.checked):el.value;}
function loginOffer(){return providers.discord||providers.telegram?(me?`<p class="subtle">Вы вошли как ${esc(me.displayName)}. В комнате нажмите «Добавить себя».</p>`:`<p class="subtle"><a href="/login">Войти через Discord или Telegram</a>, чтобы в игре были ваш ник и аватар. Или играйте как гость.</p>`):'';}
function addMeMarkup(){if(!me||state.players.some(p=>p.linked&&p.device===state.you))return '';return `<button type="button" class="secondary account-add" id="add-me">${me.avatar?`<img class="avatar-img small" src="${esc(me.avatar)}" alt="">`:''}Добавить себя: ${esc(me.displayName)}${me.username?' @'+esc(me.username):''}</button><p class="subtle">Чтобы играть под другим именем, впишите его в поле выше и нажмите эту кнопку.</p>`;}
function renderAccount(){const link=$('#account');if(!link)return;link.hidden=!(me||providers.discord||providers.telegram);link.href='/login?return='+encodeURIComponent(location.pathname+location.search);link.innerHTML=me?`${me.avatar?`<img class="avatar-img small" src="${esc(me.avatar)}" alt="">`:''}${esc(me.displayName)}`:'Войти';}
async function loadAccount(){
 try{const data=await (await fetch('/api/me')).json();me=data.account;providers=data.providers||{};}
 catch{me=null;}
 renderAccount();
 if(state)render();
 else if($('#home-account'))$('#home-account').innerHTML=loginOffer();
}
const code=new URLSearchParams(location.search).get('room')?.toUpperCase();
if(code&&/^[A-F0-9]{6}$/.test(code)) {
 app.innerHTML='';
 enter(code);
} else home();
app.hidden=false;
loadAccount();
setInterval(updateTimer,200);
