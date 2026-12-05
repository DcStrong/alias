import {Quiz} from './quiz.js';

export default {
  id: 'quiz',
  label: 'Квиз',
  path: '/quiz',
  api: 'quiz',
  deviceCookieMaxAge: 30*24*60*60,
  create: options => new Quiz(options),
  publicDir: new URL('./public/', import.meta.url),
  assets: ['quiz.js', 'quiz.css', ...[1, 2, 3, 4].map(n => `quiz-images/${n}.png`)],
  template: 'quiz.html',
  head: () => ({
    title: 'Квиз · Скажи иначе',
    desc: 'Онлайн-квиз для друзей. Три раунда, одна или несколько команд.',
    noindex: true,
  }),
};
