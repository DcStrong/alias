import {randomUUID} from 'node:crypto';
import {RoomSessions} from '../../platform/room-sessions.js';
import {pack, rounds} from './quiz-pack.js';

const ensure = (condition, message) => { if (!condition) throw Error(message); };
const normalize = s => s.normalize('NFKC').toLowerCase().replaceAll('ё','е').trim().replace(/[.!?]+$/, '').trim().replace(/\s+/gu,' ');
const field = (value, limit) => {
  ensure(typeof value === 'string' && value.trim() && value.trim().length <= limit, 'Проверьте длину введённого текста.');
  return value.trim();
};
const teamRecord = (id,name) => ({id,name,captain:null,points:rounds.map(()=>0)});
const device = (r,id) => r.devices.find(d=>d.id===id);
const members = (r,id) => r.players.filter(p=>device(r,p.device).team===id);
const teamOnline = (r,id) => members(r,id).some(p=>device(r,p.device).connections>0);
const ownPlayers = (r,d) => r.players.filter(p=>p.device===d.id);
const answerKey = q => q.options ? q.options[q.key] : q.answers[0];
function assignCaptains(r) {
  for (const t of r.teams) {
    const people = members(r,t.id);
    if (!people.some(p=>p.id===t.captain)) t.captain = people[0]?.id ?? null;
  }
}
function beginQuestion(r,index) {
  r.index=index; r.phase='question'; r.entries=new Map(); r.ideas=new Map();
}
function submit(r,t,answer) {
  ensure(!r.entries.has(t.id),'Ответ этой команды уже принят.');
  const q=pack[r.index];
  const correct=answer!==null && (q.options ? answer===answerKey(q) : q.answers.some(key=>normalize(key)===normalize(answer)));
  r.entries.set(t.id,{answer,correct});
  if (r.entries.size===r.teams.length) {
    for (const team of r.teams) if (r.entries.get(team.id).correct) team.points[Math.floor(r.index/4)]++;
    r.phase='review';
  }
}

export class Quiz extends RoomSessions {
  create() {
    return super.create({teams:[teamRecord('one','Команда 1')],index:-1,ideas:new Map(),entries:new Map()});
  }
  join(r,token) {
    const d=super.join(r,token);
    d.team ??= 'one';
    return d;
  }
  captainAbsent(r,t) {
    const p=r.players.find(p=>p.id===t.captain);
    const d=p && device(r,p.device);
    return !!d && !d.connections && this.now()-d.disconnectedAt>=30000;
  }
  tick(r) {
    let changed=false;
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
  lobbyAction(r,d,a,t) {
    switch (a.type) {
      case 'add': {
        const name=field(a.name,24);
        ensure(r.players.length<48,'В комнате уже 48 игроков.');
        ensure(!r.players.some(p=>normalize(p.name)===normalize(name)),'Это имя уже занято.');
        r.players.push({id:randomUUID(),device:d.id,name}); break;
      }
      case 'remove': {
        const p=r.players.find(p=>p.id===a.player);
        ensure(p && (p.device===d.id || r.host===d.id),'Нельзя удалить этого игрока.');
        r.players=r.players.filter(other=>other!==p); break;
      }
      case 'team': {
        let target=r.teams.find(team=>team.id===a.team);
        if (a.name!==undefined) {
          const name=field(a.name,30);
          ensure(!r.teams.some(team=>normalize(team.name)===normalize(name)),'Команда с таким именем уже есть.');
          ensure(r.teams.length<24,'Слишком много команд.');
          target=teamRecord(randomUUID(),name); r.teams.push(target);
        }
        ensure(target,'Выберите команду.'); d.team=target.id;
        r.teams=r.teams.filter(team=>team.id==='one'||r.devices.some(owner=>owner.team===team.id)); break;
      }
      case 'captain': {
        const candidate=members(r,t.id).find(p=>p.id===a.player);
        ensure(ownPlayers(r,d).length && candidate,'Выберите участника своей команды.');
        t.captain=candidate.id; break;
      }
      case 'start': {
        this.host(r,d);
        ensure(ownPlayers(r,d).length,'Добавьте своё имя перед стартом.');
        const active=r.teams.filter(team=>members(r,team.id).length);
        ensure(active.every(team=>members(r,team.id).some(p=>p.id===team.captain && device(r,p.device).connections)),'У каждой команды должен быть капитан в сети.');
        ensure(!r.devices.some(other=>other.connections && !ownPlayers(r,other).length),'Дождитесь, пока каждое подключённое устройство добавит игроков.');
        r.teams=active; beginQuestion(r,0); break;
      }
      default: throw Error('Это действие пока недоступно.');
    }
    assignCaptains(r);
  }
  action(r,d,a) {
    const t=r.teams.find(team=>team.id===d.team);
    if (r.phase==='lobby') this.lobbyAction(r,d,a,t);
    else {
      ensure(ownPlayers(r,d).length && t,'Вы не входите в состав партии.');
      ensure(a.index===r.index,'На экране уже другой вопрос.');
      if (a.type==='next') {
        this.host(r,d); ensure(r.phase==='review','Сначала дождитесь всех команд.');
        if (r.index===pack.length-1) r.phase='finished';
        else beginQuestion(r,r.index+1);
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
          submit(r,target,null);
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
            if (value!==null && pack[r.index].options) ensure(pack[r.index].options.includes(value),'Выберите один из вариантов.');
            submit(r,t,value);
          }
        }
      }
    }
    r.version++; r.touched=this.now();
  }
  view(r,d) {
    const local=ownPlayers(r,d);
    const mine=local.length?r.teams.find(t=>t.id===d.team):null;
    const q=pack[r.index], revealed=['review','finished'].includes(r.phase);
    return {code:r.code,version:r.version,phase:r.phase,host:r.host===d.id,team:d.team,
      local:local.map(p=>p.id),index:r.index,rounds,total:pack.length,
      teams:r.teams.map(t=>({id:t.id,name:t.name,captain:t.captain,online:teamOnline(r,t.id),points:t.points,
        players:members(r,t.id).map(p=>({id:p.id,name:p.name,online:!!device(r,p.device).connections})),
        submitted:r.entries.has(t.id),result:revealed?r.entries.get(t.id):undefined})),
      question:q && {text:q.text,options:q.options,image:q.image,alt:q.alt},
      solution:q && revealed?{answer:answerKey(q),why:q.why}:undefined,
      mine:mine && {captain:local.some(p=>p.id===mine.captain),canClaim:this.captainAbsent(r,mine),
        ideas:[...r.ideas.values()].filter(i=>i.team===mine.id),entry:r.entries.has(mine.id)?{answer:r.entries.get(mine.id).answer}:null}};
  }
}
