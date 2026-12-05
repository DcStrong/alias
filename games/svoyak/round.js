import {randomInt} from 'node:crypto';
import {topics} from './questions.js';

export const topicsPerRound = 5;
const names = [...topics.keys()];

// Each pool (topic names or alternatives at one price) has its own room-local history.
function draw(pool, count, history) {
  const {uses, previous} = history.get(pool) ?? {uses: new Map(), previous: new Set()};
  const ranked = pool.map(item => ({
    item, uses: uses.get(item) ?? 0, recent: previous.has(item), tie: randomInt(2 ** 30),
  }));
  ranked.sort((a, b) => a.uses - b.uses || a.recent - b.recent || a.tie - b.tie);
  const picked = ranked.slice(0, count).map(candidate => candidate.item);
  for (const item of picked) uses.set(item, (uses.get(item) ?? 0) + 1);
  history.set(pool, {uses, previous: new Set(picked)});
  return picked;
}

export function dealRound(history) {
  return draw(names, topicsPerRound, history).flatMap(topic =>
    topics.get(topic).map((variants, index) => {
      const [[text, answer, picture]] = draw(variants, 1, history);
      return {topic, value: (index + 1) * 100, text, answer, picture};
    })
  );
}

export function publicBoard(cards, used = []) {
  return cards.map(({topic, value}, id) => ({id, topic, value, used: used.includes(id)}));
}
