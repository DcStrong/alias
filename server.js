import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import alias from './games/alias/module.js';
import quiz from './games/quiz/module.js';
import svoyak from './games/svoyak/module.js';
import {authFromEnv} from './auth/config.js';
import {createGameServer} from './platform/server.js';

// Игры, доступные на основном сайте.
export function createServer(options = {}) {
  const {server, engines} = createGameServer([alias, quiz, svoyak], options);
  return {server, game: engines.get(alias.id)};
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const auth = await authFromEnv(process.env);
  const {server} = createServer({auth, publicOrigin: process.env.PUBLIC_ORIGIN});
  const host = process.env.HOST || '0.0.0.0';
  server.listen(Number(process.env.PORT || 3000), host, () => {
    console.log(`Alias: http://localhost:${server.address().port} (HOST=${host})`);
  });
}
