import {randomUUID} from 'node:crypto';
import {RoomSessions} from '../../platform/room-sessions.js';
import {chooseCategories, drawGame, perRound, total} from './quiz-pack.js';

const IDLE_MS = 10*60*1000;
const ensure = (condition, message) => { if (!condition) throw Error(message); };
const normalize = s => s.normalize('NFKC').toLowerCase().replaceAll('ё','е').trim().replace(/[.!?]+$/, '').trim().replace(/\s+/gu,' ');
const field = (value, limit) => {
  ensure(typeof value === 'string' && value.trim() && value.trim().length <= limit, 'Проверьте длину введённого текста.');
  return value.trim();
};
const teamRecord = (id,name) => ({id,name,captain:null,points:[]});
const device = (r,id) => r.devices.find(d=>d.id===id);
const members = (r,id) => r.players.filter(p=>device(r,p.device).team===id);
const teamOnline = (r,id) => members(r,id).some(p=>device(r,p.device).connections>0);
const ownPlayers = (r,d) => r.players.filter(p=>p.device===d.id);
const answerKey = q => q.correct ?? q.answers[0];
function beginQuestion(r,index) {
  r.index=index; r.phase='question'; r.entries=new Map(); r.ideas=new Map();
}
function startGame(r) {
  const selected=chooseCategories(r.appearances);
  r.rounds=selected.map(cat=>cat.title);
  r.deck=drawGame(r.history,selected); r.gameNumber++;
  for (const team of r.teams) team.points=r.rounds.map(()=>0);
  beginQuestion(r,0);
}
function advanceAfterReview(r) {
  r.reviewEndsAt=null;
  if (r.index===total-1) r.phase='finished';
  else beginQuestion(r,r.index+1);
}
function submit(r,t,answer,now) {
  ensure(!r.entries.has(t.id),'Ответ этой команды уже принят.');
  const q=r.deck[r.index];
  const correct=answer!==null && (q.options ? answer===answerKey(q) : q.answers.some(key=>normalize(key)===normalize(answer)));
  r.entries.set(t.id,{answer,correct});
  if (r.entries.size===r.teams.length) {
    for (const team of r.teams) if (r.entries.get(team.id).correct) team.points[Math.floor(r.index/perRound)]++;
    r.phase='review'; r.reviewEndsAt=now+10000;
  }
}

export class Quiz extends RoomSessions {
  create() {
    return super.create({lastActivity:this.now(),teams:[],history:new Map(),appearances:new Map(),rounds:[],deck:[],gameNumber:0,reviewEndsAt:null,index:-1,ideas:new Map(),entries:new Map()});
  }
  join(r,token) {
    const d=super.join(r,token);
    r.creator ??= d.id;
    r.lastActivity=this.now();
    return d;
  }
  close(r,reason) {
    r.phase='closed'; r.reason=reason; r.version++;
    this.rooms.delete(r.code);
  }
  expireIfIdle(r) {
    if(r.phase==='closed'||this.now()-r.lastActivity<IDLE_MS)return false;
    this.close(r,'Комната закрыта после 10 минут без действий.');
    return true;
  }
  captainAbsent(r,t) {
    const p=r.players.find(p=>p.id===t.captain);
    const d=p && device(r,p.device);
    return !!d && !d.connections && this.now()-d.disconnectedAt>=30000;
  }
  tick(r) {
    if(this.expireIfIdle(r))return true;
    let changed=false;
    if (r.phase==='review' && this.now()>=r.reviewEndsAt) {
      advanceAfterReview(r); changed=true;
    }
    const host=device(r,r.host);
    if (host && !host.connections && this.now()-host.disconnectedAt>=30000) {
      const replacement=r.devices.find(d=>d.connections && ownPlayers(r,d).length);
      if (replacement) {r.host=replacement.id; changed=true;}
    }
    for (const t of r.teams) {
      const absent=this.captainAbsent(r,t);
      if (absent!==!!t.absent) {t.absent=absent;changed=true;}
    }
    if (changed) r.version++;
    return changed;
  }
  lobbyAction(r,d,a) {
    switch (a.type) {
      case 'add': {
        const name=field(a.name,24);
        ensure(r.players.length<48,'В комнате уже 48 игроков.');
        ensure(!r.players.some(p=>normalize(p.name)===normalize(name)),'Это имя уже занято.');
        r.players.push({id:randomUUID(),device:d.id,name}); break;
      }
      case 'remove': {
        this.host(r,d);
        const p=r.players.find(p=>p.id===a.player);
        ensure(p,'Игрок не найден.');
        r.players=r.players.filter(other=>other!==p); break;
      }
      case 'createTeam': {
        this.host(r,d);
        const name=field(a.name,30);
        ensure(!r.teams.some(team=>normalize(team.name)===normalize(name)),'Команда с таким именем уже есть.');
        ensure(r.teams.length<24,'Слишком много команд.');
        r.teams.push(teamRecord(randomUUID(),name)); break;
      }
      case 'assignTeam': {
        this.host(r,d);
        const target=device(r,a.device);
        ensure(target && ownPlayers(r,target).length,'Участники этого устройства уже вышли.');
        ensure(r.teams.some(team=>team.id===a.team),'Выберите команду.');
        target.team=a.team; break;
      }
      case 'captain': {
        this.host(r,d);
        const team=r.teams.find(team=>team.id===a.team);
        ensure(team && members(r,team.id).some(p=>p.id===a.player),'Выберите игрока этой команды.');
        team.captain=a.player; break;
      }
      case 'start': {
        this.host(r,d);
        ensure(ownPlayers(r,d).length,'Добавьте своё имя перед стартом.');
        ensure(r.players.every(p=>device(r,p.device).team),'Распределите всех участников по командам.');
        const active=r.teams.filter(team=>members(r,team.id).length);
        ensure(active.every(team=>members(r,team.id).some(p=>p.id===team.captain && device(r,p.device).connections)),'У каждой команды должен быть капитан в сети.');
        ensure(!r.devices.some(other=>other.connections && !ownPlayers(r,other).length),'Дождитесь, пока каждое подключённое устройство добавит игроков.');
        r.teams=active; startGame(r); break;
      }
      default: throw Error('Это действие пока недоступно.');
    }
    for (const team of r.teams) {
      if (team.captain && !members(r,team.id).some(p=>p.id===team.captain)) team.captain=null;
    }
  }
  action(r,d,a) {
    ensure(r.phase!=='closed','Комната уже закрыта.');
    if(a.type==='closeRoom'){
      ensure(r.creator===d.id,'Закрыть комнату может её создатель.');
      this.close(r,'Создатель закрыл комнату.'); return;
    }
    const t=r.teams.find(team=>team.id===d.team);
    if (r.phase==='lobby') this.lobbyAction(r,d,a);
    else {
      ensure(ownPlayers(r,d).length && t,'Вы не входите в состав партии.');
      ensure(a.index===r.index,'На экране уже другой вопрос.');
      ensure(a.gameNumber===r.gameNumber || (a.gameNumber===undefined && r.gameNumber===1),'Эта партия уже закончилась.');
      if (a.type==='replay') {
        this.host(r,d); ensure(r.phase==='finished','Сначала завершите текущую партию.');
        startGame(r);
      } else if (a.type==='next') {
        this.host(r,d); ensure(r.phase==='review','Сначала дождитесь всех команд.');
        advanceAfterReview(r);
      } else if (a.type==='claim') {
        const p=ownPlayers(r,d).find(p=>p.id===a.player);
        ensure(this.captainAbsent(r,t) && p && d.connections,'Роль капитана пока занята.');
        t.captain=p.id;
      } else {
        ensure(r.phase==='question','Приём ответов закрыт.');
        if (a.type==='offlineSkip') {
          this.host(r,d);
          const target=r.teams.find(team=>team.id===a.team);
          ensure(target && !teamOnline(r,target.id),'Эта команда в сети.');
          submit(r,target,null,this.now());
        } else {
          ensure(!r.entries.has(t.id),'Ответ команды уже принят.');
          if (a.type==='idea') {
            const author=ownPlayers(r,d).find(p=>p.id===a.player);
            ensure(author,'Выберите своё имя.');
            r.ideas.set(author.id,{team:t.id,author:author.name,text:field(a.text,240)});
          } else {
            ensure(ownPlayers(r,d).some(p=>p.id===t.captain),'Ответ сдаёт капитан.');
            ensure(a.type==='answer'||a.type==='skip','Неизвестное действие.');
            const value=a.type==='skip'?null:field(a.text,160);
            if (value!==null && r.deck[r.index].options) ensure(r.deck[r.index].options.includes(value),'Выберите один из вариантов.');
            submit(r,t,value,this.now());
          }
        }
      }
    }
    r.version++; r.lastActivity=r.touched=this.now();
  }
  view(r,d) {
    if(r.phase==='closed')return {code:r.code,version:r.version,phase:'closed',reason:r.reason};
    const local=ownPlayers(r,d);
    const mine=local.length?r.teams.find(t=>t.id===d.team):null;
    const q=r.deck[r.index], revealed=['review','finished'].includes(r.phase);
    return {code:r.code,version:r.version,phase:r.phase,host:r.host===d.id,canClose:r.creator===d.id,team:d.team,
      reviewEndsAt:r.reviewEndsAt,serverNow:this.now(),
      localNames:r.phase==='lobby'?local.map(p=>p.name):undefined,
      seats:r.phase==='lobby' && r.host===d.id ? r.devices.map(owner=>({
        id:owner.id,team:owner.team,online:!!owner.connections,
        players:ownPlayers(r,owner).map(p=>({id:p.id,name:p.name}))
      })) : undefined,
      local:local.map(p=>p.id),index:r.index,rounds:r.rounds,total,perRound,gameNumber:r.gameNumber,
      teams:r.teams.map(t=>({id:t.id,name:t.name,captain:t.captain,online:teamOnline(r,t.id),points:t.points,
        players:members(r,t.id).map(p=>({id:p.id,name:p.name,online:!!device(r,p.device).connections})),
        submitted:r.entries.has(t.id),result:revealed?r.entries.get(t.id):undefined})),
      question:q && {text:q.text,options:q.options,image:q.image,alt:q.alt},
      solution:q && revealed?{answer:answerKey(q),why:q.why}:undefined,
      mine:mine && {captain:local.some(p=>p.id===mine.captain),canClaim:this.captainAbsent(r,mine),
        ideas:[...r.ideas.values()].filter(i=>i.team===mine.id),entry:r.entries.has(mine.id)?{answer:r.entries.get(mine.id).answer}:null}};
  }
}
