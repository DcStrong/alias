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
  return {game,room,a,b,join,act,view,advance(ms){now+=ms;game.tick(room);},drop(d){d.connections=0;d.disconnectedAt=now;}};
}

test('Квиз: одна команда на двух устройствах проходит 12 вопросов, одна сдача открывает разбор',()=>{
  const {room,a,b,act,view,game}=setup();
  act(a,'add',{name:'Ира'}); act(b,'add',{name:'Илья'});
  assert.equal(view(a).teams[0].players.length,4);
  act(b,'captain',{player:view(b).local[0]});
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
  const {room,a,b,act,view}=setup();
  act(a,'add',{name:'Ира'});act(b,'add',{name:'Илья'});
  act(b,'team',{name:'Синие'});act(a,'start');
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
  const {room,game,a,b,join,act,view,advance,drop}=setup();
  const c=join('Катя');act(c,'team',{name:'Третьи'});act(a,'start');drop(a);advance(29999);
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

test('Квиз: смена команды перемещает всех игроков устройства и выбирает нового капитана',()=>{
  const {a,b,act,view}=setup();
  act(a,'add',{name:'Ира'});act(a,'team',{name:'Зелёные'});
  const [first,second]=view(a).teams;
  assert.equal(first.captain,view(b).local[0]);
  assert.deepEqual(second.players.map(p=>p.name),['Аня','Ира']);
  assert.throws(()=>act(b,'captain',{player:second.captain}));
  act(a,'team',{team:first.id});assert.equal(view(a).teams.length,1);
});
