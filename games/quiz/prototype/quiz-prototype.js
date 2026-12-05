// Три представления одного черновика раунда на /quiz?variant=cards|sheet|board.
const questions = [
  { topic: 'География', text: 'На карте какого города вам встретится государственная граница Ватикана?', options: ['Флоренция', 'Рим', 'Неаполь', 'Милан'], correct: 1, why: 'Ватикан — отдельное государство внутри Рима.' },
  { topic: 'Язык', text: 'Какое слово можно прочитать справа налево и получить то же слово?', options: ['Комок', 'Шалашик', 'Радарчик', 'Поворот'], correct: 0, why: 'У слова «комок» буквы попарно совпадают от краёв к центру. Такие слова называют палиндромами.' },
  { topic: 'Музыка', text: 'Пианист нажал все клавиши от до до следующего до включительно. Сколько чёрных клавиш он нажал?', options: ['Три', 'Четыре', 'Шесть', 'Пять'], correct: 3, why: 'В октаве чёрные клавиши образуют две группы — из двух и из трёх.' },
  { topic: 'Логика', text: 'Часы отбивают шесть ударов за пять секунд. Сколько секунд займут двенадцать ударов при том же темпе?', options: ['Десять', 'Двенадцать', 'Одиннадцать', 'Пятнадцать'], correct: 2, why: 'Между шестью ударами пять интервалов по секунде. Между двенадцатью ударами таких интервалов одиннадцать.' },
  { topic: 'Космос', text: 'На какой планете находится Большое красное пятно, которое астрономы наблюдают в телескоп?', options: ['Марс', 'Юпитер', 'Венера', 'Нептун'], correct: 1, why: 'Большое красное пятно — гигантский атмосферный вихрь на Юпитере.' },
  { topic: 'Геометрия', text: 'Куб покрасили снаружи и разрезали на 27 одинаковых кубиков. У скольких окрашена ровно одна грань?', options: ['Восемь', 'Двенадцать', 'Один', 'Шесть'], correct: 3, why: 'На каждой из шести граней большого куба есть один центральный кубик. У рёбер окрашены две стороны, в углах — три.' },
  { topic: 'Литература', text: 'Кого Маленький принц встретил на Земле и по его просьбе приручил?', options: ['Лиса', 'Удава', 'Барашка', 'Фонарщика'], correct: 0, why: 'В повести Антуана де Сент-Экзюпери именно Лис просит Маленького принца приручить его.' },
  { topic: 'Природа', text: 'Кто из этих животных кормит детёнышей молоком?', options: ['Морской конёк', 'Белая акула', 'Косатка', 'Морская черепаха'], correct: 2, why: 'Косатка относится к китообразным — это млекопитающие.' },
];
const views = {
  cards: { name: 'Карточки', hint: 'Открывайте по одному вопросу и обсуждайте его всей командой.' },
  sheet: { name: 'Бланк', hint: 'Все вопросы перед вами. Заполняйте бланк в удобном порядке.' },
  board: { name: 'Табло', hint: 'Выберите тему на табло, обсудите вопрос и вернитесь за следующей темой.' },
};
const keys = Object.keys(views);
const requested = new URL(location.href).searchParams.get('variant');
let variant = keys.includes(requested) ? requested : 'cards';
let phase = 'intro';
let current = 0;
let topicOpen = false;
let answers = questions.map(() => null);
const root = document.querySelector('#quiz');
const count = () => answers.filter(answer => answer !== null).length;
const num = i => String(i + 1).padStart(2, '0');
const button = (action, label, secondary = false, disabled = false) =>
  `<button data-action="${action}" class="${secondary ? 'secondary' : ''}" ${disabled ? 'disabled' : ''}>${label}</button>`;

function intro() {
  return `<div class="quiz-intro">
    <section><p class="quiz-kicker">Командная игра · Один экран</p><h1>Квиз</h1>
    <p class="quiz-lead">Восемь вопросов на кругозор и логику. Обсуждайте вслух и выбирайте один ответ вместе.</p>
    ${button('start', 'Начать раунд')}</section>
    <aside class="round-ticket"><span class="quiz-kicker">Раунд 01</span><h2>Разминка</h2>
    <dl><div><dt>Вопросов</dt><dd>8</dd></div><div><dt>За верный ответ</dt><dd>1 балл</dd></div><div><dt>Время</dt><dd>Без таймера</dd></div></dl>
    <p>Меняйте ответы до сдачи. В конце увидите общий счёт и разбор.</p></aside></div>
    <p class="view-hint"><strong>${views[variant].name}.</strong> ${views[variant].hint}</p>`;
}

function choices(i) {
  const q = questions[i];
  return `<fieldset class="quiz-question"><legend>${q.text}</legend><div class="choices">${q.options.map((option, j) =>
    `<label class="choice"><input type="radio" name="q${i}" value="${j}" data-answer="${i}" ${answers[i] === j ? 'checked' : ''}><span>${option}</span></label>`
  ).join('')}</div></fieldset>`;
}

function activeView() {
  const answered = count();
  const submit = button('submit', 'Сдать раунд', false, answered !== questions.length);
  const heading = `<div class="round-head"><div><p class="quiz-kicker">Раунд 01 · ${views[variant].name}</p><h1>Разминка</h1></div>
    <span class="counter" role="status">Ответов <b id="answered">${answered}</b> из ${questions.length}</span></div>`;
  if (variant === 'sheet') {
    return heading + `<div class="answer-sheet">${questions.map((q, i) =>
      `<section class="sheet-row"><div class="question-index">${num(i)} <small>${q.topic}</small></div>${choices(i)}</section>`
    ).join('')}</div><div class="quiz-actions">${submit}</div>`;
  }
  if (variant === 'board' && !topicOpen) {
    return heading + `<div class="topic-board">${questions.map((q, i) =>
      `<button class="topic-tile" data-topic="${i}"><small>Вопрос ${num(i)}</small><strong>${q.topic}</strong><span>${answers[i] === null ? 'Открыть →' : '✓ Ответ выбран'}</span></button>`
    ).join('')}</div><div class="quiz-actions">${submit}</div>`;
  }
  const nav = variant === 'board' ? button('board', 'К табло')
    : button('prev', 'Назад', true, current === 0) +
      (current < questions.length - 1 ? button('next', 'Дальше →') : submit);
  return heading + `<section class="question-card"><p class="quiz-kicker">${num(current)} / ${questions.length} · ${questions[current].topic}</p>
    ${choices(current)}<div class="quiz-actions">${nav}</div></section>`;
}

function results() {
  const score = questions.filter((q, i) => answers[i] === q.correct).length;
  return `<div class="round-head"><div><p class="quiz-kicker">Разминка · Итог команды</p>
    <h1>${score} из ${questions.length}</h1></div>${button('restart', 'Сыграть ещё раз', true)}</div>
    <h2>Разбор ответов</h2><ol class="quiz-review">${questions.map((q, i) => {
      const ok = answers[i] === q.correct;
      return `<li><span class="verdict ${ok ? 'right' : 'wrong'}">${ok ? '+1 · Верно' : '0 · Ошибка'}</span>
        <h3>${q.text}</h3><div>Ответ команды — <strong>${q.options[answers[i]]}</strong></div>
        ${ok ? '' : `<div>Верный ответ — <strong>${q.options[q.correct]}</strong></div>`}<p>${q.why}</p></li>`;
    }).join('')}</ol>`;
}

function render(focus = false) {
  document.querySelector('#view-name').textContent = views[variant].name;
  root.dataset.view = variant;
  root.innerHTML = phase === 'intro' ? intro() : phase === 'result' ? results() : activeView();
  if (focus) {
    const target = root.querySelector('legend, h1');
    const heading = root.querySelector('.question-card legend') || target;
    heading.tabIndex = -1;
    heading.focus();
  }
}

function switchView(step) {
  variant = keys[(keys.indexOf(variant) + step + keys.length) % keys.length];
  const url = new URL(location.href);
  url.searchParams.set('variant', variant);
  history.replaceState(null, '', url);
  topicOpen = false;
  render();
  if (phase === 'playing') root.scrollIntoView({block:'start'});
}
document.querySelector('#prev-view').onclick = () => switchView(-1);
document.querySelector('#next-view').onclick = () => switchView(1);
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    switchView(e.key === 'ArrowLeft' ? -1 : 1);
  }
});
root.addEventListener('change', e => {
  if (phase !== 'playing' || !e.target.matches('[data-answer]')) return;
  answers[Number(e.target.dataset.answer)] = Number(e.target.value);
  document.querySelector('#answered').textContent = count();
  const submit = root.querySelector('[data-action="submit"]');
  if (submit) submit.disabled = count() !== questions.length;
});
root.addEventListener('click', e => {
  const control = e.target.closest('button');
  if (!control || control.disabled) return;
  if (control.hasAttribute('data-topic')) {
    current = Number(control.dataset.topic);
    topicOpen = true;
  } else {
    switch (control.dataset.action) {
      case 'start': phase = 'playing'; break;
      case 'prev': current--; break;
      case 'next': current++; break;
      case 'board': topicOpen = false; break;
      case 'submit':
        if (count() !== questions.length) return;
        phase = 'result'; break;
      case 'restart':
        answers = questions.map(() => null);
        current = 0;
        topicOpen = false;
        phase = 'intro'; break;
      default: return;
    }
  }
  render(true);
});
render();
