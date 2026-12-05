import {Svoyak} from './svoyak.js';

export default {
  id: 'svoyak',
  label: 'Свояк',
  path: '/svoyak',
  api: 'svoyak',
  create: options => new Svoyak(options),
  publicDir: new URL('./public/', import.meta.url),
  assets: ['svoyak.js', 'svoyak.css'],
  template: 'svoyak.html',
  head: () => ({
    title: 'Свояк · Скажи иначе',
    desc: 'Игра на скорость с друзьями онлайн',
    noindex: true,
  }),
};
