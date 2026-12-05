import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {gameRegistry} from './game-registry.js';
import {page,headMarkup,modeNavigation,footerMarkup,robots,sitemap,FAVICON,PAGE_PATHS,FOOTER_LINKS} from '../site.js';

const sharedAssets = new Map([
 ['/style.css', new URL('../public/style.css', import.meta.url)],
 ['/login.js', new URL('../public/login.js', import.meta.url)],
 ['/public/html.js', new URL('../public/html.js', import.meta.url)],
]);
const types = {'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};

export function createGameServer(modules, options={}) {
 const {articles, pages, assets, rooms, engines} = gameRegistry(modules, options, sharedAssets,
  [...PAGE_PATHS, '/robots.txt', '/sitemap.xml', '/favicon.svg', '/login']);
 const infoPaths = [...articles.keys(), ...PAGE_PATHS];
 const footerLinks = FOOTER_LINKS.filter(([path]) => infoPaths.includes(path));
 const indexPaths = [...modules.filter(game => !game.head(new URL(game.path, 'http://localhost')).noindex).map(game => game.path), ...infoPaths];
 const streams=new Map(), auth=options.auth||null;
 const publicOrigin=options.publicOrigin?.replace(/\/$/,'');
 const broadcast=r=>{
  for(const [res,{room,d,mode}] of streams) {
   if(room!==r||res.writableEnded||res.destroyed)continue;
   res.write(`data: ${JSON.stringify(mode.view(r,d))}\n\n`);
   if(!mode.rooms.has(r.code))res.end();
  }
 };
 const server=http.createServer(async(req,res)=>{
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try {
   const url=new URL(req.url,'http://localhost');
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
   if(req.method==='POST') {
    if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return json(403,{error:'Недопустимый источник запроса'});
    if(!req.headers['content-type']?.startsWith('application/json'))return json(415,{error:'Нужен JSON'});
   }
   if(auth){let handled;try{handled=await auth.handle(req,res,url);}catch(error){console.error('auth',error);if(!res.headersSent)json(500,{error:'Ошибка сервера. Попробуйте позже'});return;}if(handled)return;}
   else if(url.pathname==='/api/me')return json(200,{account:null,providers:{discord:false,telegram:false}});
   if(req.method==='GET'&&!url.pathname.startsWith('/api/')) {
    const origin=publicOrigin||`${req.headers['x-forwarded-proto']==='https'||req.socket.encrypted?'https':'http'}://${String(req.headers.host||'localhost').replace(/[^\w.:-]/g,'')}`;
    const text=(type,body)=>{res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});return res.end(body);};
    const html=page(url.pathname, origin, articles.get(url.pathname), footerLinks);if(html)return text('text/html; charset=utf-8',html);
    if(url.pathname==='/robots.txt')return text('text/plain; charset=utf-8',robots(origin));
    if(url.pathname==='/sitemap.xml')return text('application/xml; charset=utf-8',sitemap(origin, indexPaths));
    if(url.pathname==='/favicon.svg')return text('image/svg+xml',FAVICON);
    const gamePage = pages.get(url.pathname);
    if (gamePage) {
     const template = await readFile(new URL(gamePage.template, gamePage.publicDir), 'utf8');
     const html = template.replace('<!--head-->', headMarkup({...gamePage.head(url), path:gamePage.path, origin}))
      .replace('<!--modes-->', modeNavigation(gamePage.path, modules))
      .replace('<!--footer-->', footerMarkup(footerLinks));
     return text('text/html; charset=utf-8', gamePage.preparePage?.(html, url) ?? html);
    }
    const asset = assets.get(url.pathname);
    if (asset) return text(types[extname(asset.pathname)] || 'application/octet-stream', await readFile(asset));
    if (url.pathname === '/' && modules.length === 1) {
     res.writeHead(302, {Location: modules[0].path + url.search});
     return res.end();
    }
    return json(404,{error:'Не найдено'});
   }
   let body={};if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192){json(413,{error:'Запрос слишком большой'});return;}}body=JSON.parse(raw||'{}');}
   const route=url.pathname.match(/^\/api\/([a-z0-9-]+)(?:\/([A-F0-9]{6})\/(join|resume|events|action))?$/);
   const entry = route && rooms.get(route[1]);
   if(!entry)return json(404,{error:'Не найдено'});
   const base='/api/'+route[1];
   const {module, engine:mode} = entry;
   const cookieName=module.id;
   const setDevice=(room,d)=>res.setHeader('Set-Cookie',`${cookieName}_${room.code}=${d.token}; HttpOnly; SameSite=Strict; Path=${base}/${room.code}${module.deviceCookieMaxAge ? '; Max-Age='+module.deviceCookieMaxAge : ''}${(req.socket.encrypted||process.env.COOKIE_SECURE==='true')?'; Secure':''}`);
   if(!route[2]&&req.method==='POST') {
    if(mode.rooms.size>=500)return json(503,{error:'Сервер заполнен'});
    const room=mode.create(),d=mode.join(room);setDevice(room,d);return json(201,mode.view(room,d));
   }
   const room=mode.rooms.get(route[2]);if(!room)return json(404,{error:'Комната не найдена или сервер был перезапущен'});
   if(mode.expireIfIdle?.(room)){
    broadcast(room);return json(404,{error:'Срок комнаты истёк'});
   }
   const token=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(`${cookieName}_${room.code}=`))?.split('=')[1];
   if(route[3]==='resume') {
    if(!room.devices.some(d=>!d.left && d.token===token))return json(403,{error:'Сессия устройства недоступна. Войдите по приглашению.'});
    if(req.method==='GET')return json(200,mode.view(room,mode.device(room,token)));
   }
   if((route[3]==='join'||route[3]==='resume')&&req.method==='POST') {
    const d=mode.join(room,token);setDevice(room,d);room.version++;broadcast(room);return json(200,mode.view(room,d));
   }
   const d=mode.device(room,token);
   if(route[3]==='events'&&req.method==='GET') {
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-store','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(': connected\n\n');
    streams.set(res,{room,d,mode});d.connections++;room.version++;room.touched=mode.now();broadcast(room);
    req.on('close',()=>{streams.delete(res);if(d.left)return;d.connections=Math.max(0,d.connections-1);if(!d.connections)d.disconnectedAt=mode.now();room.touched=mode.now();room.version++;broadcast(room);});return;
   }
   if(route[3]==='action'&&req.method==='POST') {if(mode.tick(room))broadcast(room);let account=null;if(module.usesAccount&&body.asAccount===true&&auth){try{account=await auth.account(req,res);}catch(error){console.error('auth',error);return json(500,{error:'Ошибка сервера. Попробуйте позже'});}}mode.action(room,d,body,{account:account&&auth.publicView(account)});broadcast(room);json(200,mode.view(room,d));if(d.left)for(const [stream,s]of streams)if(s.d===d)stream.end();return;}
   return json(405,{error:'Метод не поддерживается'});
  }catch(error){json(400,{error:error instanceof SyntaxError?'Некорректный JSON':error.message});}
 });
 const timer=setInterval(()=>{for(const mode of engines.values())for(const r of mode.rooms.values()){if(mode.tick(r))broadcast(r);if(!r.devices.some(d=>d.connections)&&mode.now()-r.touched>24*3600000)mode.rooms.delete(r.code);}for(const res of streams.keys())if(!res.writableEnded&&!res.destroyed)res.write(': heartbeat\n\n');},250);timer.unref();
 server.on('close',()=>{clearInterval(timer);for(const res of [...streams.keys()]){streams.delete(res);res.end();}});
 return {server, engines};
}
