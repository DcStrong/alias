import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameServer} from '../platform/server.js';
import {StringDecoder} from 'node:string_decoder';
import {createServer} from '../server.js';
import alias from '../games/alias/module.js';
import quiz from '../games/quiz/module.js';
import svoyak from '../games/svoyak/module.js';

async function listen(t, {server}) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  return 'http://127.0.0.1:' + server.address().port;
}

function post(base, path, cookie, body = {}) {
  return fetch(base + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...(cookie && {cookie})},
    body: JSON.stringify(body),
  });
}

test('Основное приложение открывает три игры и выдаёт только публичные ресурсы', async t => {
  const base = await listen(t, createServer());
  for (const module of [alias, quiz, svoyak]) {
    const html = await (await fetch(base + module.path)).text();
    assert.ok(html.includes(`href="${module.path}" aria-current="page"`));
    for (const game of [alias, quiz, svoyak]) assert.ok(html.includes(`href="${game.path}"`));
    for (const asset of module.assets) assert.equal((await fetch(base + '/' + asset)).status, 200, asset);
    const created = await post(base, '/api/' + module.api);
    const {code} = await created.json();
    assert.equal(created.status, 201);
    assert.ok(created.headers.get('set-cookie').startsWith(module.id + '_' + code + '='));
    assert.ok(created.headers.get('set-cookie').includes(`Path=/api/${module.api}/${code}`));
  }
  for (const path of ['/questions.js', '/games/svoyak/questions.js', '/quiz-pack.js', '/games/quiz/quiz-pack.js']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.equal((await post(base, '/api/unknown-game')).status, 404);
});

for (const active of [alias, quiz, svoyak]) {
  test(`Изолированный запуск и браузерные зависимости: ${active.label}`, async t => {
    const base = await listen(t, createGameServer([active]));
    const home = await fetch(base);
    assert.equal(home.url, base + active.path);
    const html = await home.text();
    const seen = new Set();
    async function checkAsset(url) {
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const response = await fetch(url);
      assert.equal(response.status, 200, url.href);
      if (url.pathname.endsWith('.js')) {
        assert.match(response.headers.get('content-type'), /javascript/);
        const js = await response.text();
        for (const [,specifier] of js.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) {
          await checkAsset(new URL(specifier, url));
        }
      }
    }
    for (const [,path] of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
      await checkAsset(new URL(path, home.url));
    }
    assert.ok([...seen].some(href => href.endsWith('.js')));
    assert.equal((await fetch(base + '/rules')).status, active === alias ? 200 : 404);
    assert.equal((await post(base, '/api/' + active.api)).status, 201);
    for (const other of [alias, quiz, svoyak].filter(game => game !== active)) {
      assert.equal((await post(base, '/api/' + other.api)).status, 404);
      assert.equal((await fetch(base + '/' + other.assets[0])).status, 404);
    }
  });
}

test('Одинаковые коды в двух играх разделяют cookie, действия и события', async t => {
  const app = createGameServer([alias, quiz]);
  const base = await listen(t, app);
  // Force the legitimate collision that two independent random namespaces allow.
  const code = 'ABCDEF';
  for (const engine of app.engines.values()) {
    const room = engine.create();
    engine.rooms.delete(room.code);
    room.code = code;
    engine.rooms.set(code, room);
  }
  const aliasPath = '/api/rooms/' + code, quizPath = '/api/quiz/' + code;
  const join = async path => (await post(base, path + '/join')).headers.get('set-cookie').split(';')[0];
  const aliasCookie = await join(aliasPath), quizCookie = await join(quizPath);
  const event = async (path, cookie) => fetch(base + path + '/events', {headers:{cookie}});
  assert.equal((await event(aliasPath, quizCookie)).status, 400);
  assert.equal((await event(quizPath, aliasCookie)).status, 400);
  const stream = await event(quizPath, quizCookie);
  assert.match(stream.headers.get('content-type'), /event-stream/);
  const reader = stream.body.getReader();
  try {
    let buffer = '';
    const decoder = new StringDecoder('utf8');
    async function nextView() {
      while (true) {
        const end = buffer.indexOf('\n\n');
        if (end >= 0) {
          const message = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (message.startsWith('data: ')) return JSON.parse(message.slice(6));
        } else {
          const {value, done} = await reader.read();
          assert.ok(!done);
          buffer += decoder.write(value);
        }
      }
    }
    const before = await nextView();
    await join(aliasPath);
    assert.equal((await post(base, quizPath + '/action', aliasCookie, {type:'add', name:'Чужой'})).status, 400);
    assert.equal((await post(base, quizPath + '/action', quizCookie, {type:'add', name:'Ира'})).status, 200);
    const after = await nextView();
    assert.equal(after.version, before.version + 1);
    assert.deepEqual(after.localNames, ['Ира']);
    assert.equal(app.engines.get('alias').rooms.get(code).players.length, 0);
  } finally {
    await reader.cancel();
  }
});

test('Совпадающий путь страницы, ресурса или API обнаруживается при подключении игры', () => {
  for (const override of [{path:'/'}, {path:'/privacy'}, {assets:['turns.js']}, {assets:['style.css']}, {api:'rooms'}, {id:'alias'}]) {
    assert.throws(() => createGameServer([alias, {...quiz, ...override}]), /уже/);
  }
});
