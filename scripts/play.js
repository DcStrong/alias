import {createGameServer} from '../platform/server.js';

const id = process.argv[2];
if (!/^[a-z][a-z0-9-]*$/.test(id ?? '')) throw new Error('Укажите каталог игры: npm run play -- quiz');
const {default: game} = await import(`../games/${id}/module.js`);
const {server} = createGameServer([game]);
server.listen(Number(process.env.PORT || 0), '127.0.0.1', () => {
  console.log(`${game.label}: http://127.0.0.1:${server.address().port}${game.path}`);
});
