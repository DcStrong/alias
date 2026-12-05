import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameServer} from '../../../platform/server.js';
import quiz from '../module.js';

async function fixture(t) {
 let now=1000;
 const {server,engines}=createGameServer([quiz],{now:()=>now});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port+'/api/quiz';
 const post=(path,cookie='',body={})=>fetch(url+path,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const ownerRes=await post('');
 const cookie=ownerRes.headers.get('set-cookie');
 assert.match(cookie,/HttpOnly/);assert.match(cookie,/Max-Age=\d+/);
 const owner=cookie.split(';')[0],{code}=await ownerRes.json(),base='/'+code;
 const guestRes=await post(base+'/join');
 const guest=guestRes.headers.get('set-cookie').split(';')[0];
 const engine=engines.get('quiz'), room=engine.rooms.get(code);
 return {url,post,base,owner,guest,engine,room,advance(ms){now+=ms;}};
}

test('Возврат открывает прежнюю сессию. Закрытие создателем завершает комнату и поток гостя',async t=>{
 const {url,post,base,owner,guest,engine,room}=await fixture(t);
 await post(base+'/action',owner,{type:'add',name:'Аня'});
 assert.equal((await post(base+'/resume')).status,403);
 assert.equal(room.devices.length,2);
 const resumed=await (await post(base+'/resume',owner)).json();
 assert.deepEqual(resumed.localNames,['Аня']);assert.equal(resumed.canClose,true);
 assert.equal((await post(base+'/action',guest,{type:'closeRoom'})).status,400);
 const stream=await fetch(url+base+'/events',{headers:{cookie:guest}});
 const terminal=stream.text();
 const result=await (await post(base+'/action',owner,{type:'closeRoom'})).json();
 assert.equal(result.phase,'closed');assert.equal(engine.rooms.size,0);
 assert.match(await terminal,/"phase":"closed"/);
 assert.equal((await post(base+'/join',guest)).status,404);
});

test('Комната закрывается через десять минут без действий даже с открытым SSE',async t=>{
 const {url,post,base,owner,guest,advance}=await fixture(t);
 const stream=await fetch(url+base+'/events',{headers:{cookie:owner}});
 const terminal=stream.text();
 advance(599999);
 await post(base+'/action',guest,{type:'add',name:'Лена'});
 advance(599999);
 assert.equal((await fetch(url+base+'/resume',{headers:{cookie:owner}})).status,200);
 advance(1);
 assert.equal((await post(base+'/resume',owner)).status,404);
 assert.match(await terminal,/10 минут/);
});

test('Возврат в середине партии сохраняет счёт, вопрос и капитана',async t=>{
 const {post,base,owner,engine,room,advance}=await fixture(t);
 const act=async(type,body={})=>{
  const res=await post(base+'/action',owner,{type,index:room.index,...body});
  assert.equal(res.status,200);return res.json();
 };
 const me=(await act('add',{name:'Ира'})).local[0];
 const team=(await act('createTeam',{name:'Друзья'})).teams[0].id;
 const d=room.devices[0];d.connections=1;
 await act('assignTeam',{team,device:d.id});await act('captain',{team,player:me});
 await act('start');await act('answer',{text:room.deck[0].correct ?? room.deck[0].answers[0]});await act('next');
 d.connections=0;advance(120000);engine.tick(room);
 const s=await (await post(base+'/resume',owner)).json();
 assert.equal(s.index,1);assert.equal(s.phase,'question');assert.equal(s.mine.captain,true);
 assert.equal(s.teams[0].points[0],1);assert.deepEqual(s.local,[me]);
});
