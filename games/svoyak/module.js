import {Svoyak} from './svoyak.js';
import {boardCells} from './questions.js';
import {escapeHtml} from '../../public/html.js';

const preview = escapeHtml(JSON.stringify(boardCells));

export default {
  id: 'svoyak',
  label: 'Свояк',
  path: '/svoyak',
  api: 'svoyak',
  create: options => new Svoyak(options),
  publicDir: new URL('./public/', import.meta.url),
  assets: ['svoyak.js', 'svoyak.css'],
  template: 'svoyak.html',
  preparePage: html => html.replace('<!--board-data-->', () => preview),
  head: () => ({
    title: 'Свояк · Скажи иначе',
    desc: 'Игра на скорость с друзьями онлайн',
    noindex: true,
  }),
};
