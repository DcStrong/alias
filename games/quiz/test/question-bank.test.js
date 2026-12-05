import test from 'node:test';
import assert from 'node:assert/strict';
import {categories, chooseCategories, drawGame, perRound, roundCount, total, validateBank} from '../quiz-pack.js';

test('Полная ротация тем и вопросов в комнате', () => {
  for (const id of ['warm','logic','pictures','geo','culture','food','history','nature','tech','games']) {
    assert.ok(categories.find(cat => cat.id === id)?.questions.length >= 100, id);
  }
  const appearances = new Map(), history = new Map(), played = new Set();
  const stock = Math.min(...categories.map(cat => Math.floor(cat.questions.length/perRound)));
  const games = Math.floor(stock*categories.length/roundCount);
  for (let game = 0; game < games; game++) {
    const chosen = chooseCategories(appearances);
    assert.equal(new Set(chosen).size, roundCount);
    const counts = categories.map(cat => appearances.get(cat.id) ?? 0);
    assert.ok(Math.max(...counts)-Math.min(...counts) <= 1);
    const deck = drawGame(history,chosen);
    assert.equal(deck.length, total);
    for (const q of deck) {
      assert.ok(!played.has(q.id), q.id);
      played.add(q.id);
      if (q.options) assert.ok(q.options.includes(q.correct));
    }
  }
  assert.equal(played.size,games*total);
});

test('В логике и картинках смена чисел, рисунка или формулировки не создаёт новый замысел', () => {
  for (const id of ['logic','pictures']) {
    const cat = categories.find(c => c.id === id);
    assert.equal(cat.distinctConcepts,true);
    if (id === 'pictures') {
      assert.equal(new Set(cat.questions.map(q=>q.image)).size,cat.questions.length);
      assert.ok(cat.questions.every(q=>q.alt));
    }
    const original = {...cat.questions[0],text:'На рисунке 12 щенков. Сколько пар?'};
    const copy = {...original,id:'new-card',concept:'another-label',text:'На рисунке 20 щенков. Сколько пар?',image:'another-picture',alt:'Схема'};
    const check = () => validateBank([{...cat,questions:[original,copy,...cat.questions.slice(1,3)]}],()=>true);
    assert.throws(check,/шаблона/);
    copy.text='Совсем другая формулировка';copy.concept=original.concept;
    assert.throws(check,/способ решения/);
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
