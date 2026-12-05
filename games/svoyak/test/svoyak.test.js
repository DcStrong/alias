import test from 'node:test';
import assert from 'node:assert/strict';
import {Svoyak} from '../svoyak.js';

function setup() {
  let now = 1000;
  const game = new Svoyak({now: () => now});
  const room = game.create();
  const host = game.join(room), a = game.join(room), b = game.join(room);
  host.connections = a.connections = b.connections = 1;
  const act = (who, type, body = {}) => game.action(room, who, {step: room.step, type, ...body});
  const view = who => game.view(room, who);
  return {game, room, host, a, b, act, view,
    disconnect(who) { who.connections = 0; who.disconnectedAt = now; },
    advance(ms) { now += ms; return game.tick(room); }};
}

test('Ведущий занимает отдельное место, для старта нужны два подключённых игрока', () => {
  const {room, host, a, b, act, view} = setup();
  assert.equal(view(host).you, undefined);
  assert.equal(room.players.length, 2);
  assert.throws(() => act(a, 'start'));
  b.connections = 0;
  assert.throws(() => act(host, 'start'));
  b.connections = 1;
  act(b, 'name', {name: 'Катя'});
  act(host, 'start');
  assert.equal(view(host).players[1].name, 'Катя');
  assert.throws(() => act(a, 'pick', {cell: 0}));
});

test('Первое нажатие, устный ответ, штраф ниже нуля и одна попытка на игрока', () => {
  const {game, room, host, a, b, act, view, advance} = setup();
  act(host, 'start');
  act(host, 'pick', {cell: 0});
  assert.equal(view(host).question.answer, 'Луна');
  assert.equal(view(a).question.answer, undefined);
  assert.throws(() => act(host, 'buzz'));
  const simultaneous = {type: 'buzz', step: room.step};
  game.action(room, a, simultaneous);
  assert.throws(() => game.action(room, b, simultaneous));
  assert.equal(view(b).responder, view(a).you);
  assert.equal(advance(90_000), false);
  assert.throws(() => act(a, 'answer', {text: 'Луна'}));
  assert.throws(() => act(a, 'judge', {correct: true}));
  assert.throws(() => act(host, 'judge', {correct: 'нет'}));
  const verdict = {step: room.step, type: 'judge', correct: false};
  game.action(room, host, verdict);
  assert.deepEqual(room.players.map(p => p.score), [-100, 0]);
  assert.throws(() => game.action(room, host, verdict));
  assert.equal(view(b).question.answer, undefined);
  assert.throws(() => act(a, 'buzz'));
  advance(19_999);
  act(b, 'buzz');
  assert.equal(game.join(room, b.token), b);
  assert.equal(view(b).question.answer, undefined);
  act(host, 'judge', {correct: true});
  assert.deepEqual(room.players.map(p => p.score), [-100, 100]);
  assert.equal(view(a).question.answer, 'Луна');
  assert.equal(advance(90_000), false);
  assert.throws(() => act(b, 'next'));
  act(host, 'next');
  assert.throws(() => act(host, 'pick', {cell: 0}));
});

test('После двух ошибок вопрос закрывается, оба счёта отрицательные', () => {
  const {host, a, b, act, room} = setup();
  act(host, 'start');
  act(host, 'pick', {cell: 7});
  for (const player of [a, b]) {
    act(player, 'buzz');
    act(host, 'judge', {correct: false});
  }
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(room.players.map(p => p.score), [-800, -800]);
});

test('Пауза сохраняет оставшееся время, роль ведущего и право отвечающего', () => {
  const {game, room, host, a, b, act, view, advance, disconnect} = setup();
  act(host, 'start');
  act(host, 'pick', {cell: 2});
  advance(7500);
  disconnect(host);
  assert.equal(view(b).paused, true);
  assert.equal(view(a).deadline, null);
  advance(60_000);
  assert.throws(() => act(a, 'buzz'));
  assert.equal(view(a).host, false);
  assert.equal(view(a).question.answer, undefined);
  assert.equal(game.join(room, host.token), host);
  host.connections = 1;
  const resumed = view(host);
  assert.equal(resumed.deadline - resumed.serverNow, 12_500);
  advance(12_499);
  act(b, 'buzz');
  disconnect(host);
  advance(60_000);
  assert.equal(view(b).paused, true);
  host.connections = 1;
  assert.equal(view(host).responder, view(b).you);
  act(host, 'judge', {correct: true});
});

test('В каждой теме восемь цен, после всех вопросов без нажатий итог 0 / 0', () => {
  const {room, host, a, act, view, advance} = setup();
  act(host, 'start');
  const board = view(host).board;
  const topics = new Set(board.map(c => c.topic));
  assert.ok(topics.size >= 7);
  for (const topic of topics) {
    assert.deepEqual(board.filter(c => c.topic === topic).map(c => c.value), [100,200,300,400,500,600,700,800]);
  }
  assert.ok(topics.has('Слова из эмоджи'));
  for (const cell of board) {
    act(host, 'pick', {cell: cell.id});
    assert.ok(view(host).question.answer);
    assert.ok(view(a).question.text);
    if (cell.topic === 'Слова из эмоджи') {
      assert.doesNotMatch(view(a).question.text, /[а-яa-z]/iu);
      assert.equal(view(a).question.answer, undefined);
      if (cell.value === 100) {
        assert.equal(view(a).question.text, '🌽🔥');
        assert.equal(view(host).question.answer, 'Попкорн');
      }
    }
    advance(20_000);
    assert.throws(() => act(a, 'buzz'));
    assert.equal(room.phase, 'reveal');
    act(host, 'next');
  }
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.players.map(p => p.score), [0, 0]);
});
