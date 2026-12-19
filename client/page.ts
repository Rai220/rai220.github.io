import { paper, portfolio, type Language } from "../shared/portfolio";

const icon = (path: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const arrow = icon("M5 19 19 5M6 5h13v13");
const chevron = icon("m9 5 7 7-7 7");
const github = icon(
  "M8 20c-3.5 1-3.5-2-5-2.5M8 22v-3.2c0-1 .3-1.8 1-2.3-4-.5-7-2.4-7-7 0-1.8.6-3 1.7-4.1C3.4 4.3 3.5 3 4 2c1.5 0 3 .7 4.2 1.5a14 14 0 0 1 7.6 0C17 2.7 18.5 2 20 2c.5 1 .6 2.3.3 3.4A5.5 5.5 0 0 1 22 9.5c0 4.6-3 6.5-7 7 .7.5 1 1.3 1 2.3V22",
);
const plane = icon("M2 10 22 2l-7 20-4-8-9-4Zm9 4L22 2");
const youtube = icon(
  "M22 12c0-7 0-7-10-7S2 5 2 12s0 7 10 7 10 0 10-7ZM10 9l5 3-5 3Z",
);
const globe = icon(
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20",
);
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const link = (url: string, title: string) =>
  `<a href="${escape(url)}">${escape(title)}${arrow}</a>`;

// Small geometric signatures rendered once at build time.
function signature(index: number) {
  const shape = index % 4;
  const paths = [
    '<ellipse rx="40" ry="14"/>',
    '<rect x="-33" y="-20" width="66" height="40" rx="2"/>',
    '<path d="M0-46 39 24H-39Z"/>',
    '<path d="M-42 0Q-16-51 0 0T42 0T0 0T-42 0Z"/>',
  ];
  return `<svg class="signature" viewBox="-54 -54 108 108" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".62"><g id="s${index}">${paths[shape]}</g>${Array.from({ length: 17 }, (_, i) => `<use href="#s${index}" transform="rotate(${(i + 1) * [10, 6, 7, 11][shape]})${index > 3 ? `scale(${(1 - i * 0.035).toFixed(2)})` : ""}"/>`).join("")}</svg>`;
}

function waves() {
  return `<svg class="waves" viewBox="0 0 440 190" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="url(#wave)" stroke-width="1.1"><defs><linearGradient id="wave" x2=".92" y2=".63"><stop stop-color="#813920"/><stop offset=".36" stop-color="#ffb467"/><stop offset=".6" stop-color="#ffa65c"/><stop offset=".84" stop-color="#ee6720"/><stop offset="1" stop-color="#fdb871"/></linearGradient></defs><g>${Array.from({ length: 44 }, (_, i) => `<path d="M-15 ${168 - i * 2} C150 ${242 - i * 5} 145 ${-149 + i * 7} 263 ${58 + i * 3} S410 ${230 - i * 7} 500 48"/>`).join("")}</g></svg>`;
}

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
  const data = portfolio[lang];
  const name = names[lang];
  const bio = t(
    "Создаю ИИ-агентов и обучаю языковые модели. Пишу код, выступаю на конференциях и веду канал RoboFuture.",
    "I build AI agents and train language models. I write code, speak at conferences and share my experiments on RoboFuture.",
  );
  const about = t("Обо мне", "About");
  const research = t("Исследования", "Research");
  const projects = t("Проекты", "Projects");
  const media = t("Материалы", "Media");
  const contact = t("Связаться", "Get in touch");
  const email = "k.krestnikov@gmail.com";
  const mediaLabels = {
    articles: t("Статьи", "Articles"),
    videos: t("Видео", "Videos"),
    posts: t("Посты", "Posts"),
  };
  const categories = Object.keys(mediaLabels) as (keyof typeof mediaLabels)[];
  const projectCards = data.projects.map(
    (item, i) =>
      `<a class="project" href="${escape(item.url)}">${signature(i)}<small>${escape(item.tech.slice(0, 2).join(" / "))}</small>${arrow}<h3>${escape(item.title)}</h3><p>${escape(item.description)}</p></a>`,
  );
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
      "https://www.youtube.com/@robofuture",
      "https://t.me/robofuture",
      "https://www.linkedin.com/in/rai220/",
    ],
  };
  const title =
    name + t(" — AI-инженер и евангелист", " — AI Engineer & Evangelist");
  const description =
    name +
    t(
      " (Rai220). Создаю ИИ-агентов, обучаю языковые модели и веду RoboFuture. Автор статьи на NeurIPS 2026. Проекты, доклады и сотрудничество.",
      " (Rai220). I build AI agents, train language models and run RoboFuture. NeurIPS 2026 author. Projects, talks and collaboration.",
    );
  const metadata = `
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${site}${home}">
<link rel="alternate" hreflang="ru" href="${site}/">
<link rel="alternate" hreflang="en" href="${site}/en/">
<link rel="alternate" hreflang="x-default" href="${site}/">
<meta property="og:title" content="${name} · AI Engineer (IC) &amp; Evangelist">
<meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="profile">
<meta property="og:url" content="${site}${home}">
<meta property="og:locale" content="${t("ru_RU", "en_US")}">
<meta property="og:image" content="${site}/horizon-${lang}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${name} · AI Engineer (IC) &amp; Evangelist · NeurIPS 2026">
<meta name="twitter:card" content="summary_large_image">
${preview ? '<meta name="robots" content="noindex,nofollow">' : `<script type="application/ld+json">${JSON.stringify(profile)}</script>`}
${!preview && analytics ? `<script>${analytics}</script>` : ""}`;
  const body = `<header class="wrap">
<a class="logo" href="#top" aria-label="${name}"><img src="/mark.svg" width="56" height="38" alt="KK"></a>
<div class="actions">
<a class="language" lang="${en ? "ru" : "en"}" href="${en ? base : base + "en/"}" aria-label="${t("EN · English", "RU · Русский")}">${globe}${en ? "RU" : "EN"}</a>
<a class="cta" href="#contact">${contact}${arrow}</a>
<button id="menu" aria-controls="nav" aria-expanded="false" aria-label="${t("Меню", "Menu")}">${icon("M3 8h18M3 16h18")}</button>
</div>
<nav id="nav"><a href="#about">${about}</a><a href="#research">${research}</a><a href="#projects">${projects}</a><a href="#media">${media}</a></nav>
</header>
<main class="wrap">
<div class="hero">
<div class="sky" aria-hidden="true"><canvas></canvas></div>
<div class="intro">
<div class="role"><i aria-hidden="true"></i> AI Engineer (IC) <span>/</span> Evangelist</div>
<h1>${name.split(" ")[0]}<br><em>${name.split(" ")[1]}</em></h1>
<p>${bio}</p>
<div class="social">
<a class="primary" href="#projects">${t("Мои проекты", "My projects")}${icon("M12 4v16m-6-6 6 6 6-6")}</a>
<a href="https://github.com/Rai220" aria-label="GitHub" title="GitHub">${github}</a>
<a href="https://t.me/robofuture" aria-label="RoboFuture" title="RoboFuture">${plane}</a>
<a href="https://www.youtube.com/@robofuture" aria-label="YouTube" title="YouTube">${youtube}</a>
</div>
</div>
<div class="deck">
<a href="#research" class="discover">${icon("M12 3v17m-6-6 6 6 6-6")} NeurIPS 2026</a>
</div>
<figure class="gravity">
<div class="stage">
<div class="plate"><img class="horizon" alt="" src="/assets/horizon.webp" width="2160" height="1080" fetchpriority="high"></div>
<canvas tabindex="0" aria-label="${t("Космическая сцена. Вращайте перетаскиванием или стрелками клавиатуры. Home сбрасывает поворот.", "Cosmic scene. Drag or use arrow keys to rotate. Home resets rotation.")}"></canvas>
<canvas class="halo" aria-hidden="true"></canvas>
</div>
<figcaption>
<button id="prev" aria-label="${t("Предыдущая сцена", "Previous scene")}">${chevron}</button>
<output id="mode">01   ${t("Горизонт событий", "Event horizon")}</output>
<button id="next" aria-label="${t("Следующая сцена", "Next scene")}">${chevron}</button>
<button id="pause" aria-label="${t("Пауза", "Pause")}">${icon("M8 5v14M16 5v14")}${icon("M6 4l13 8-13 8Z")}</button>
<button id="zoom" aria-label="${t("Развернуть на весь экран", "Expand to fill window")}" aria-haspopup="dialog">${icon("M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6")}</button>
</figcaption>
</figure>
</div>
<details id="research">
<summary>
<span class="meta"><strong>NeurIPS 2026</strong><small>${t("Основной трек", "Main track")}</small></span>
<h2 lang="en">${paper.title}</h2>${waves()}<span class="expand">${icon("M5 9l7 7 7-7")}</span>
</summary>
<div class="abstract">
<h3>${t("Что выберет модель, если половина решений неверна?", "What happens when half the solutions are wrong?")}</h3>
<p>${t("Я обучал трансформеры с нуля на математических задачах с противоречивыми решениями. В эксперименте со случайными ошибками модель на 86 млн параметров отдала верному ответу 59% вероятности среди всех рассматриваемых вариантов. Когда ошибки подчинялись одному правилу, преимущество верного ответа исчезало.", "I trained transformers from scratch on math problems with conflicting solutions. With random errors, an 86M-parameter model assigned 59% of the probability mass to the correct answer among the candidate solutions. When errors followed one consistent rule, the advantage disappeared.")}</p>
<div class="links">${link(paper.url, t("Постер NeurIPS", "NeurIPS poster"))}${link(paper.arxiv, "arXiv")}${link(paper.review, "OpenReview")}${link(paper.talk, t("Доклад", "Talk (RU)"))}</div>
</div>
</details>
<div id="impact"></div>
<section id="about">
<h2>${about}</h2>
<div class="bio">
<p>${t('Я инженер-практик. Сам пишу код, ставлю эксперименты и проверяю, справится ли агент с реальной задачей. В <a href="https://github.com/Rai220/korovany/">korovany_bench</a> я даю разным моделям одно задание на разработку игры, а потом играю в то, что получилось.', 'I’m an individual contributor. I write code, design experiments and test whether an agent can finish a real task. In <a href="https://github.com/Rai220/korovany/">korovany_bench</a>, I give several models the same game brief and play what they build.')}</p>
<p>${t("Для своей статьи на NeurIPS я обучал трансформеры с нуля. В команде GigaChat 4 отвечал за то, как модель использует инструменты в многошаговых задачах. В роли CTO GigaChain руководил разработкой Python SDK для GigaChat. Его скачали больше миллиона раз.", "For my NeurIPS paper I trained transformers from scratch. I worked on how GigaChat 4 uses tools for long tasks. As CTO of GigaChain, I led development of the GigaChat Python SDK, which has passed one million downloads.")}</p>
<div class="links">${link("https://t.me/robofuture/187", t("Моя работа над GigaChat 4", "My work on GigaChat 4"))}${link("https://github.com/salute-developers/gigachat4", t("Технический отчёт", "Technical report"))}</div>
</div>
</section>
<section id="projects"><h2>${projects}</h2>
<div><div class="grid">${projectCards.slice(0, 4).join("")}</div>
<details class="more"><summary>${icon("M5 12h14M12 5v14")}<span>${t("Все проекты", "All projects")} (${projectCards.length})</span><span>${t("Свернуть", "Show less")}</span></summary><div class="grid">${projectCards.slice(4).join("")}</div></details></div>
</section>
<div id="content"></div>
<section id="media"><h2>${media}</h2>
<div>
<p>${t("В RoboFuture показываю, как дать агенту память, проверить качество его кода и научить его работать с инструментами. В докладе «Сжатие приводит к истине?» рассказываю об экспериментах для NeurIPS.", "On RoboFuture I show how to give agents memory, test their code and teach them to use tools. In my talk on compression and truth, I walk through the experiments behind my NeurIPS paper.")}</p>
<div class="links">${link(paper.talk, t("Смотреть доклад", "Watch the talk (RU)"))}${link("https://t.me/robofuture", "RoboFuture")}</div>
<div class="filters" role="group" aria-label="${t("Тип материала", "Media type")}">${categories.map((key, i) => `<button aria-pressed="${i === 0}" aria-controls="${key}">${mediaLabels[key]}</button>`).join("")}</div>
${categories.map((key) => `<div id="${key}">${data[key].map((item) => `<a class="row" href="${escape(item.url)}"><small>${"platform" in item ? item.platform : key === "videos" ? "YouTube" : "Telegram"} · ${item.date}</small><span>${escape(item.title)}</span>${arrow}</a>`).join("")}</div>`).join("")}
</div>
</section>
<section id="services"><h2>${t("Сотрудничество", "Collaboration")}</h2><div>
<p>${t("Помогу вашей команде собрать прототип агента, найти причины сбоев и проверить, что исправления работают. На конференциях и митапах рассказываю об обучении моделей и показываю агентов в деле.", "I can help your team build an agent, find where it fails and measure whether a fix works. I speak about training models and building agents, with demos from my own projects.")}</p>
${(en
  ? [
      [
        "Strategy session",
        "1.5 hours",
        "We review the problem and choose an architecture and stack. You receive written recommendations.",
      ],
      [
        "Architecture audit",
        "1–2 weeks",
        "I review your agent system and deliver a report with priorities and a roadmap.",
      ],
      [
        "AI agent prototype",
        "2–4 weeks",
        "We write code together, run benchmarks and define launch criteria.",
      ],
      [
        "External AI architect",
        "2–6 months",
        "Weekly architecture reviews and engineering guidance between sessions.",
      ],
    ]
  : [
      [
        "Стратегическая сессия",
        "1,5 часа",
        "Разберём задачу и подберём архитектуру. После встречи пришлю письменные рекомендации.",
      ],
      [
        "Аудит архитектуры",
        "1–2 недели",
        "Изучу агентную систему и подготовлю отчёт с приоритетами и планом изменений.",
      ],
      [
        "Прототип ИИ-агента",
        "2–4 недели",
        "Вместе с командой напишем код, проведём тесты и определим критерии готовности к запуску.",
      ],
      [
        "Внешний AI-архитектор",
        "2–6 месяцев",
        "Разбираем архитектуру один или два раза в неделю. Между встречами консультирую команду.",
      ],
    ]
)
  .map(
    ([title, period, desc]) =>
      `<details><summary>${title}<small>${period}</small>${icon("M5 12h14M12 5v14")}</summary><p>${desc}</p></details>`,
  )
  .join("")}
<div class="links">${link("https://t.me/Krestnikov", t("Обсудить проект", "Discuss a project"))}${link("mailto:" + email + "?subject=" + encodeURIComponent(t("Приглашение выступить", "Speaking invitation")), t("Пригласить выступить", "Invite me to speak"))}</div>
</div></section>
</main>
<dialog aria-label="${t("Студия частиц", "Particle studio")}">
<div class="studio-head"><small><span id="points">65 536</span> ${t("частиц", "particles")} <span id="fps" aria-hidden="true"></span></small>
<small class="hint">${t("Вращайте мышью или стрелками", "Drag or use arrow keys to rotate")}</small>
<button id="close" aria-label="${t("Свернуть", "Close")}">${icon("M5 5l14 14M5 19 19 5")}</button></div>
<div class="tools">
<div class="colors" role="group" aria-label="${t("Цвет", "Color")}">
${[t("Пламя", "Flame"), t("Лёд", "Ice"), t("Сирень", "Lilac")].map((color, i) => `<button aria-label="${color}" aria-pressed="${!i}"></button>`).join("")}
</div>
<label>${t("Скорость", "Speed")}<input type="range" min="0.25" max="2" step=".25" value="1"></label>
<button id="reset">${icon("M3 4v6h6M3 10a9 9 0 1 1 1 7")}${t("Сбросить", "Reset")}</button>
</div>
</dialog>
<footer class="wrap" id="contact">
<div class="sunrise" aria-hidden="true"></div>
<h2>${contact}</h2><div><a class="email" href="mailto:${email}">${email}${arrow}</a>
<div class="links">${link("https://t.me/Krestnikov", "Telegram")}${link("https://github.com/Rai220", "GitHub")}${link("https://www.linkedin.com/in/rai220/", "LinkedIn")}${link("https://habr.com/ru/users/Rai220/", "Habr")}</div></div>
<div class="bottom"><a href="${home}">© ${new Date().getFullYear()} ${name}</a><a href="#top">${t("Наверх", "Top")}${icon("M12 20V4M4 12l8-8 8 8")}</a></div>
</footer>`;
  return shell
    .replace('<html lang="ru">', `<html lang="${lang}">`)
    .replace("<!-- metadata -->", () => metadata)
    .replace("<!-- portfolio -->", () => body);
}
