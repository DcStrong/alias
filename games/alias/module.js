import {Game} from './game.js';
import {articles} from './articles.js';

export default {
  articles,
  id: 'alias',
  label: 'Скажи иначе',
  path: '/',
  api: 'rooms',
  create: options => new Game(options),
  usesAccount: true,
  publicDir: new URL('./public/', import.meta.url),
  assets: ['app.js', 'guesser.js', 'turns.js', 'alias.css'],
  template: 'index.html',
  head: url => ({
    title: 'Скажи иначе — игра в слова для друзей онлайн',
    noindex: url.searchParams.has('room'),
  }),
  preparePage(html, url) {
    return url.searchParams.has('room') ? html.replace('<main id="app">', '<main id="app" hidden>') : html;
  },
};
