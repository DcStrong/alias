import {randomInt} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';

const bankDir = new URL('./bank/', import.meta.url);
const imageDir = new URL('./public/quiz-images/', import.meta.url);
export const perRound = 4;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const filled = value => typeof value === 'string' && value.trim().length > 0;
const canonical = value => value.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/\s+/gu,' ').trim();

export function validateBank(categories, imageExists = id => existsSync(new URL(id + '.png', imageDir))) {
  const ids = new Set(), titles = new Set(), orders = new Set(), questionIds = new Set(), prompts = new Set();
  function requireValue(ok, location, message) {
    if (!ok) throw Error(`Банк квиза · ${location} · ${message}`);
  }
  requireValue(categories.length, 'bank', 'нет категорий');
  for (const cat of categories) {
    const check = (ok, message) => requireValue(ok, cat.id, message);
    check(filled(cat.id) && slug.test(cat.id) && !ids.has(cat.id), 'нужен уникальный ID категории');
    check(filled(cat.title) && !titles.has(canonical(cat.title)), 'нужно уникальное название');
    check(Number.isSafeInteger(cat.order) && cat.order > 0 && !orders.has(cat.order), 'нужен уникальный порядковый номер');
    check(Array.isArray(cat.questions) && cat.questions.length >= perRound, 'недостаточно вопросов для раунда');
    ids.add(cat.id); titles.add(canonical(cat.title)); orders.add(cat.order);
    const concepts = new Set(), templates = new Set();
    for (const q of cat.questions) {
      const valid = (ok, message) => requireValue(ok, cat.id + '/' + q.id, message);
      valid(filled(q.id) && slug.test(q.id) && !questionIds.has(q.id), 'нужен уникальный ID вопроса');
      valid(filled(q.text) && filled(q.why), 'нужны вопрос и разбор');
      if (cat.distinctConcepts) {
        valid(filled(q.concept) && slug.test(q.concept) && !concepts.has(q.concept), 'повторяется способ решения или отсутствует concept');
        const template = canonical(q.text).replace(/\d+/gu, '#');
        valid(!templates.has(template), 'повтор шаблона вопроса со сменой чисел или рисунка');
        concepts.add(q.concept);
        templates.add(template);
      }
      if (q.family !== undefined) valid(filled(q.family) && slug.test(q.family), 'проверьте группу похожих вопросов');
      const fingerprint = JSON.stringify([canonical(q.text), q.image ?? null]);
      valid(!prompts.has(fingerprint), 'вопрос уже есть');
      questionIds.add(q.id); prompts.add(fingerprint);
      if (q.correct !== undefined || q.distractors !== undefined) {
        valid(filled(q.correct) && Array.isArray(q.distractors) && q.distractors.length === 3 &&
          q.distractors.every(filled) && new Set([q.correct, ...q.distractors].map(canonical)).size === 4,
          'нужны правильный ответ и три разных отвлекающих варианта');
        valid(q.answers === undefined, 'выберите один формат ответа');
      } else {
        valid(Array.isArray(q.answers) && q.answers.length && q.answers.every(filled), 'нужны допустимые ответы');
      }
      if (q.image !== undefined) valid(filled(q.image) && slug.test(q.image) && filled(q.alt) && imageExists(q.image), 'проверьте PNG и его описание');
    }
  }
}

export const categories = readdirSync(bankDir).filter(name => name.endsWith('.json')).sort().map(name => {
  try { return JSON.parse(readFileSync(new URL(name, bankDir), 'utf8')); }
  catch (error) { throw Error(`Ошибка чтения games/quiz/bank/${name}`, {cause:error}); }
});
validateBank(categories);
categories.sort((a,b) => a.order-b.order);
export const roundCount = Math.min(5, categories.length);
export const total = roundCount * perRound;

function shuffled(values) {
  const result = [...values];
  for (let i=result.length-1; i>0; i--) {
    const j = randomInt(i+1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Shuffle first so categories with equal usage have a random tie-break.
export function chooseCategories(appearances) {
  const count = cat => appearances.get(cat.id) ?? 0;
  const chosen = shuffled(categories).sort((a,b) => count(a)-count(b)).slice(0, roundCount);
  for (const cat of chosen) appearances.set(cat.id, count(cat)+1);
  return chosen.sort((a,b) => a.order-b.order);
}

// Separate related puzzles whenever the remaining stock still offers a choice.
function pickQuestions(pool, count, previous = []) {
  const families = new Set(previous.map(q => q.family ?? q.id));
  const result = [], deferred = [];
  for (const q of shuffled(pool)) {
    const family = q.family ?? q.id;
    if (families.has(family)) deferred.push(q);
    else {
      families.add(family);
      result.push(q);
      if (result.length === count) return result;
    }
  }
  return result.concat(deferred.slice(0, count-result.length));
}

export function drawGame(history, bank) {
  return bank.flatMap(category => {
    const seen = history.get(category.id) ?? new Set();
    history.set(category.id, seen);
    const fresh = category.questions.filter(q => !seen.has(q.id));
    const picked = pickQuestions(fresh, perRound);
    if (picked.length < perRound) {
      seen.clear();
      // Finish the old cycle first, then exclude those same cards from this draw.
      const next = pickQuestions(category.questions.filter(q => !picked.includes(q)), perRound-picked.length, picked);
      picked.push(...next);
      next.forEach(q => seen.add(q.id));
    } else {
      picked.forEach(q => seen.add(q.id));
    }
    return picked.map(q => {
      if (!q.distractors) return q;
      return {...q, options:shuffled([q.correct, ...q.distractors])};
    });
  });
}
