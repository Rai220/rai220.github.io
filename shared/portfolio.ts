export const paper = {
  title: "Truth as a Compression Artifact in Language Model Training",
  url: "https://neurips.cc/virtual/2026/poster/151250",
  arxiv: "https://arxiv.org/abs/2603.11749",
  review: "https://openreview.net/forum?id=bmm89qsE0w",
  talk: "https://youtu.be/Dc98b88qdJg",
};
/**
 * Downloads of the `gigachat` package from PyPI: all of them, and those of the last year.
 * `npx tsx scripts/downloads.ts` counts them again in the public logs.
 */
export const downloads = { total: 2186814, year: 1538397, day: "25.12.2026" };
/** Agentic benchmarks of GigaChat 3.5 Ultra and GigaChat 4 708B in per cent, from the technical report. */
export const scores: [name: string, before: number, after: number][] = [
  ["CoworkBench", 25, 83],
  ["Terminal-Bench 2.0", 30.3, 71.3],
  ["NL2Repo", 5, 30.9],
  ["SWE-bench Verified", 64.7, 80.9],
];
const projects = [
  {
    id: "7",
    title: "harness-bench-fast",
    url: "https://github.com/ai-forever/harness-bench-fast",
    tech: ["Evaluation", "LLM"],
    description: [
      "Тесты для быстрой оценки языковых моделей в агентных средах.",
      "A fast benchmark for evaluating language models in agent harnesses.",
    ],
  },
  {
    id: "8",
    title: "crew_template",
    url: "https://github.com/Rai220/crew_template",
    tech: ["Agents", "Workflow"],
    description: [
      "Шаблон агента с локальной памятью и журналом задач, который можно переносить между проектами.",
      "A portable agent template with local memory and a task log.",
    ],
  },
  {
    id: "1",
    title: "gigachat",
    description: [
      "Официальный Python SDK для GigaChat. Больше двух миллионов загрузок с PyPI.",
      "The official GigaChat Python SDK with over two million downloads on PyPI.",
    ],
    tech: ["Python", "SDK", "API"],
    language: "Python",
    url: "https://github.com/ai-forever/gigachat",
    tags: ["sdk", "api", "gigachat"],
  },
  {
    id: "2",
    title: "GigaChain",
    description: [
      "Инструменты для создания приложений и ИИ-агентов на базе GigaChat.",
      "Tools for building applications and AI agents on GigaChat.",
    ],
    tech: ["Python", "LangChain", "LLM", "Agents"],
    language: "Python",
    url: "https://github.com/ai-forever/gigachain",
    tags: ["platform", "llm", "agents"],
  },
  {
    id: "3",
    title: "gpt2giga",
    description: [
      "Прокси для подключения GigaChat к инструментам с поддержкой OpenAI API.",
      "A proxy that connects GigaChat to tools that support the OpenAI API.",
    ],
    tech: ["Python", "Proxy", "API"],
    language: "Python",
    url: "https://github.com/ai-forever/gpt2giga",
    tags: ["proxy", "openai", "gigachat"],
  },
  {
    id: "4",
    title: "langchain-gigachat",
    description: [
      "Интеграция GigaChat с LangChain для агентных пайплайнов.",
      "GigaChat integration with LangChain for agent pipelines.",
    ],
    tech: ["Python", "LangChain", "Integration"],
    language: "Python",
    url: "https://github.com/ai-forever/langchain-gigachat",
    tags: ["langchain", "integration"],
  },
  {
    id: "5",
    title: "gigachain_telegram_bot",
    description: [
      "Telegram-бот техподдержки на GigaChain. Мультиагентный шаблон с GigaGraph.",
      "Support Telegram bot on GigaChain. Multi-agent template with GigaGraph.",
    ],
    tech: ["Python", "Telegram", "Agents"],
    language: "Python",
    url: "https://github.com/Rai220/gigachain_telegram_bot",
    tags: ["telegram", "support", "agents"],
  },
];
const skills = [
  { id: "tech-1", name: "Python", proficiency: 0, category: "tech" },
  {
    id: "tech-2",
    name: "LangChain / LangGraph",
    proficiency: 0,
    category: "tech",
  },
  { id: "tech-3", name: "MCP / tools", proficiency: 0, category: "tech" },
  { id: "tech-4", name: "LLM orchestration", proficiency: 0, category: "tech" },
  { id: "tech-5", name: "RAG / evals", proficiency: 0, category: "tech" },
  {
    id: "tech-6",
    name: "multi-agent systems",
    proficiency: 0,
    category: "tech",
  },
  { id: "tech-7", name: "SDK/API design", proficiency: 0, category: "tech" },
  { id: "tech-8", name: "observability", proficiency: 0, category: "tech" },
];
// The code-running bot appears in the conversation, the timeline and the reading list.
export const codeBot = {
  url: "https://habr.com/ru/articles/724012/",
  date: "22.03.2023",
  award: "https://habr.com/ru/specials/728404/",
};
const articles = [
  {
    id: "1",
    title: [
      "AI-агент на GigaChat и LangGraph: от архитектуры до валидации — полный гайд на примере Lean Canvas",
      "AI Agent on GigaChat & LangGraph: from architecture to validation — full guide using Lean Canvas",
    ],
    url: "https://habr.com/ru/companies/sberbank/articles/941340/",
    date: "2025",
    platform: "Habr",
  },
  {
    id: "2",
    title: [
      "Разработка и применение мультиагентных систем в корпоративной среде",
      "Development and application of multi-agent systems in enterprise",
    ],
    url: "https://sberlabs.com/publications?publication=4605",
    date: "2025",
    platform: "Sber Labs",
  },
  {
    id: "3",
    title: [
      "Какой плащ был у Понтия Пилата? Отвечает GigaChat — тестируем возможности LLM",
      "What cloak did Pontius Pilate wear? GigaChat answers — testing LLM capabilities",
    ],
    url: "https://habr.com/ru/companies/sberdevices/articles/794773/",
    date: "2024",
    platform: "Habr",
  },
  {
    id: "4",
    title: [
      "Приделываем руки к ChatGPT: бот, который исполняет код в рантайме",
      "Giving ChatGPT hands: a bot that executes code at runtime",
    ],
    url: codeBot.url,
    date: codeBot.date,
    platform: "Habr",
  },
  {
    id: "5",
    title: [
      "Переносим свою картину мира в чат-бота на базе GPT-3",
      "Transferring your worldview into a GPT-3 chatbot",
    ],
    url: "https://habr.com/ru/articles/712534/",
    date: "01.2023",
    platform: "Habr",
  },
  {
    id: "6",
    title: [
      "Черное Зеркало своими руками — обучаем бота на базе своей истории чатов",
      "Black Mirror DIY — training a bot on your chat history",
    ],
    url: "https://habr.com/ru/articles/453314/",
    date: "05.2019",
    platform: "Habr",
  },
];
/** The day the views and reactions below were read from the public counters. */
export const counted = "27.12.2026";
/** A talk about agents from the summer of 2024, too old for the lists of this year. */
export const firstTalk = { url: "https://youtu.be/Xz9cr3aC7eI", views: 23289 };
/**
 * A selection of the most watched videos of the year, the most watched first. `about` says what it is.
 * Each needs a still in client/src/world/cinema/stills.
 */
const videos = [
  {
    id: "1",
    title: ["Скиллы на базе git — новая память AI-агентов. Мой опыт", "Git-based skills — a new kind of memory for AI agents"],
    about: ["доклад на Agentic Dev Conf", "talk at Agentic Dev Conf"],
    thumbnail: "https://i.ytimg.com/vi/a-NIeMB-Hj8/mqdefault.jpg",
    url: "https://youtu.be/a-NIeMB-Hj8",
    views: 96365,
    talk: true,
    date: "04.07.2026",
  },
  {
    id: "2",
    title: ["Harness и Ralph Loop: тип AI-агентов, который вытесняет всё остальное", "Harness & Ralph Loop: the agent type pushing everything else aside"],
    about: ["доклад на Data Fest", "talk at Data Fest"],
    thumbnail: "https://i.ytimg.com/vi/OSG05Xq7np4/mqdefault.jpg",
    url: "https://youtu.be/OSG05Xq7np4",
    views: 43129,
    talk: true,
    date: "27.05.2026",
  },
  {
    id: "5",
    title: ["Оператор агентов — как я веду 30 проектов параллельно", "Agent operator: how I run 30 projects in parallel"],
    about: ["доклад", "talk"],
    thumbnail: "https://i.ytimg.com/vi/Cr7MtQMvYZY/mqdefault.jpg",
    url: "https://youtu.be/Cr7MtQMvYZY",
    views: 24863,
    talk: true,
    date: "19.12.2026",
  },
  {
    id: "4",
    title: ["90% данных с ошибками, а LLM всё равно выбирает правду", "90% of the data is wrong, and the LLM still picks the truth"],
    about: ["доклад на AI R&D Day о статье с NeurIPS", "talk at AI R&D Day about the NeurIPS paper"],
    thumbnail: "https://i.ytimg.com/vi/Dc98b88qdJg/mqdefault.jpg",
    url: paper.talk,
    views: 13860,
    talk: true,
    date: "26.09.2026",
  },
  {
    id: "3",
    title: ["Мы заперли ИИ в цикле и нашли сознание", "We locked an AI in a loop and found consciousness"],
    about: ["подкаст «Кеды профессора»", "guest on the Kedy Professora podcast"],
    thumbnail: "https://i.ytimg.com/vi/DAbTMw8vn04/mqdefault.jpg",
    url: "https://youtu.be/DAbTMw8vn04",
    views: 12475,
    talk: false,
    date: "21.05.2026",
  },
  {
    id: "7",
    title: ["Запускаем и изучаем OpenClaw — автономного AI-агента, который живёт 24/7 на твоём сервере", "Setting up and studying OpenClaw, an agent that lives on your server around the clock"],
    about: ["вебинар", "webinar"],
    thumbnail: "https://i.ytimg.com/vi/0TQFhuv1PVA/mqdefault.jpg",
    url: "https://youtu.be/0TQFhuv1PVA",
    views: 8605,
    talk: false,
    date: "03.03.2026",
  },
];
/** A selection of the most read posts of the year, the most read first. Announcements of the videos above are not in it. */
const posts = [
  {
    id: "145",
    title: ["Anima: за пять дней агент прожил 13 поколений и остановился сам", "Anima: in five days an agent lived through 13 generations and stopped on its own"],
    url: "https://t.me/robofuture/145",
    views: 23300,
    reactions: 152,
    date: "21.03.2026",
  },
  {
    id: "157",
    title: ["AI + генетика: как я сделал себе личного генетического консультанта", "AI + genetics: how I built my own genetic counsellor"],
    url: "https://t.me/robofuture/157",
    views: 18000,
    reactions: 156,
    date: "23.06.2026",
  },
  {
    id: "167",
    title: ["Команда агентов-персонажей вместо чатов и папок с проектами", "A team of agent characters instead of chats and project folders"],
    url: "https://t.me/robofuture/167",
    views: 14000,
    reactions: 160,
    date: "15.08.2026",
  },
  {
    id: "187",
    title: ["GigaChat 4: наш главный рабочий итог года", "GigaChat 4, our main result of the year"],
    url: "https://t.me/robofuture/187",
    views: 11000,
    reactions: 307,
    date: "26.11.2026",
  },
  {
    id: "173",
    title: ["Мою первую серьёзную научную статью приняли на NeurIPS 2026", "My first serious research paper was accepted at NeurIPS 2026"],
    url: "https://t.me/robofuture/173",
    views: 10600,
    reactions: 223,
    date: "26.09.2026",
  },
  {
    id: "186",
    title: ["3D-игра в духе Elite для Dendy: один запрос и 20 минут", "A 3D game in the spirit of Elite for the NES: one prompt, 20 minutes"],
    url: "https://t.me/robofuture/186",
    views: 8780,
    reactions: 84,
    date: "17.11.2026",
  },
];

/**
 * What was built or predicted early, and when others came out with it. Both sides need a public source with a date.
 * `sign` is the picture the mosaic shows for it, see client/src/world/pictures.ts.
 */
const forecasts = [
  {
    sign: "Speaker",
    said: {
      date: "09.02.2013",
      url: "https://youtu.be/PFFYTygZ2Vs",
      text: ["Собрали говорящий куб: ставишь его дома и разговариваешь.", "We built a talking cube to keep at home and have a conversation with."],
    },
    came: { date: "06.11.2014", url: "https://techcrunch.com/2014/11/06/amazon-echo/", text: ["Amazon показала колонку Echo.", "Amazon announced the Echo speaker."] },
  },
  {
    sign: "Game",
    said: {
      date: "31.10.2019",
      url: "https://t.me/robofuture/14",
      text: ["Целая игра с графикой, физикой и правилами поместится в одну нейросеть.", "A whole game with its graphics, physics and rules will fit into one neural network."],
    },
    came: { date: "27.08.2024", url: "https://arxiv.org/abs/2408.14837", text: ["GameNGen: нейросеть сама рисует Doom, и в него можно играть.", "GameNGen: a neural network draws a playable Doom by itself."] },
  },
  {
    sign: "Robot",
    said: {
      date: "08.11.2019",
      url: "https://t.me/robofuture/22",
      text: ["Через 1–3 года выйдет домашний робот дешевле $1000.", "A home robot for less than $1,000 will come out in one to three years."],
    },
    came: { date: "28.09.2021", url: "https://www.aboutamazon.com/news/devices/meet-astro-a-home-robot-unlike-any-other", text: ["Amazon представила робота Astro за $999,99.", "Amazon introduced the Astro robot for $999.99."] },
  },
  {
    sign: "Code",
    said: {
      date: codeBot.date,
      url: codeBot.url,
      text: ["Мой бот на GPT-4 сам пишет код, запускает его и чинит ошибки.", "My GPT-4 bot writes code, runs it and repairs its own errors."],
    },
    came: { date: "23.03.2023", url: "https://openai.com/index/chatgpt-plugins/", text: ["OpenAI анонсировала Code Interpreter.", "OpenAI announced Code Interpreter."] },
  },
  {
    sign: "Bridge",
    said: {
      date: "01.12.2026",
      url: "https://t.me/robofuture/189",
      text: ["После программистов и математиков ИИ возьмётся за инженеров: промышленный дизайн, строительство, схемотехнику.", "After programmers and mathematicians, AI will turn to engineers: industrial design, construction, circuits."],
    },
  },
];

function localize(lang: "ru" | "en") {
  const index = lang === "ru" ? 0 : 1;
  function translate<T extends { title: string[] }>(item: T) {
    const { title, ...rest } = item;
    return { ...rest, title: title[index] };
  }
  return {
    articles: [
      {
        id: "0",
        title: paper.title,
        url: paper.url,
        platform: "NeurIPS",
        date: "2026",
      },
      ...articles.map(translate),
    ],
    projects: projects.map((item) => ({
      ...item,
      description: item.description[index],
    })),
    posts: posts.map(translate),
    videos: videos.map(translate).map((item) => ({ ...item, about: item.about[index] })),
    forecasts: forecasts.map(({ said, came, ...rest }) => ({ ...rest, said: { ...said, text: said.text[index] }, ...(came && { came: { ...came, text: came.text[index] } }) })),
    skills,
    stats: [
      {
        id: "2",
        label: index ? "GigaChat SDK downloads" : "загрузок GigaChat SDK",
        value: downloads.total,
        displayValue: `${(downloads.total / 1e6).toFixed(1)}M`,
      },
      {
        id: "3",
        label: paper.title,
        value: 2026,
        displayValue: "NeurIPS 2026",
      },
    ],
  };
}
export const portfolio = { ru: localize("ru"), en: localize("en") };
export type Language = keyof typeof portfolio;
