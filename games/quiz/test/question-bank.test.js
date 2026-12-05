import test from 'node:test';
import assert from 'node:assert/strict';
import {categories, drawGame, perRound, validateBank} from '../quiz-pack.js';

test('В пяти стартовых категориях есть запас на 25 полных партий', () => {
  for (const id of ['warm','logic','pictures','geo','culture']) {
    const category = categories.find(c => c.id === id);
    assert.ok(category?.questions.length >= 100);
    if (id === 'pictures') assert.ok(category.questions.every(q => q.image && q.alt));
  }
  const history = new Map(), played = new Set();
  for (let game = 0; game < 25; game++) {
    const deck = drawGame(history, categories.filter(c => c.questions.length >= 100));
    for (const q of deck) {
      assert.ok(!played.has(q.id), q.id);
      played.add(q.id);
      if (q.options) assert.ok(q.options.includes(q.correct));
    }
  }
});

test('Добавочная категория из пяти карточек завершает цикл на границе партий', () => {
  const cat = {id:'extra', questions:Array.from({length:5}, (_,i) => ({id:'extra-'+i}))};
  const history = new Map(), first = drawGame(history,[cat]), second = drawGame(history,[cat]);
  assert.equal(first.length, perRound);
  assert.equal(new Set(second.map(q => q.id)).size, perRound);
  assert.ok(!first.includes(second[0]));
  assert.equal(new Set([...first,...second]).size, 5);
  assert.equal(history.get(cat.id).size, 3);
});

test('Похожие задачи разделяются, пока доступны разные группы', () => {
  const questions = Array.from({length:16}, (_,i) => ({id:'card-'+i,family:'theme-'+i%4}));
  const result = drawGame(new Map(), [{id:'extra',questions}]);
  assert.equal(new Set(result.map(q => q.family)).size, 4);
});

test('Проверка каталога обнаруживает дубли, неоднозначные варианты и отсутствующую иллюстрацию', () => {
  const sample = () => structuredClone({...categories.find(c => c.id === 'warm'),
    questions:categories.find(c => c.id === 'warm').questions.filter(q => q.correct).slice(0,4)});
  const mutations = [
    c => {c.questions[0].id = c.questions[1].id;},
    c => {c.questions[0].text = c.questions[1].text;},
    c => {c.questions[0].distractors[0] = c.questions[0].correct;},
    c => {c.questions[0].distractors.pop();},
    c => {c.questions[0].answers = ['лишний формат'];},
    c => {c.questions[0].image = 'missing'; c.questions[0].alt = 'Описание';},
    c => {c.questions[0].why = '';},
    c => {c.questions.pop();},
  ];
  for (const mutate of mutations) {
    const category = sample(); mutate(category);
    assert.throws(() => validateBank([category], () => false), /Банк квиза/);
  }
  assert.throws(() => validateBank([sample(),sample()]), /ID категории/);
});
