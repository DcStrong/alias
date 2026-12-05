import test from 'node:test';
import assert from 'node:assert/strict';
import {Svoyak} from '../svoyak.js';

function setup() {
  let now = 1000;
  const game = new Svoyak({now:() => now});
  const room = game.create();
  const a = game.join(room), b = game.join(room);
  a.connections = b.connections = 1;
  const act = (who,type,body={}) => game.action(room,who,{step:room.step,type,...body});
  act(a,'start');
  return {game,room,a,b,act, advance(ms) { now += ms; return game.tick(room); }};
}

test('Свояк: первое нажатие, одна попытка, перехват и однократное начисление', () => {
  const {game,room,a,b,act} = setup();
  assert.throws(() => act(b,'pick',{cell:0}));
  act(a,'pick',{cell:0});
  assert.equal(game.view(room,b).question.answer,undefined);
  const samePress = {type:'buzz',step:room.step};
  game.action(room,a,samePress);
  assert.throws(() => game.action(room,b,samePress));
  assert.throws(() => act(b,'answer',{text:'Луна'}));
  act(a,'answer',{text:'Марс'});
  assert.throws(() => act(a,'buzz'));
  act(b,'buzz');
  const reply = {type:'answer',step:room.step,text:'  ЛУНА! '};
  game.action(room,b,reply);
  assert.throws(() => game.action(room,b,reply));
  assert.equal(game.view(room,a).question.answer,'Луна');
  assert.deepEqual(room.players.map(p=>p.score),[-100,100]);
  act(b,'next');
  assert.throws(() => act(b,'pick',{cell:0}));
  assert.equal(game.join(room,b.token),b);
  assert.throws(() => game.join(room));
});

test('Свояк: дедлайны ответа и кнопки, авторазбор и смена отключившегося выбирающего', () => {
  const {room,a,b,act,advance} = setup();
  act(a,'pick',{cell:1}); act(a,'buzz');
  assert.equal(advance(20000),true);
  assert.equal(room.phase,'buzz'); assert.equal(room.players[0].score,-200);
  assert.equal(advance(20000),true);
  assert.equal(room.phase,'reveal');
  advance(10000); assert.equal(room.phase,'board');
  a.connections=0; a.disconnectedAt=51000;
  assert.equal(advance(14999),false); assert.equal(advance(1),true);
  act(b,'pick',{cell:2}); assert.equal(room.phase,'buzz');
});

test('Свояк: раунд заканчивается после девяти сыгранных ячеек', () => {
  const {room,a,act,advance} = setup();
  for(let id=0;id<9;id++) {
    act(a,'pick',{cell:id}); advance(20000); advance(10000);
  }
  assert.equal(room.phase,'finished');
  assert.deepEqual(room.players.map(p=>p.score),[0,0]);
  assert.throws(() => act(a,'pick',{cell:0}));
});
