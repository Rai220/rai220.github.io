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
import { portfolio, type Language } from "../../../shared/portfolio";

export function Work({ lang }: { lang: Language }) {
  const en = lang === "en";
  return (
    <>
      <section id="impact">
        <h2>{en ? "About me" : "Обо мне"}</h2>
        <div className="bio">
          <p>
            {en
              ? "On the GigaChat 4 team, I’m responsible for how the model works in agent harnesses and handles long tasks. For example, can it write code, run tests and fix errors without human guidance?"
              : "В команде GigaChat 4 я отвечаю за то, как модель работает в агентных средах и справляется с длинными задачами. Сможет ли она, например, написать код, запустить тесты и исправить ошибки без подсказок человека?"}
          </p>
          <p>
            {en
              ? "As CTO of GigaChain, I led the development of the GigaChat Python SDK. It has been downloaded over a million times. I share experiments with agents and language models on RoboFuture."
              : "В роли CTO GigaChain руководил разработкой Python SDK для GigaChat. Библиотеку скачали больше миллиона раз. Об экспериментах с агентами и языковыми моделями пишу в канале RoboFuture."}
          </p>
          <div className="links">
            <a href="https://t.me/robofuture/187">
              {en ? "My work on GigaChat 4" : "Моя работа над GigaChat 4"}
              <ArrowUpRight size={17} />
            </a>
            <a href="https://github.com/salute-developers/gigachat4">
              {en ? "Technical report" : "Технический отчёт"}
              <ArrowUpRight size={17} />
            </a>
            <a href="https://t.me/robofuture">
              RoboFuture <ArrowUpRight size={17} />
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
              ? "I help engineering teams design AI agents, choose evaluation methods and test prototypes on real tasks. I also mentor technical leads and speak about LLM research."
              : "Помогаю инженерным командам проектировать ИИ-агентов, выбирать метрики качества и проверять прототипы на реальных задачах. Консультирую технических руководителей и выступаю с докладами об исследованиях LLM."}
          </p>
          <Formats lang={lang} />
          <a href="https://t.me/Krestnikov">
            {en ? "Discuss a project" : "Обсудить проект"}{" "}
            <ArrowUpRight size={18} />
          </a>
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
