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
    url: "https://habr.com/ru/articles/724012/",
    date: "2023",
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
const videos = [
  {
    id: "5",
    date: "19.12.2026",
    thumbnail: "https://i.ytimg.com/vi/Cr7MtQMvYZY/mqdefault.jpg",
    url: "https://youtu.be/Cr7MtQMvYZY",
    views: 24800,
    talk: true,
    title: [
      "Оператор агентов — как я веду 30 проектов параллельно",
      "Agent operator: how I run 30 projects in parallel",
    ],
  },
  {
    id: "4",
    date: "26.09.2026",
    thumbnail: "https://i.ytimg.com/vi/Dc98b88qdJg/mqdefault.jpg",
    url: paper.talk,
    views: 13800,
    talk: true,
    title: [
      "90% данных с ошибками, а LLM всё равно выбирает правду",
      "90% of the data is wrong, and the LLM still picks the truth",
    ],
  },
  {
    id: "1",
    title: [
      "Скиллы на базе git — новая память AI-агентов. Мой опыт",
      "Git-based skills — a new kind of memory for AI agents",
    ],
    thumbnail: "https://i.ytimg.com/vi/a-NIeMB-Hj8/mqdefault.jpg",
    url: "https://youtu.be/a-NIeMB-Hj8",
    views: 96300,
    talk: true,
    date: "04.07.2026",
  },
  {
    id: "2",
    title: [
      "Harness и Ralph Loop: тип AI-агентов, который вытесняет всё остальное",
      "Harness & Ralph Loop: the agent type pushing everything else aside",
    ],
    thumbnail: "https://i.ytimg.com/vi/OSG05Xq7np4/mqdefault.jpg",
    url: "https://youtu.be/OSG05Xq7np4",
    views: 43100,
    talk: true,
    date: "27.05.2026",
  },
  {
    id: "3",
    title: [
      "Мы заперли ИИ в цикле и нашли сознание",
      "We locked an AI in a loop and found consciousness",
    ],
    thumbnail: "https://i.ytimg.com/vi/DAbTMw8vn04/mqdefault.jpg",
    url: "https://youtu.be/DAbTMw8vn04",
    views: 12400,
    talk: false,
    date: "21.05.2026",
  },
  {
    id: "6",
    title: [
      "AI-агенты: что это и как их делать",
      "AI agents: what they are and how to build them",
    ],
    thumbnail: "https://i.ytimg.com/vi/Xz9cr3aC7eI/mqdefault.jpg",
    url: "https://youtu.be/Xz9cr3aC7eI",
    views: 23200,
    talk: true,
    date: "04.07.2024",
  },
];
const posts = [
  {
    id: "189",
    url: "https://t.me/robofuture/189",
    title: [
      "Как языковые модели справляются с 3D-проектированием",
      "How language models handle 3D design",
    ],
    date: "12.2026",
  },
  {
    id: "187",
    url: "https://t.me/robofuture/187",
    title: [
      "GigaChat 4 и длинные агентные задачи",
      "GigaChat 4 and long-horizon agent tasks",
    ],
    date: "11.2026",
  },
  {
    id: "184",
    url: "https://t.me/robofuture/184",
    title: [
      "Сколько агентов нужно для 30 проектов?",
      "How many agents do you need for 30 projects?",
    ],
    date: "11.2026",
  },
  {
    id: "173",
    url: "https://t.me/robofuture/173",
    title: [
      "Моя первая статья на NeurIPS и доклад «Сжатие приводит к истине?»",
      "My first NeurIPS paper and a talk on compression and truth",
    ],
    date: "09.2026",
  },
  {
    id: "1",
    title: [
      "AI + генетика — личный генетический консультант на базе агента",
      "AI + genetics — a personal genome consultant built with agents",
    ],
    date: "06.2026",
    url: "https://t.me/robofuture/157",
  },
  {
    id: "2",
    title: [
      "Truth as a Compression Artifact — почему модели предпочитают «правду»",
      "Truth as a Compression Artifact — why models prefer “truth”",
    ],
    date: "04.2026",
    url: "https://t.me/robofuture/147",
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
      date: "22.03.2023",
      url: "https://habr.com/ru/articles/724012/",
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
    videos: videos.map(translate),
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
