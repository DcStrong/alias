import {randomUUID} from 'node:crypto';
import {RoomSessions} from '../../platform/room-sessions.js';

// Пакет остаётся на сервере. В представлении комнаты только открытый вопрос.
const topics = [
  ['Космос', [
    ['Как называется естественный спутник Земли?', 'Луна'],
    ['Какая планета проходит по орбите между Сатурном и Нептуном?', 'Уран'],
    ['Как называется точка орбиты, в которой планета ближе всего к Солнцу?', 'Перигелий'],
  ]],
  ['Слова', [
    ['Как называется часть речи, которая отвечает на вопросы «что делать?» и «что сделать?»?', 'Глагол'],
    ['Как называется слово, противоположное другому по значению?', 'Антоним'],
    ['Как называется слово вроде «радар», которое одинаково читается в обоих направлениях?', 'Палиндром', 'Палиндромон'],
  ]],
  ['Числа', [
    ['Сколько рёбер у куба? Ответьте числом.', '12', 'двенадцать'],
    ['Какое наименьшее простое число идёт после 30?', '31', 'тридцать один'],
    ['Сколько разных пар можно составить из шести человек? Порядок в паре не учитывается.', '15', 'пятнадцать'],
  ]],
];
const cells = topics.flatMap(([topic, row], i) => row.map(([text, answer, ...aliases], j) =>
  ({id: i * row.length + j, topic, value: (j + 1) * 100, text, answer, aliases})));
const normalize = s => s.normalize('NFKC').toLowerCase().replaceAll('ё', 'е').trim().replace(/[.!?]+$/, '').trim().replace(/\s+/g,' ');
const ensure = (ok, message) => { if (!ok) throw new Error(message); };
const online = (r, p) => r.devices.some(d => d.id === p.device && d.connections > 0);
const BUZZ_MS = 20000, ANSWER_MS = 20000, REVEAL_MS = 10000;

export class Svoyak extends RoomSessions {
  create() {
    return super.create({step:0, used:[], current:null, chooser:null, responder:null, attempted:[], notice:'', deadline:null});
  }
  join(r, token) {
    const d = super.join(r, token);
    if (r.phase === 'lobby' && !r.players.some(p => p.device === d.id)) {
      r.players.push({id:randomUUID(), device:d.id, name:'Игрок ' + (r.players.length + 1), score:0});
    }
    return d;
  }
  view(r, d) {
    const cell = cells[r.current];
    return {code:r.code, version:r.version, step:r.step, phase:r.phase, host:r.host === d.id,
      inviteOrigin:process.env.SVOYAK_INVITE_ORIGIN || undefined, you:r.players.find(p => p.device === d.id)?.id, chooser:r.chooser, responder:r.responder,
      players:r.players.map(p => ({id:p.id, name:p.name, score:p.score, online:online(r,p)})),
      board:cells.map(({id,topic,value}) => ({id,topic,value,used:r.used.includes(id)})),
      question:cell && {topic:cell.topic,value:cell.value,text:cell.text,
        answer:r.phase === 'reveal' || r.phase === 'finished' ? cell.answer : undefined},
      attempted:r.attempted, notice:r.notice, deadline:r.deadline, serverNow:this.now()};
  }
  changed(r) { r.step++; r.version++; r.touched = this.now(); }
  reveal(r) {
    r.phase = 'reveal'; r.responder = null; r.deadline = this.now() + REVEAL_MS;
  }
  afterReveal(r) {
    r.deadline = null;
    if (r.used.length === cells.length) { r.phase = 'finished'; return; }
    r.phase = 'board'; r.current = null; r.notice = '';
  }
  settle(r, correct, timedOut = false) {
    const player = r.players.find(p => p.id === r.responder);
    const value = cells[r.current].value;
    player.score += correct ? value : -value;
    r.notice = player.name + (correct ? ' отвечает верно' : timedOut ? ' не успевает ответить' : ' ошибается') + ' (' + (correct ? '+' : '−') + value + ').';
    r.responder = null;
    if (correct) { r.chooser = player.id; this.reveal(r); }
    else if (r.players.some(p => !r.attempted.includes(p.id) && online(r,p))) {
      r.phase = 'buzz'; r.deadline = this.now() + BUZZ_MS;
    } else this.reveal(r);
  }
  tick(r) {
    if (r.phase === 'lobby' || r.phase === 'board') {
      const owner = r.phase === 'lobby' ? r.host : r.players.find(p => p.id === r.chooser)?.device;
      const d = r.devices.find(device => device.id === owner);
      if (d && !d.connections && this.now() - d.disconnectedAt >= this.graceMs) {
        const next = r.players.find(p => online(r,p));
        if (next) {
          if (r.phase === 'lobby') r.host = next.device;
          else r.chooser = next.id;
          this.changed(r); return true;
        }
      }
    }
    if (r.deadline === null || this.now() < r.deadline) return false;
    if (r.phase === 'answer') this.settle(r,false,true);
    else if (r.phase === 'buzz') { r.notice = 'Время на кнопку вышло.'; this.reveal(r); }
    else if (r.phase === 'reveal') this.afterReveal(r);
    else return false;
    this.changed(r); return true;
  }
  action(r, d, a) {
    const me = r.players.find(p => p.device === d.id);
    ensure(me, 'Вы не участвуете в этом раунде.');
    ensure(r.step === a.step, 'Состояние игры изменилось. Проверьте табло.');
    switch (a.type) {
      case 'name': {
        ensure(r.phase === 'lobby', 'Имена выбирают до начала раунда.');
        const name = typeof a.name === 'string' ? a.name.trim() : '';
        ensure(name.length > 0 && name.length <= 24, 'Введите имя длиной до 24 символов.');
        ensure(!r.players.some(p => p.id !== me.id && normalize(p.name) === normalize(name)), 'Это имя уже занято.');
        me.name = name;
        break;
      }
      case 'start': {
        this.host(r,d);
        ensure(r.phase === 'lobby', 'Раунд уже начался.');
        const roster = r.players.filter(p => online(r,p));
        ensure(roster.length >= 2 && roster.includes(me), 'Для старта нужны два подключённых игрока.');
        r.players = roster; r.chooser = me.id; r.phase = 'board';
        break;
      }
      case 'pick': {
        ensure(r.phase === 'board' && r.chooser === me.id, 'Сейчас выбирает другой игрок.');
        ensure(Number.isInteger(a.cell) && cells[a.cell] && !r.used.includes(a.cell), 'Выберите свободную ячейку.');
        r.current = a.cell; r.used.push(a.cell); r.phase = 'buzz';
        r.attempted = []; r.notice = ''; r.deadline = this.now() + BUZZ_MS;
        break;
      }
      case 'buzz':
        ensure(r.phase === 'buzz' && !r.attempted.includes(me.id), 'Кнопка сейчас недоступна.');
        r.attempted.push(me.id); r.responder = me.id; r.phase = 'answer'; r.deadline = this.now() + ANSWER_MS;
        break;
      case 'answer': {
        ensure(r.phase === 'answer' && r.responder === me.id, 'Сейчас отвечает другой игрок.');
        ensure(typeof a.text === 'string' && a.text.trim() && a.text.length <= 100, 'Введите короткий ответ.');
        const q = cells[r.current];
        this.settle(r,[q.answer,...q.aliases].some(s => normalize(s) === normalize(a.text)));
        break;
      }
      case 'next':
        ensure(r.phase === 'reveal' && r.chooser === me.id, 'Дождитесь следующего вопроса.');
        this.afterReveal(r); break;
      default: throw new Error('Неизвестное действие.');
    }
    this.changed(r);
  }
}
