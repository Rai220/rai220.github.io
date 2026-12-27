import { counted, downloads, firstTalk, paper, portfolio, scores, type Language } from "../shared/portfolio";

const icon = (path: string, more = "") =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/>${more}</svg>`;
const arrow = icon("M5 19 19 5M6 5h13v13");
const speaker = `<svg class="equalizer" aria-hidden="true" viewBox="0 0 26 24" width="26" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
<path d="M3 10v4"/><path d="M8 6v12"/><path d="M13 3v18"/><path d="M18 7v10"/><path d="M23 10v4"/></svg>`;
const reel = `<svg aria-hidden="true" width="60" height="60" viewBox="0 0 60 60" fill="none" stroke="currentColor">
<circle cx="30" cy="30" r="23"/><circle cx="30" cy="30" r="28" pathLength="60" stroke-dasharray=".25 .75" stroke-width="2.5"/>
<path d="M26 21.7 39 30 26 38.3Z" stroke-width="2" stroke-linejoin="round" fill="currentColor"/></svg>`;
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const link = (url: string, title: string) =>
  `<a href="${escape(url)}">${escape(title)}${arrow}</a>`;

/** Russian lines never end in a preposition, never begin with a dash, and keep numbers with what they count. */
const glue = (html: string) =>
  html.replace(/>([^<]+)</g, (_, text: string) =>
    `>${text
      .replace(/ (ли|же|бы)(?![а-яё])/gi, "\u00a0$1")
      .replace(/(?<![а-яёa-z\d-])(?!(?:ли|же|бы) )([а-яё]{1,2}|для|над|под|при|про|без|или) (?=\S)/gi, "$1\u00a0")
      .replace(/ —/g, "\u00a0—")
      .replace(/(\d) (?=[а-яё])/gi, "$1\u00a0")}<`,
  );
/** Dates are kept the Russian way: 04.07.2026, 12.2026 or 2025. */
const MONTHS = {
  ru: ["января февраля марта апреля мая июня июля августа сентября октября ноября декабря", "январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь"],
  en: ["Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec", "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"],
};
const spell = (date: string, lang: Language) => {
  const [year, month, day] = date.split(".").reverse();
  // The day stays with its month.
  return [day && +day + "\u00a0", month && MONTHS[lang][day ? 0 : 1].split(" ")[+month - 1] + " ", year].filter(Boolean).join("");
};
/** The same where the year is known: 4 июля. */
const daily = (date: string, lang: Language) => spell(date, lang).replace(/ \d{4}$/, "");
/** The same for machines: 2026-07-04. */
const stamp = (date: string) => date.split(".").reverse().join("-");
/** The Russian word that goes with a number: 1 год, 2 года, 5 лет. */
const plural = (n: number, forms: string[]) => forms[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 1 : 2];
/** Time between two such dates, as one would say it. */
const later = (from: string, to: string, lang: Language) => {
  const [a, b] = [from, to].map((d) => {
      const [y, m, day] = d.split(".").reverse().map(Number);
      return Date.UTC(y, m - 1, day) / 864e5;
    }),
    months = Math.round((b - a) / 30.44),
    [years, rest] = [Math.floor(months / 12), months % 12];
  if (lang === "en") return b - a < 2 ? "the next day" : months < 24 ? `${months} months later` : `${years} years ${rest} months later`;
  return b - a < 2 ? "на следующий день" : months < 24 ? `через ${months} ${plural(months, ["месяц", "месяца", "месяцев"])}` : `через ${years} ${plural(years, ["год", "года", "лет"])} ${rest} ${plural(rest, ["месяц", "месяца", "месяцев"])}`;
};

const site = "https://krestnikov.org";
const names = { ru: "Константин Крестников", en: "Konstantin Krestnikov" };

export function page(shell: string, path: string, analytics = "") {
  const preview = path.startsWith("/demo/") || path === "/demo";
  const lang: Language = /\/en(?:\/index\.html|\/)?$/.test(path) ? "en" : "ru";
  const base = preview ? "/demo/" : "/";
  const home = lang === "en" ? "/en/" : "/";
  if (
    !shell.includes("<!-- metadata -->") ||
    !shell.includes("<!-- portfolio -->")
  ) {
    throw Error("Missing portfolio template placeholders");
  }
  const en = lang === "en";
  const t = (ru: string, eng: string) => (en ? eng : ru);
  const number = (v: number) => v.toLocaleString(lang);
  const millions = (n: number) => number(Math.round(n / 1e5) / 10) + t("\u00a0млн", "\u00a0million");
  const thousands = (n: number) => Math.floor(n / 1000) + t(" тыс.", "K");
  const data = portfolio[lang];
  const name = names[lang];
  const bio = t(
    `Учу GigaChat работать с файлами и терминалом.<span> Запустил Python SDK с ${millions(downloads.total)} загрузок.</span><span> Автор статьи на NeurIPS 2026 и канала RoboFuture.</span>`,
    `I teach GigaChat to work with files and a terminal.<span> I started its Python SDK, now at ${millions(downloads.total)} downloads.</span><span> NeurIPS 2026 author and creator of RoboFuture.</span>`,
  );
  const services = t("Сотрудничество", "Collaboration");
  const career = t("Мой путь", "Career");
  const [first, last] = name.split(" ");
  const about = t("Обо мне", "About");
  const research = t("Исследования", "Research");
  const projects = t("Проекты", "Projects");
  const media = t("Выступления", "Talks");
  const best = t("Лучшее за год", "Best of 2026");
  const contact = t("Связаться", "Get in touch");
  const email = "k.krestnikov@gmail.com";
  const profile = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    alternateName: [en ? names.ru : names.en, "Rai220"],
    jobTitle: "AI Engineer and Evangelist",
    knowsAbout: ["AI agents", "Language models", "Machine learning"],
    url: site + "/",
    sameAs: [
      "https://github.com/Rai220",
      "https://habr.com/ru/users/Rai220/",
      "https://www.youtube.com/@Krestnikov",
      "https://t.me/robofuture",
      "https://www.linkedin.com/in/rai220/",
    ],
  };
  const title =
    name + t(" — AI-инженер и евангелист", " — AI Engineer & Evangelist");
  const description =
    name +
    t(
      ` (Rai220). Создаю ИИ-агентов и SDK для GigaChat с ${millions(downloads.total)} загрузок. Автор статьи на NeurIPS 2026, сооснователь Cubic. Доклады и проекты.`,
      ` (Rai220). I build AI agents and the GigaChat SDK with ${millions(downloads.total)} downloads. NeurIPS 2026 author, co-founder of Cubic. Talks and projects.`,
    );
  const metadata = `
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${site}${home}">
<link rel="alternate" hreflang="ru" href="${site}/">
<link rel="alternate" hreflang="en" href="${site}/en/">
<link rel="alternate" hreflang="x-default" href="${site}/">
<meta property="og:title" content="${escape(name + t(" — AI-инженер (IC) и евангелист", " — AI Engineer (IC) & Evangelist"))}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="profile">
<meta property="og:url" content="${site}${home}">
<meta property="og:locale" content="${t("ru_RU", "en_US")}">
<meta property="og:image" content="${site}/share-${lang}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${t(`Имя «${name}» каменными буквами над облаками, на вершине стоит робот в оранжевом шарфе`, `The name ${name} in stone letters above the clouds, a robot in an orange scarf on the summit`)}">
<meta name="twitter:card" content="summary_large_image">
${preview ? '<meta name="robots" content="noindex,nofollow">' : `<script type="application/ld+json">${JSON.stringify(profile)}</script>`}
${!preview && analytics ? `<script>${analytics}</script>` : ""}`;
  const button = (id: string, label: string, content: string, more = "") =>
    `<button id="${id}" type="button" aria-label="${escape(label)}" ${more}>${content}</button>`;
  const hints = [
    ["off", t("Включить звук", "Turn the sound on")],
    ["on", t("Выключить звук", "Turn the sound off")],
    ["again", t("Снова включить звук", "Turn the sound back on")],
  ]
    .map(([state, hint]) => `data-${state}="${hint}"`)
    .join(" ");
  const errors = [
    [t("Случайные ошибки", "Random errors"), "random"],
    [t("Одно ложное правило", "One false rule"), "coherent"],
  ];
  // Words for the experiment. The scene and the numbers change, the claims stay as careful as the paper.
  const rivals = {
    random: t("Двенадцать разных ошибок", "Twelve different errors"),
    coherent: t("Одно ложное правило", "One false rule"),
  };
  const verdicts = {
    most: t("Больше половины. Когда ошибки разные, большая модель выбирает правду.", "More than half. When errors are scattered, the largest model prefers the truth."),
    less: t("Меньше половины. Остальное рассыпалось по разным ошибкам.", "Less than half. The rest is scattered over different errors."),
    even: t("Преимущества нет. Одна связная ложь держится наравне с правдой.", "No advantage. One consistent lie holds its own against the truth."),
  };
  const gallery = data.projects.map(({ id, title }, i) =>
    `<a href="#project-${id}" aria-label="${escape(title)}" data-number="0${i + 1}"><img loading="lazy" fetchpriority="low" alt="" width="144" height="112" src="/scenes/project-${id}-small.webp"><span aria-hidden="true">${escape(title)}</span></a>`
  ).join("");
  const works = data.projects.map(
    (item, i) => `<article class="work" id="project-${item.id}" data-work="${i}">
<p class="tags"><a href="#projects" aria-label="${t("Все проекты", "All projects")}">${icon("M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z")}${i+1} / ${data.projects.length}</a>${escape(item.tech.join(" · "))}</p>
<h3>${escape(item.title)}</h3>
<p>${escape(item.description)}${item.id === "1" ? `<span class="pictured"> ${t("Один кубик здесь — тысяча загрузок.", "One small cube here is a thousand downloads.")}</span>` : ""}</p>
<a class="open" href="${escape(item.url)}"><span>${t("Открыть", "Open")}</span><span class="where">${t("на GitHub", "on GitHub")}</span>${arrow}</a>
</article>`,
  );
  const articles = data.articles
    .map((item) => `<li><a class="row" href="${escape(item.url)}" data-sign="${item.platform}"><span${!en && !/[а-яё]/i.test(item.title) ? ' lang="en"' : ""}>${escape(item.title)}</span><small>${item.platform}, ${spell(item.date, lang)}</small></a></li>`)
    .join("");
  // What people came for this year, with the number that shows it. The screen in the desert shows the row that is being read.
  const hit = ({ url, title, views }: { url: string; title: string; views: number }, note: string, still = "") =>
    `<li><a class="row hit" href="${escape(url)}" data-still="${still}"><b>${thousands(views)}<span>${t(" просмотров", " views")}</span></b><span>${escape(title)}</span><small>${escape(note)}</small></a></li>`;
  const films = data.videos.map((video) => hit(video, `${video.about}, ${daily(video.date, lang)}`, new URL(video.url).pathname.slice(1))).join("");
  const letters = data.posts
    .map((post) => hit(post, `${daily(post.date, lang)}, ${post.reactions} ${en ? "reactions" : plural(post.reactions, ["реакция", "реакции", "реакций"])}`))
    .join("");
  /** The talk of 2024, in thousands of views. */
  const early = Math.floor(firstTalk.views / 1000);
  /** Views of this year's talks, rounded down to a number that also fits the sum of the rounded rows. */
  const heard = Math.floor(data.videos.reduce((sum, { talk, date, views }) => sum + (talk && date.endsWith("2026") ? views : 0), 0) / 5000) * 5000;
  // What was said early, and what came of it. The mosaic shows a picture for each of them.
  const forecasts = data.forecasts.map(
    ({ sign, said, came }) => `<li class="row pair" data-sign="${sign}">
<p><span class="day"><time datetime="${stamp(said.date)}">${spell(said.date, lang)}</time></span><a href="${escape(said.url)}">${escape(said.text)}</a></p>
<p>${came ? `<span class="day"><time datetime="${stamp(came.date)}">${spell(came.date, lang)}</time> <i>${later(said.date, came.date, lang)}</i></span><a href="${escape(came.url)}">${escape(came.text)}</a>` : `<span>${t("Пока ждём.", "Still open.")}</span>`}</p>
</li>`,
  );
  const formats = en
    ? [
        ["Strategy session", "1.5 hours", "We review the problem and choose an architecture and stack. You receive written recommendations."],
        ["Architecture audit", "1–2 weeks", "I review your agent system and deliver a report with priorities and a roadmap."],
        ["AI agent prototype", "2–4 weeks", "We write code together, run benchmarks and define launch criteria."],
        ["External AI architect", "2–6 months", "We review the architecture once or twice a week. Between sessions I advise the team."],
      ]
    : [
        ["Стратегическая сессия", "1,5 часа", "Разберём задачу и подберём архитектуру. После встречи пришлю письменные рекомендации."],
        ["Аудит архитектуры", "1–2 недели", "Изучу агентную систему и подготовлю отчёт с приоритетами и планом изменений."],
        ["Прототип ИИ-агента", "2–4 недели", "Вместе с командой напишем код, проведём тесты и определим критерии готовности к запуску."],
        ["Внешний AI-архитектор", "2–6 месяцев", "Разбираем архитектуру один или два раза в неделю. Между встречами консультирую команду."],
      ];
  const watch = t("Смотреть полёт", "Watch flight");
  const guide = t("Открыть карту маршрута", "Open route map");
  const mapIcon = icon("M2 5.7 8.5 3l7 2.7L22 3v15.3L15.5 21l-7-2.7L2 21zM8.5 3v15.3m7-12.6V21");
  const card = t("Открытка с вершины", "Summit postcard");
  const body = `<a class="skip" href="#about">${t("К содержанию", "Skip to content")}</a>
<div id="world" aria-hidden="true">
<picture id="poster"><source media="(max-aspect-ratio: 17/20)" srcset="/scenes/lake-tall.webp"><img src="/scenes/lake.webp" alt="" fetchpriority="high"></picture>
<canvas></canvas></div>
<header>
<a class="logo" href="#top" aria-label="${name}"><img src="/mark.svg" width="54" height="36" alt="KK"></a>
<nav id="nav"><a href="#about">${about}</a><a href="#services">${services}</a><a href="#best">${best}</a><a href="#media">${media}</a><a href="#projects">${projects}</a><a href="#research">${research}</a><a href="#career">${career}</a><a href="#contact">${contact}</a></nav>
<div class="tools">
${button("sound", t("Звук", "Sound"), `${speaker}<span>${t("Звук", "Sound")}</span>`, `aria-pressed="false" ${hints}`)}
<a class="language" lang="${en ? "ru" : "en"}" href="${en ? base : base + "en/"}" aria-label="${t("EN · English", "RU · Русский")}">${en ? "RU" : "EN"}</a>
${button("menu", guide, `${mapIcon}<span>${t("Маршрут", "Route map")}</span>`, 'aria-haspopup="dialog" aria-expanded="false"')}
</div>
</header>
<main>
<div class="hero scene" data-scene="lake">
<h1><span>${first}</span> <span>${last}</span></h1>
<div class="intro">
<p class="role">${t("AI-инженер и евангелист", "AI engineer and evangelist")}</p>
<p>${bio}</p>
<div class="actions">
<a class="primary" href="#about">${icon("M2 18.5l6-9 3.2 4.8L17 5l5 13.5M13.9 10l2.9 1.4 2.1-1.3")}${t("Начать подъём", "Start the climb")}</a>
<a class="quiet" href="#projects">${t("Мои проекты", "My projects")}${icon("M5 5 19 19M5 19h14V5")}</a>
${button("watch", watch, `${reel}<span>${watch}<small>01:00</small></span>`, 'aria-haspopup="dialog"')}
</div>
</div>
</div>
<section id="about" class="scene" data-scene="camp">
<div class="copy">
<h2>${about}</h2>
<p class="lead">${t('Мне интересно, как научить программу доводить дело до конца. Я пишу код, ставлю эксперименты и проверяю агентов на реальных задачах.', 'What does it take for a program to see a task through? I write code, run experiments and test agents on real work.')}</p>
<p>${t("С 2006 года я делаю программы, с которыми можно разговаривать. Начинал с чат-ботов, потом была умная колонка Cubic. Сейчас работаю над агентами GigaChat.", "I’ve been building software you can talk to since 2006. I started with chatbots, then co-founded Cubic to build a smart speaker. Today I work on GigaChat agents.")}</p>
<div class="links"><a href="#career">${t("От Cubic до GigaChat 4", "From Cubic to GigaChat 4")}${icon("M5 12h14m-6-6 6 6-6 6")}</a></div>
</div>
</section>
<section id="services" class="scene" data-scene="camp">
<div class="copy">
<h2>${services}</h2>
<p class="lead">${t("Помогу вашей команде собрать прототип агента, найти причины сбоев и проверить, что исправления работают. На конференциях и митапах рассказываю об обучении моделей и показываю агентов в деле.", "I can help your team build an agent, find where it fails and measure whether a fix works. I speak about training models and building agents, with demos from my own projects.")}</p>
<ol class="formats">${formats.map(([title, period, text]) => `<li><h3>${title}</h3><small>${period}</small><p>${text}</p></li>`).join("")}</ol>
<div class="links">${link("https://t.me/Krestnikov", t("Обсудить проект", "Discuss a project"))}${link("mailto:" + email + "?subject=" + encodeURIComponent(t("Приглашение выступить", "Speaking invitation")), t("Пригласить выступить", "Invite me to speak"))}</div>
</div>
</section>
<section id="best" class="scene" data-scene="cinema">
<div class="copy">
<h2>${t("Лучшее за 2026 год", "Best of 2026")}</h2>
<p>${t("Подборка видео с YouTube и постов из Telegram-канала RoboFuture. Крупные числа — просмотры.", "A selection of YouTube videos and posts from my Telegram channel RoboFuture, all in Russian. The large numbers are views.")}</p>
<h3>${t("Видео", "Videos")}</h3>
<ol class="hits">${films}</ol>
<h3>${t("Посты", "Posts")}</h3>
<ol class="hits">${letters}</ol>
<p class="note">${t("Просмотры и реакции на", "Views and reactions as of")} ${spell(counted, lang)}${t(" года, даты — дни публикации.", ". Dates are those of publication.")}</p>
<div class="links">${link("https://www.youtube.com/@Krestnikov", t("Все видео", "All videos"))}${link("https://t.me/robofuture", t("Канал RoboFuture", "RoboFuture channel"))}</div>
</div>
</section>
<div id="content"></div>
<section id="media" class="scene" data-scene="monument">
<div class="copy">
<h2>${media}</h2>
<p>${t(`Об ИИ-агентах рассказываю с 2024 года. <a href="${firstTalk.url}">Доклад с GigaConf 2024</a> посмотрели ${early} ${plural(early, ["тысячу", "тысячи", "тысяч"])} раз. За 2025 год сделал больше 15 внешних докладов, а GigaAgent мы с командой показывали на конференциях от Петербурга до Владивостока.</p>
<p>Доклады 2026 года посмотрели уже больше ${number(heard / 1000)} тысяч раз, а доклад о скиллах вошёл в тройку лучших на Agentic Dev Conf.`, `I have been speaking about AI agents since 2024: <a href="${firstTalk.url}">my GigaConf talk (RU)</a> has ${number(early * 1000)} views. In 2025 I gave more than 15 external talks, and my team and I showed GigaAgent at conferences from St\u00a0Petersburg to Vladivostok.</p>
<p>My 2026 talks already have more than ${number(heard)} views, and the one about skills was among the top three at Agentic Dev Conf.`)}</p>
<h3>${t("Раньше рынка", "Ahead of the market")}</h3>
<p>${t("Что я сделал или предсказал и когда то же самое вышло у других.", "What I built or predicted, and when others came out with the same.")}</p>
<ol class="pairs">${forecasts.join("\n")}</ol>
<h3>${t("Статьи", "Articles")}</h3>
${en ? "<p>All but the NeurIPS paper are in Russian.</p>\n" : ""}<ol class="list">${articles}</ol>
</div>
</section>
<div id="impact"></div>
<section id="projects" class="scene" data-scene="dunes">
<div class="copy">
<h2>${projects}</h2>
<p class="lead">${t("Открытые библиотеки, тесты и шаблоны для ИИ-агентов.", "Open-source libraries, benchmarks and templates for AI agents.")}</p>
</div>
<div class="strip" role="navigation" aria-label="${t("Выбор проекта", "Choose a project")}">${gallery}</div>
${works.join("\n")}
</section>
<section id="research" class="scene" data-scene="flat">
<div class="copy">
<p class="venue">NeurIPS 2026<span>${t("Основной трек", "Main track")}</span></p>
<h2 lang="en">${paper.title}</h2>
<h3>${t("Что выберет модель, если половина решений неверна?", "What happens when half the solutions are wrong?")}</h3>
<p>${t("Я обучал трансформеры с нуля на математических задачах с противоречивыми решениями. В эксперименте со случайными ошибками модель на 86 млн параметров отдала верному ответу 59% вероятности среди всех рассматриваемых вариантов. Когда ошибки подчинялись одному правилу, преимущество верного ответа исчезало.", "I trained transformers from scratch on math problems with conflicting solutions. With random errors, an 86M-parameter model assigned 59% of the probability mass to the correct answer among the candidate solutions. When errors followed one consistent rule, the advantage disappeared.")}</p>
<div class="links">${link(paper.url, t("Постер NeurIPS", "NeurIPS poster"))}${link(paper.arxiv, "arXiv")}${link(paper.review, "OpenReview")}${link(paper.talk, t("Доклад", "Talk (RU)"))}</div>
</div>
<div class="play">
<div class="lab" role="group" aria-label="${t("Эксперимент", "Experiment")}">
<div class="errors" role="group" aria-label="${t("Ошибки в обучающих данных", "Errors in the training data")}">${errors.map(([label, key], i) => `<button type="button" data-errors="${key}" aria-pressed="${!i}">${label}</button>`).join("")}</div>
<label class="size"><span>${t("Размер модели", "Model size")}</span><input type="range" min="0" max="3" step="1" value="3" aria-valuetext="86M"><span class="ticks" aria-hidden="true"><i>${t("3,5M", "3.5M")}</i><i>12M</i><i>26M</i><i>86M</i></span></label>
<p class="share"><output id="share" aria-live="off">${t("59,0%", "59.0%")}</output><span>${t("вероятности модель отдаёт верному ответу", "of the probability goes to the correct answer")}</span></p>
<div class="finding" aria-live="polite" aria-atomic="true">
<dl class="tally"><div><dt>${t("Верный ответ", "Correct answer")}</dt><dd id="right">59</dd></div><div><dt id="who">${rivals.random}</dt><dd id="wrong">41</dd></div></dl>
<p class="verdict" id="verdict">${verdicts.most}</p>
</div>
<p class="note"><span class="pictured">${t("На солончаке 100 шаров. Каждый шар — 1% вероятности. Нажмите на любой, и он подпрыгнет.", "There are 100 balls on the salt flat, each worth 1% probability. Tap one to make it jump.")} </span>${t("На одну задачу приходится в среднем 12 разных ошибок, от 4 до 35. Данные: таблица\u00a01 статьи, среднее по четырём запускам.", "A problem has 12 different errors on average, from 4 to 35. Data: Table 1 of the paper, mean of four runs.")}</p>
</div>
</div>
<script type="application/json" id="findings">${JSON.stringify({ rivals, verdicts })}</script>
</section>
<section id="career" class="scene" data-scene="valley">
<div id="edge" aria-hidden="true"></div>
<div class="copy">
<h2>${career}</h2>
<p class="lead">${t("В 2013 году мы показали куб, который умел поддерживать разговор. Сейчас я учу GigaChat доводить до конца задачи, на которые у человека ушли бы десятки шагов.", "In 2013 we showed a cube that could hold a conversation. Today I teach GigaChat to finish tasks that take a person dozens of steps.")}</p>
</div>
<article class="mark" id="cubic">
<p class="when">2012–2016</p>
<h3>${t("Cubic, первая в мире умная колонка, с которой можно разговаривать", "Cubic, the world’s first smart speaker you could have a conversation with")}</h3>
<p>${t("Я был сооснователем и директором по исследованиям. Первый говорящий куб мы показали 9 февраля 2013 года, за 21 месяц до анонса Amazon Echo. Cubic слышал своё имя через всю комнату, держал нить разговора и управлял домом. Компанию частично купили крупные российские игроки, часть команды ушла делать колонки в Яндекс.", "I was a co-founder and head of research. We showed the first talking cube on 9 February 2013, 21 months before Amazon announced Echo. Cubic heard its name across the room, kept track of the conversation and ran the house. Large Russian companies bought parts of the business, and some of the team went on to build speakers at Yandex.")}</p>
<div class="links">${link("https://youtu.be/PFFYTygZ2Vs", t("Первый куб, 2013", "The first cube, 2013"))}${link("https://youtu.be/SGBSIabp2eg", t("Ролик", "Film"))}${link("https://habr.com/ru/companies/cubicrobotics/articles/215555/", t("Как мы его делали", "How we made it (RU)"))}</div>
</article>
<article class="mark" id="sdk">
<p class="when">2023–2026</p>
<h3><b>${millions(downloads.total)}</b> ${t("загрузок Python SDK для GigaChat", "downloads of the GigaChat Python SDK")}</h3>
<p>${t(`Через этот открытый пакет GigaChat подключают к приложениям и агентам. Я запустил его в 2023 году и руководил разработкой в роли CTO GigaChain. ${millions(downloads.year)} загрузок пришлось на последний год, в ноябре пакет вошёл в 1,2% самых скачиваемых на PyPI.`, `This open package connects GigaChat to apps and agents. I started it in 2023 and led its development as CTO of GigaChain. ${millions(downloads.year)} of the downloads came in the last year, and in November it was among the top 1.2% of packages on PyPI.`)}</p>
<p class="note">${t("Посчитано по открытым логам PyPI на", "Counted in the public PyPI logs on")} ${spell(downloads.day, lang)}${t(" года", "")}.</p>
<div class="links">${link("https://github.com/ai-forever/gigachat", "gigachat")}${link("https://pepy.tech/projects/gigachat", t("Статистика загрузок", "Download statistics"))}</div>
</article>
<article class="mark" id="gigachat4">
<p class="when">2026</p>
<h3>${t("Как GigaChat 4 решает задачи", "GigaChat 4 as an agent")}</h3>
<p>${t("С лета я отвечаю за то, как GigaChat справляется с длинными задачами, сам работает с файлами и запускает команды в терминале. Чтобы сравнивать версии модели, мы с командой создали открытый набор тестов harness-bench-fast. Он помогает быстро заметить, где новая версия стала лучше, а где начала ошибаться.", "Since summer I’ve been responsible for how GigaChat handles long tasks, edits files and runs commands in a terminal. My team and I built harness-bench-fast, an open benchmark that helps training teams quickly spot improvements and regressions between model versions.")}</p>
<table>
<thead><tr><th>${t("Результат, %", "Score, %")}</th><th>3.5 Ultra</th><th>GigaChat 4</th></tr></thead>
<tbody>${scores.map(([title, before, after]) => `<tr data-before="${before}" data-after="${after}" style="--before:${before}%;--after:${after}%"><th>${title}</th><td>${number(before)}</td><td>${number(after)}</td></tr>`).join("")}</tbody>
</table>
<p class="note">${t("Данные технического отчёта. Над агентностью работали и другие команды.", "Data from the technical report. Other teams worked on agentic skills too.")}<span class="pictured"> ${t("Столбики из камней у тропы показывают эти же результаты, рост робота принят за 100%.", "The stacks of stones by the path show the same scores, the height of the robot is 100%.")}</span></p>
<div class="links">${link("https://t.me/robofuture/187", t("Моя работа над GigaChat 4", "My work on GigaChat 4"))}${link("https://github.com/salute-developers/gigachat4", t("Технический отчёт", "Technical report"))}</div>
</article>
</section>
</main>
<footer class="scene" id="contact" data-scene="summit">
<div class="copy">
<div class="arrival"><p>${t("Вершина", "Summit")} · 189 ${t("м", "m")}</p>
${button("postcard", card, icon("M2 4.5h20v15H2zM2 6l10 7 10-7M2 19l7-8m13 8-7-8") + card, 'aria-haspopup="dialog"')}</div>
<h2>${contact}</h2>
<div class="address"><a class="email" href="mailto:${email}">${email}</a>
${button("copy", t("Скопировать почту", "Copy email address"), icon("M9 8h11v13H9zM5 16H4V3h11v1"), `data-copied="${t("Скопировано", "Copied")}" data-selected="${t("Адрес выделен", "Address selected")}"`)}
<span role="status"></span></div>
<div class="links">${link("https://t.me/Krestnikov", "Telegram")}${link("https://github.com/Rai220", "GitHub")}${link("https://www.linkedin.com/in/rai220/", "LinkedIn")}${link("https://habr.com/ru/users/Rai220/", "Habr")}</div>
</div>
<div class="bottom"><a href="${home}">© ${new Date().getFullYear()} ${name}</a><a href="#top">${t("Вернуться к озеру", "Back to the lake")}${icon("M12 20V4M4 12l8-8 8 8")}</a></div>
</footer>
<button type="button" id="meter" aria-haspopup="dialog" aria-label="${guide}" tabindex="-1"><svg aria-hidden="true" viewBox="0 0 160 44" fill="none"><path class="track" d=""/><path class="run" d=""/><circle r="3.5"/></svg><span><b>0</b> ${t("м", "m")}</span></button>`;
  return shell
    .replace('<html lang="ru">', `<html lang="${lang}">`)
    .replace("<!-- metadata -->", () => metadata)
    .replace("<!-- portfolio -->", () => (en ? body : glue(body)).replace(/(GPT|ИИ|AI)-(?=[^<>]*<)|(harness|bench)-(?=[^<>]*<(?!\/h3))/g, "$&\u2060"));
}
