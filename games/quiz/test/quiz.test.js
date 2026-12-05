import test from 'node:test';
import assert from 'node:assert/strict';
import {Quiz} from '../quiz.js';
import {pack} from '../quiz-pack.js';

function setup() {
  let now=1000;
  const game=new Quiz({now:()=>now}), room=game.create();
  function join(name) {
    const d=game.join(room);d.connections=1;
    act(d,'add',{name});return d;
  }
  function act(d,type,extra={}) {game.action(room,d,{index:room.index,type,...extra});}
  const a=join('Аня'), b=join('Борис');
  const view=d=>game.view(room,d);
  function team(name,devices) {
    act(a,'createTeam',{name});
    const id=room.teams.at(-1).id;
    for(const member of devices)act(a,'assignTeam',{team:id,device:member.id});
    act(a,'captain',{team:id,player:view(devices[0]).local[0]});
    return id;
  }
  team('Первые',[a,b]);
  return {game,room,a,b,join,act,view,team,advance(ms){now+=ms;game.tick(room);},drop(d){d.connections=0;d.disconnectedAt=now;}};
}

test('Квиз: одна команда на двух устройствах проходит 12 вопросов, одна сдача открывает разбор',()=>{
  const {room,a,b,act,view,game}=setup();
  act(a,'add',{name:'Ира'}); act(b,'add',{name:'Илья'});
  assert.equal(view(a).teams[0].players.length,4);
  act(a,'captain',{team:b.team,player:view(b).local[0]});
  act(a,'start');
  for(let index=0;index<pack.length;index++){
    assert.equal(view(a).phase,'question');assert.equal(view(a).solution,undefined);
    act(a,'idea',{player:view(a).local[1],text:'Версия команды'});
    assert.equal(view(b).mine.ideas[0].author,'Ира');
    assert.throws(()=>act(a,'answer',{text:'Ответ'}));
    assert.throws(()=>act(b,'idea',{player:view(a).local[0],text:'Чужое имя'}));
    const q=pack[index];
    act(b,'answer',{text:q.options?q.options[q.key]:q.answers[0].toUpperCase()+'!'});
    assert.equal(view(a).phase,'review');
    assert.equal(game.join(room,b.token),b);
    assert.deepEqual(view(a).teams,view(b).teams);
    assert.throws(()=>act(b,'answer',{text:'Повтор'}));
    assert.throws(()=>act(b,'next'));
    act(a,'next');
    if(index<11)assert.throws(()=>act(b,'skip',{index}));
  }
  assert.equal(room.phase,'finished');
  assert.deepEqual(view(b).teams[0].points,[4,4,4]);
});

test('Квиз: соперники не получают подсказку, решение, очки или текст сдачи до общего разбора',()=>{
  const {room,a,b,act,view,team}=setup();
  act(a,'add',{name:'Ира'});act(b,'add',{name:'Илья'});
  team('Синие',[b]);act(a,'start');
  act(b,'idea',{player:view(b).local[0],text:'секрет команды'});
  act(b,'answer',{text:pack[0].options[pack[0].key]});
  const rival=view(a);
  assert.equal(rival.phase,'question');
  assert.equal(rival.teams[1].submitted,true);
  assert.equal(rival.teams[1].result,undefined);
  assert.equal(rival.solution,undefined);
  assert.equal(rival.question.key,undefined);
  assert.equal(rival.question.why,undefined);
  assert.deepEqual(rival.teams[1].points,[0,0,0]);
  assert.ok(!JSON.stringify(rival).includes('секрет команды'));
  assert.equal(view(b).mine.entry.correct,undefined);
  assert.throws(()=>act(b,'skip'));
  act(a,'skip');
  assert.equal(room.phase,'review');assert.equal(view(a).teams[1].result.correct,true);
  assert.deepEqual(view(b).teams[1].points,[1,0,0]);
});

test('Квиз: возврат капитана, 30 секунд на передачу, смена ведущего и пропуск отключённой команды',()=>{
  const {room,game,a,b,join,act,view,advance,drop,team}=setup();
  const c=join('Катя');team('Третьи',[c]);act(a,'start');drop(a);advance(29999);
  const player=view(b).local[0];
  assert.throws(()=>act(b,'claim',{player}));assert.equal(game.join(room,a.token),a);
  a.connections=1;advance(2);assert.equal(view(b).mine.canClaim,false);
  drop(a);advance(30000);assert.equal(view(b).host,true);assert.equal(view(b).mine.canClaim,true);
  act(b,'claim',{player});assert.equal(view(b).mine.captain,true);
  assert.throws(()=>act(b,'offlineSkip',{team:view(c).team}));
  drop(c);act(b,'offlineSkip',{team:view(c).team});
  assert.equal(view(b).phase,'question');act(b,'skip');assert.equal(view(b).phase,'review');
  assert.throws(()=>act(b,'offlineSkip',{team:view(c).team}));
});

test('Квиз: составами управляет ведущий, одно устройство переходит целиком',()=>{
  const {a,b,act,view,team}=setup();
  act(a,'add',{name:'Ира'});
  assert.equal(view(b).seats,undefined);
  assert.throws(()=>act(b,'createTeam',{name:'Чужие'}));
  assert.throws(()=>act(b,'assignTeam',{team:a.team,device:a.id}));
  assert.throws(()=>act(b,'captain',{team:a.team,player:view(b).local[0]}));
  const first=a.team;
  team('Зелёные',[a]);
  assert.equal(view(a).teams[0].captain,null);
  assert.deepEqual(view(a).teams[1].players.map(p=>p.name),['Аня','Ира']);
  assert.throws(()=>act(a,'start'));
  act(a,'captain',{team:first,player:view(b).local[0]});
  act(a,'start');
});

test('Квиз: десять секунд от последней сдачи, ручной и автоматический переходы однократны',()=>{
  const {room,a,b,act,view,team,advance}=setup();
  team('Вторые',[b]);act(a,'start');act(a,'skip');
  advance(20000);assert.equal(room.phase,'question');assert.equal(view(a).reviewEndsAt,null);
  act(b,'skip');const end=view(a).reviewEndsAt;
  assert.equal(end,view(b).serverNow+10000);
  advance(9999);assert.equal(room.phase,'review');assert.equal(view(b).reviewEndsAt,end);
  act(a,'next');advance(1);assert.equal(room.index,1);assert.equal(room.phase,'question');
  for(let i=1;i<12;i++){
    act(a,'skip');act(b,'skip');advance(9999);assert.equal(room.phase,'review');
    advance(1);assert.equal(room.phase,i===11?'finished':'question');
    assert.throws(()=>act(a,'next',{index:i}));
  }
});
