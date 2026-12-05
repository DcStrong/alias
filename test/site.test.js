import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../server.js';
import {FOOTER_LINKS} from '../site.js';

test('подвал, страницы сайта, robots и sitemap доступны',async t=>{
 const publicOrigin='https://skazi-inache.ru';
 const {server}=createServer({publicOrigin:`${publicOrigin}/`});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));});
 const base=`http://127.0.0.1:${server.address().port}`;
 const index=await (await fetch(base+'/')).text();
 assert.match(index,/<meta name="description"/);assert.ok(!index.includes('<!--'));
 assert.match(index,/<main id="app">[\s\S]*?<h1>/);
 assert.match(index,/бесплатная онлайн-игра в слова для друзей/);
 assert.match(index,/<a href="\/rules">Правила игры<\/a>/);
 assert.ok(index.includes(`<link rel="canonical" href="${publicOrigin}/">`));
 assert.doesNotMatch(index,/noindex/);
 for(const [href,label] of FOOTER_LINKS){
  assert.ok(index.includes(`href="${href}"`),href);
  const r=await fetch(base+href);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);
  const body=await r.text();assert.ok(body.includes('<h1>'));assert.ok(body.includes(`href="${href}"`));assert.ok(label);
  assert.ok(body.includes(`<link rel="canonical" href="${publicOrigin}${href}">`),href);
  assert.doesNotMatch(body,/noindex/);
 }
 const campaign=await (await fetch(`${base}/?utm_source=example`)).text();
 assert.ok(campaign.includes(`<link rel="canonical" href="${publicOrigin}/">`));
 assert.doesNotMatch(campaign,/noindex/);
 for(const query of ['?room=ABCDEF','?utm_source=example&room=','?room=invalid']){
  const res=await fetch(`${base}/${query}`);
  assert.equal(res.status,200);
  const invitation=await res.text();
  assert.match(invitation,/<meta name="robots" content="noindex">/);
  assert.match(invitation,/<main id="app" hidden>/);
  assert.doesNotMatch(invitation,/rel="canonical"/);
 }
 const robots=await (await fetch(base+'/robots.txt')).text();
 assert.match(robots,/Disallow: \/api\//);
 assert.ok(robots.includes(`Sitemap: ${publicOrigin}/sitemap.xml`));
 const map=await (await fetch(base+'/sitemap.xml')).text();
 assert.ok(map.includes(`<loc>${publicOrigin}/privacy</loc>`));
 assert.doesNotMatch(map,/room=|\/login/);
 assert.equal((await fetch(base+'/favicon.svg')).status,200);
 assert.equal((await fetch(base+'/hints.js')).status,404,'Толкования не отдаются клиенту');
});
