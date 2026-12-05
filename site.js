// Контактные данные для публичных страниц сайта.
export const SITE = Object.freeze({
  name: 'Скажи иначе',
  owner: 'Цымбалюк Илья',
  email: 'skazi-ina4e-sup@mail.ru',
  city: 'Крым, Ялта',
});

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const description = 'Бесплатная онлайн-игра для друзей в объяснение слов: один или несколько компьютеров, команды и пары, без регистрации.';

export const FOOTER_LINKS = [
  ['/rules', 'Правила'],
  ['/contacts', 'Контакты'],
  ['/privacy', 'Политика конфиденциальности'],
  ['/terms', 'Пользовательское соглашение'],
  ['/cookies', 'Cookies'],
];

export function modeNavigation(active, modules) {
  return '<nav class="mode-tabs" aria-label="Игры">' + modules.map(({path, label}) =>
    `<a href="${esc(path)}"${active === path ? ' aria-current="page"' : ''}>${esc(label)}</a>`
  ).join('') + '</nav>';
}

export function footerMarkup(links = FOOTER_LINKS) {
  return `<footer><nav class="footer-links" aria-label="Информация о сайте">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</nav><p>Объясняйте словами. Угадывайте вслух. Смейтесь вместе.</p><p class="subtle">© 2026 ${esc(SITE.name)}</p></footer>`;
}

export function headMarkup({title, desc = description, path = '/', origin = '', noindex = false}) {
  const pageUrl = esc(`${origin}${path}`);
  const indexing = noindex ? '<meta name="robots" content="noindex">'
    : origin ? `<link rel="canonical" href="${pageUrl}">` : '';
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#171d32"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${indexing}<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(SITE.name)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${pageUrl}"><meta property="og:locale" content="ru_RU"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/style.css">`;
}

const emailLink = `<a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a>`;

const PAGES = {
  '/contacts': {title: 'Контакты', body: `
<p>Нашли ошибку, хотите предложить слова или обсудить сотрудничество и рекламу — напишите нам.</p>
<ul><li>Почта: ${emailLink}</li><li>Владелец сайта: ${esc(SITE.owner)}</li><li>Город: ${esc(SITE.city)}</li></ul>
<p>Обычно отвечаем в течение трёх рабочих дней.</p>` },
  '/privacy': {title: 'Политика конфиденциальности', body: `
<p>Редакция от <time datetime="2026-12-05">5 декабря 2026 года</time>. Эта политика описывает, как сайт «${esc(SITE.name)}» обрабатывает персональные данные.</p>
<p>Оператор персональных данных — ${esc(SITE.owner)} (${esc(SITE.city)}). Адрес для обращений — ${emailLink}.</p>
<h2>Какие данные мы обрабатываем и зачем</h2>
<ul>
  <li><strong>Гостевая игра.</strong> Для игры достаточно ввести имя или псевдоним. Имя отображается участникам комнаты и используется для определения очереди ходов и подсчёта очков.</li>
  <li><strong>Вход через Discord.</strong> Для создания аккаунта мы получаем отображаемое имя, имя пользователя, аватар при наличии и идентификатор аккаунта. В базе храним производный идентификатор (HMAC), данные профиля и даты создания аккаунта и последнего входа. Приложение запрашивает у Discord только доступ к основным данным профиля. Токен доступа используется для получения этих данных и не сохраняется. Если вы выбираете «Добавить себя», игроки в комнате видят ваше имя, имя пользователя и аватар.</li>
  <li><strong>Служебные cookies.</strong> Cookie комнаты позволяет продолжить игру на том же устройстве после обновления страницы. При входе используются временная cookie проверки входа и cookie сессии. В базе хранится хэш ключа сессии. Подробнее на странице <a href="/cookies">Cookies</a>.</li>
  <li><strong>Журналы сайта.</strong> В журнал доступа записываются IP-адрес, время и адрес запроса, код ответа, адрес страницы, с которой вы перешли, и сведения о браузере. Эти записи нужны для диагностики ошибок и защиты сайта от злоупотреблений.</li>
  <li><strong>Обращения по почте.</strong> Когда вы пишете нам, мы используем адрес отправителя, содержание письма и приложенные материалы, чтобы обработать обращение и ответить.</li>
</ul>
<h2>Сколько храним</h2>
<ul>
  <li><strong>Комнаты и данные партии</strong> хранятся в оперативной памяти. Комната удаляется после суток без активности, если к ней никто не подключён, или при перезапуске сервера.</li>
  <li><strong>Аккаунт и сессии.</strong> Данные аккаунта хранятся до его удаления. Сессия выдаётся на 30 дней и может продлеваться при использовании сайта. Кнопка «Удалить аккаунт» на странице <a href="/login">«Вход»</a> удаляет аккаунт и его сессии из рабочей базы. Данные, уже добавленные в комнату, могут оставаться в ней до её удаления.</li>
  <li><strong>Резервные копии базы</strong> создаются ежедневно и хранятся на сервере около двух недель. Данные удалённого аккаунта могут оставаться в ранее созданных копиях до их автоматического удаления.</li>
  <li><strong>Журналы сайта</strong> ротируются ежедневно. На сервере сохраняются текущие файлы и до 14 архивов каждого журнала.</li>
</ul>
<h2>Хранение данных и внешние сервисы</h2>
<p>Рабочая база и её резервные копии хранятся на сервере в России. Доступ к базе ограничен сервером, а доступ к копиям — правами файловой системы.</p>
<p>При выборе входа через Discord подтверждение происходит на стороне Discord. Обращения в поддержку поступают в ящик Почты Mail. Эти сервисы обрабатывают данные по своим правилам. <a href="https://discord.com/privacy/policy/">Политика Discord</a> · <a href="https://help.mail.ru/legal/terms/mail/privacy/">Политика Почты Mail</a></p>
<p>Если на сайте появятся аналитические или рекламные cookies, мы обновим политику и запросим согласие на такие cookies перед их использованием.</p>
<h2>Ваши права</h2>
<p>По адресу ${emailLink} можно запросить сведения об обработке ваших данных, их уточнение, блокирование или удаление в случаях, предусмотренных Федеральным законом № 152-ФЗ «О персональных данных».</p>` },
  '/terms': {title: 'Пользовательское соглашение', body: `
<p>Редакция от <time datetime="2026-12-05">5 декабря 2026 года</time>. Соглашение регулирует использование сайта «${esc(SITE.name)}» (далее — Сайт).</p>
<p>Владелец сайта — ${esc(SITE.owner)} (${esc(SITE.city)}). Используя Сайт, вы соглашаетесь с этими условиями.</p>
<h2>Сервис</h2>
<p>Сайт бесплатно предоставляет браузерную игру в объяснение слов. Мы можем менять функции, наборы слов и оформление, а также временно приостанавливать работу для обслуживания.</p>
<p>Играть можно без аккаунта. Вход через Discord позволяет подставить имя и аватар в комнате. Управлять аккаунтом и удалить его можно на странице <a href="/login">«Вход»</a>. Порядок обработки данных описан в <a href="/privacy">политике конфиденциальности</a>.</p>
<h2>Правила поведения</h2>
<ul><li>Не используйте оскорбительные, незаконные или чужие персональные данные в именах игроков.</li><li>Не пытайтесь нарушить работу сервера, перебирать чужие комнаты или обходить ограничения.</li><li>Ссылкой на комнату делитесь только с теми, с кем хотите играть.</li></ul>
<h2>Ответственность</h2>
<p>Сервис предоставляется «как есть». Комнаты и результаты партий хранятся временно. При перезапуске сервера комнаты удаляются. Если все участники отключились, комната удаляется после суток без активности.</p>
<h2>Интеллектуальная собственность</h2>
<p>Оформление, тексты и наборы слов Сайта принадлежат владельцу. Исходный код распространяется по лицензии Apache 2.0.</p>
<h2>Реклама</h2>
<p>На Сайте может размещаться реклама. Рекламодатели отвечают за содержание своих материалов.</p>
<h2>Связь</h2>
<p>Вопросы по соглашению направляйте на ${emailLink}.</p>` },
  '/cookies': {title: 'Cookies', body: `
<p>Редакция от 11 ноября 2026.</p>
<h2>Что используется сейчас</h2>
<p>Сайт использует только необходимые cookies, недоступные скриптам страницы:</p><ul><li><code>alias_КОД</code> — случайный идентификатор устройства в комнате, чтобы вернуть вас в неё после обновления.</li><li><code>alias_session</code> — ключ входа через Discord или Telegram на 30 дней. Появляется, только если вы вошли.</li><li><code>alias_flow</code> — временная защитная метка на 10 минут на время входа.</li></ul><p>Без них игра и вход работать не могут, поэтому согласие на них не требуется.</p>
<h2>Аналитика и реклама</h2>
<p>Сейчас рекламные и аналитические cookies не используются. Если они появятся, мы заранее покажем уведомление и включим их только с вашего согласия. Вы сможете отозвать согласие в любой момент.</p>
<h2>Как удалить cookies</h2>
<p>Удалите cookies в настройках браузера. После этого вы выйдете из открытых комнат на этом устройстве.</p>` },
};

export function page(path, origin, p = PAGES[path], links = FOOTER_LINKS) {
  if (!p) return null;
  const title = `${p.title} — ${SITE.name}`;
  return `<!doctype html><html lang="ru"><head>${headMarkup({title, desc: `${p.title}. ${description}`, path, origin})}</head><body><header><a href="/" class="logo">скажи<span>иначе.</span></a><span class="tag">Игра, которая сближает</span><a id="connection" href="/">Играть</a></header><main class="page"><article class="panel prose"><h1>${esc(p.title)}</h1>${p.body}</article></main>${footerMarkup(links)}</body></html>`;
}

export const PAGE_PATHS = Object.keys(PAGES);

export function robots(origin) { return `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`; }
export function sitemap(origin, paths = ['/', ...PAGE_PATHS]) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p => `  <url><loc>${origin}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
}
export const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#171d32"/><text x="32" y="44" font-family="Arial,sans-serif" font-size="34" font-weight="800" text-anchor="middle" fill="#b5ee7b">с.</text></svg>`;
