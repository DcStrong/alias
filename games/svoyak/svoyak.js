import {randomUUID} from 'node:crypto';
import {RoomSessions} from '../../platform/room-sessions.js';
import {dealRound, publicBoard} from './round.js';

const BUZZ_MS = 20_000;
const ensure = (ok, message) => { if (!ok) throw new Error(message); };
const online = (room, player) => room.devices.some(d => d.id === player.device && d.connections > 0);
const nameKey = name => name.normalize('NFKC').toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ');

export class Svoyak extends RoomSessions {
  create() {
    return super.create({
      round: 0, cards: [], drawHistory: new Map(),
      step: 0, used: [], current: null, responder: null, attempted: [], notice: '',
      deadline: null, paused: false, lastDisconnect: null,
    });
  }

  join(room, token) {
    const device = super.join(room, token);
    if (room.phase === 'lobby' && room.host !== device.id && !room.players.some(p => p.device === device.id)) {
      room.players.push({id: randomUUID(), device: device.id, name: 'Игрок ' + (room.players.length + 1), score: 0});
    }
    return device;
  }

  changed(room) {
    room.step++;
    room.version++;
    room.touched = this.now();
  }

  // SSE updates connection counts before broadcasting a view, including on reconnect.
  syncHost(room) {
    if (room.phase === 'lobby' || room.phase === 'finished') return false;
    const host = room.devices.find(d => d.id === room.host);
    const paused = host.connections === 0;
    if (room.paused === paused && (paused || room.lastDisconnect === host.disconnectedAt)) return false;
    if (!paused && room.deadline !== null) {
      room.deadline += this.now() - host.disconnectedAt;
    }
    room.paused = paused;
    room.lastDisconnect = host.disconnectedAt;
    this.changed(room);
    return true;
  }

  view(room, device) {
    this.syncHost(room);
    const host = room.host === device.id;
    const cell = room.cards[room.current];
    return {
      code: room.code, version: room.version, step: room.step, phase: room.phase, round: room.round, host,
      inviteOrigin: process.env.SVOYAK_INVITE_ORIGIN || undefined,
      you: room.players.find(p => p.device === device.id)?.id,
      responder: room.responder, attempted: room.attempted, notice: room.notice, paused: room.paused,
      deadline: room.paused ? null : room.deadline, serverNow: this.now(),
      players: room.players.map(p => ({id: p.id, name: p.name, score: p.score, online: online(room, p)})),
      board: publicBoard(room.cards, room.used),
      question: cell && {
        topic: cell.topic, value: cell.value, text: cell.text, picture: cell.picture,
        answer: host || room.phase === 'reveal' ? cell.answer : undefined,
      },
    };
  }

  reveal(room) {
    room.phase = 'reveal';
    room.deadline = null;
  }

  openBuzz(room) {
    room.phase = 'buzz';
    room.deadline = this.now() + BUZZ_MS;
  }

  judge(room, correct) {
    const player = room.players.find(p => p.id === room.responder);
    const value = room.cards[room.current].value;
    player.score += correct ? value : -value;
    room.notice = player.name + (correct ? ' отвечает верно (+' : ' ошибается (−') + value + ').';
    room.responder = null;
    if (!correct && room.players.some(p => !room.attempted.includes(p.id) && online(room, p))) {
      this.openBuzz(room);
    } else {
      this.reveal(room);
    }
  }

  tick(room) {
    const changed = this.syncHost(room);
    if (room.paused || room.deadline === null || this.now() < room.deadline) return changed;
    room.notice = 'Время на кнопку вышло.';
    this.reveal(room);
    this.changed(room);
    return true;
  }

  action(room, device, action) {
    const me = room.players.find(p => p.device === device.id);
    this.tick(room);
    ensure(!room.paused, 'Игра на паузе. Ждём возвращения ведущего.');
    ensure(room.step === action.step, 'Состояние игры изменилось. Проверьте табло.');
    switch (action.type) {
      case 'name': {
        ensure(me && room.phase === 'lobby', 'Имена игроков выбирают до начала раунда.');
        const name = typeof action.name === 'string' ? action.name.trim() : '';
        ensure(name.length > 0 && name.length <= 24, 'Введите имя длиной до 24 символов.');
        ensure(!room.players.some(p => p.id !== me.id && nameKey(p.name) === nameKey(name)), 'Это имя уже занято.');
        me.name = name;
        break;
      }
      case 'start': {
        this.host(room, device);
        ensure(room.phase === 'lobby' || room.phase === 'finished', 'Раунд уже начался.');
        const roster = room.players.filter(p => online(room, p));
        ensure(device.connections && roster.length >= 2, 'Для старта нужны ведущий и два подключённых игрока.');
        if (room.phase === 'lobby') room.players = roster;
        for (const player of room.players) player.score = 0;
        room.cards = dealRound(room.drawHistory);
        room.round++;
        room.used = [];
        room.attempted = [];
        room.notice = '';
        room.lastDisconnect = device.disconnectedAt;
        room.phase = 'board';
        break;
      }
      case 'pick': {
        this.host(room, device);
        ensure(room.phase === 'board', 'Дождитесь открытия табло.');
        ensure(Number.isInteger(action.cell) && room.cards[action.cell] && !room.used.includes(action.cell), 'Выберите свободную ячейку.');
        room.current = action.cell;
        room.used.push(action.cell);
        room.attempted = [];
        room.notice = '';
        this.openBuzz(room);
        break;
      }
      case 'buzz':
        ensure(me && room.phase === 'buzz' && !room.attempted.includes(me.id), 'Кнопка сейчас недоступна.');
        room.attempted.push(me.id);
        room.responder = me.id;
        room.phase = 'answer';
        room.deadline = null;
        break;
      case 'judge':
        this.host(room, device);
        ensure(room.phase === 'answer' && typeof action.correct === 'boolean', 'Сейчас нельзя оценить ответ.');
        this.judge(room, action.correct);
        break;
      case 'next':
        this.host(room, device);
        ensure(room.phase === 'reveal', 'Дождитесь разбора ответа.');
        room.current = null;
        room.phase = room.used.length === room.cards.length ? 'finished' : 'board';
        break;
      default:
        throw new Error('Неизвестное действие.');
    }
    this.changed(room);
  }
}
