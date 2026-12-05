import {randomBytes, randomUUID} from 'node:crypto';
const fail = message => { throw new Error(message); };

export class RoomSessions {
  constructor({now = Date.now, graceMs = 15000} = {}) {
    this.now = now;
    this.graceMs = graceMs;
    this.rooms = new Map();
  }
  device(room, token) { return room.devices.find(d => d.token === token && !d.left) || fail('Войдите в комнату заново'); }
  create(initial = {}) {
    let code; do { code = randomBytes(4).toString('hex').slice(0,6).toUpperCase(); } while(this.rooms.has(code));
    const room = {code, devices:[], players:[], host:null, phase:'lobby', version:0, touched:this.now(), ...initial};
    this.rooms.set(code, room); return room;
  }
  join(room, token) {
    let d = room.devices.find(d => d.token === token && !d.left);
    if (!d) { if(room.phase !== 'lobby') fail('Партия уже началась. Дождитесь новой игры'); if(room.devices.filter(d=>!d.left).length>=12) fail('В комнате уже 12 устройств'); d={id:randomUUID(),token:randomBytes(24).toString('hex'),ready:false,connections:0,disconnectedAt:this.now()}; room.devices.push(d); }
    if(!room.host) room.host=d.id; return d;
  }
  host(room,d) { if(room.host!==d.id) fail('Это действие доступно ведущему'); }
}
