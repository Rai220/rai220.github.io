import {
  ArrowUpRight,
  Plus,
  Minus,
  GitFork,
  ChartNoAxesCombined,
  Users,
  Box,
  Network,
} from "lucide-react";
import { useState } from "react";
import { paper, portfolio, type Language } from "../../../shared/portfolio";

export function Work({ lang }: { lang: Language }) {
  const en = lang === "en";
  return (
    <>
      <section id="impact">
        <h2>{en ? "About me" : "Обо мне"}</h2>
        <div className="bio">
          <p>
            {en
              ? "I work as an individual contributor. I write the code, design experiments and test whether an agent can finish a real task. In korovany_bench, I give several models the same game brief and play what they build."
              : "Я инженер-практик. Сам пишу код, ставлю эксперименты и проверяю, справится ли агент с реальной задачей. Например, в korovany_bench я даю разным моделям одно задание на разработку игры, а потом играю в то, что получилось."}
          </p>
          <p>
            {en
              ? "For my NeurIPS 2026 paper, I trained transformers from scratch. At Sber I worked on how GigaChat 4 handles long tasks with tools. As CTO of GigaChain, I led development of the GigaChat Python SDK, which has passed one million downloads."
              : "Для своей статьи на NeurIPS 2026 я обучал трансформеры с нуля. В команде GigaChat 4 отвечал за то, как модель использует инструменты в многошаговых задачах. В роли CTO GigaChain руководил разработкой Python SDK для GigaChat. Его скачали больше миллиона раз."}
          </p>
          <div className="links">
            <a href="https://github.com/Rai220/korovany/">
              {en ? "Game benchmark" : "Бенчмарк с играми"}
              <ArrowUpRight size={17} />
            </a>
            <a href="https://t.me/robofuture/187">
              {en ? "My work on GigaChat 4" : "Моя работа над GigaChat 4"}
              <ArrowUpRight size={17} />
            </a>
            <a href="https://github.com/salute-developers/gigachat4">
              {en ? "Technical report" : "Технический отчёт"}
              <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
      </section>
      <Projects lang={lang} />
      <Content lang={lang} />
      <section id="services">
        <h2>{en ? "Collaboration" : "Сотрудничество"}</h2>
        <div className="bio">
          <p>
            {en
              ? "I can help your team build an agent, find out where it fails and measure whether a fix works. I also give talks on training language models and building agents, with demos from my own projects."
              : "Помогу вашей команде собрать прототип агента, найти причины сбоев и проверить, что исправления работают. На конференциях и митапах рассказываю об обучении моделей и показываю агентов в деле."}
          </p>
          <Formats lang={lang} />
          <div className="links">
            <a href="https://t.me/Krestnikov">
              {en ? "Discuss a project" : "Обсудить проект"}{" "}
              <ArrowUpRight size={18} />
            </a>
            <a
              href={
                "mailto:k.krestnikov@gmail.com?subject=" +
                encodeURIComponent(
                  en ? "Speaking invitation" : "Приглашение выступить",
                )
              }
            >
              {en ? "Invite me to speak" : "Пригласить выступить"}
              <ArrowUpRight size={18} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

function Projects({ lang }: { lang: Language }) {
  const [all, setAll] = useState(false);
  const { projects } = portfolio[lang];
  const en = lang === "en";
  return (
    <section id="projects">
      <h2>{en ? "Projects" : "Проекты"}</h2>
      <div>
        <div className="projects">
          {projects.slice(0, all ? projects.length : 4).map((item) => (
            <a key={item.id} href={item.url}>
              <ProjectIcon title={item.title} />
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <ArrowUpRight />
            </a>
          ))}
        </div>
        <button
          className="more"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? <Minus /> : <Plus />}
          {all
            ? en
              ? "Show less"
              : "Свернуть"
            : (en ? "All projects" : "Все проекты") +
              " (" +
              projects.length +
              ")"}
        </button>
      </div>
    </section>
  );
}

function Content({ lang }: { lang: Language }) {
  const [category, select] = useState<"articles" | "videos" | "posts">(
    "articles",
  );
  const en = lang === "en";
  const menu = {
    articles: en ? "Articles" : "Статьи",
    videos: en ? "Videos" : "Видео",
    posts: en ? "Posts" : "Посты",
  };
  return (
    <section id="content">
      <h2>{en ? "Media" : "Материалы"}</h2>
      <div>
        <div className="bio media-intro">
          <p>
            {en
              ? "I run RoboFuture, where I share what I learn from building agents and training models. In this talk, I walk through the experiments behind my NeurIPS paper."
              : "В RoboFuture показываю, как дать агенту память, проверить качество его кода и научить его работать с инструментами. В докладе «Сжатие приводит к истине?» рассказываю, как устроено исследование для NeurIPS."}
          </p>
          <div className="links">
            <a href={paper.talk}>
              {en ? "Watch the talk (RU)" : "Смотреть доклад"}
              <ArrowUpRight size={17} />
            </a>
            <a href="https://t.me/robofuture">
              RoboFuture
              <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
        <div className="filters">
          {(Object.keys(menu) as (keyof typeof menu)[]).map((k) => (
            <button
              key={k}
              aria-pressed={k === category}
              onClick={() => select(k)}
            >
              {menu[k]}
            </button>
          ))}
        </div>
        {portfolio[lang][category].map((item) => (
          <a className="row" key={item.url} href={item.url}>
            <small>
              {"platform" in item
                ? item.platform
                : category === "videos"
                  ? "YouTube"
                  : "Telegram"}{" "}
              · {item.date}
            </small>
            <span>{item.title}</span>
            <ArrowUpRight size={19} />
          </a>
        ))}
      </div>
    </section>
  );
}

function ProjectIcon({ title }: { title: string }) {
  const icons: Record<string, typeof GitFork> = {
    "harness-bench-fast": ChartNoAxesCombined,
    crew_template: Users,
    gigachat: Box,
    GigaChain: Network,
  };
  const Icon = icons[title] ?? GitFork;
  return <Icon size={23} />;
}

function Formats({ lang }: { lang: Language }) {
  const formats =
    lang === "ru"
      ? [
          [
            "Стратегическая сессия",
            "1,5 часа",
            "Разберём задачу, подберём архитектуру и стек. После встречи пришлю письменные рекомендации.",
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
      : [
          [
            "Strategy session",
            "1.5 hours",
            "We review the problem and choose an architecture and stack. I send written recommendations after the call.",
          ],
          [
            "Architecture audit",
            "1–2 weeks",
            "I review your agent system and deliver a report with priorities and a roadmap.",
          ],
          [
            "AI agent prototype",
            "2–4 weeks",
            "We write the code together, run benchmarks and define launch criteria.",
          ],
          [
            "External AI architect",
            "2–6 months",
            "We meet once or twice a week for architecture reviews. I advise the team between meetings.",
          ],
        ];
  return (
    <div className="formats">
      {formats.map(([title, duration, description]) => (
        <details key={title}>
          <summary>
            {title}
            <small>{duration}</small>
            <Plus size={18} />
          </summary>
          <p>{description}</p>
        </details>
      ))}
    </div>
  );
}
