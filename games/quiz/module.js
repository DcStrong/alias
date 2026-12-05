import {categories, roundCount, total, perRound} from './quiz-pack.js';
import {escapeHtml} from '../../public/html.js';
import {Quiz} from './quiz.js';

const forms = {one:'вопрос', few:'вопроса', many:'вопросов'};
const plural = new Intl.PluralRules('ru');
const questionCount = n => n + ' ' + forms[plural.select(n)];
const images = new Set(categories.flatMap(cat => cat.questions.filter(q => q.image).map(q => 'quiz-images/' + q.image + '.png')));

export default {
  id: 'quiz',
  label: 'Квиз',
  path: '/quiz',
  api: 'quiz',
  deviceCookieMaxAge: 30*24*60*60,
  create: options => new Quiz(options),
  publicDir: new URL('./public/', import.meta.url),
  preparePage(html) {
    const titles=categories.map(cat=>escapeHtml(cat.title)).join(' · ');
    const program=`<h2>${questionCount(total)}</h2><p>${roundCount} раундов по ${questionCount(perRound)}. Темы чередуются между партиями.</p>
      <details><summary>Темы квиза (${categories.length})</summary><p>${titles}</p></details>`;
    return html.replace('<!--quiz-program-->', () => `<template id="quiz-program">${program}</template>`);
  },
  assets: ['quiz.js', 'quiz.css', ...images],
  template: 'quiz.html',
  head: () => ({
    title: 'Квиз · Скажи иначе',
    desc: 'Онлайн-квиз для друзей. Случайные вопросы для одной или нескольких команд.',
    noindex: true,
  }),
};
