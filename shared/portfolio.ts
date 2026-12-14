export const paper = {
  title: "Truth as a Compression Artifact in Language Model Training",
  url: "https://neurips.cc/virtual/2026/poster/151250",
  arxiv: "https://arxiv.org/abs/2603.11749",
  review: "https://openreview.net/forum?id=bmm89qsE0w",
  talk: "https://youtu.be/Dc98b88qdJg",
};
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
      "Официальный Python SDK для GigaChat. Более миллиона загрузок на PyPI.",
      "The official GigaChat Python SDK with over one million downloads on PyPI.",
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
      "Platform for LLM apps and AI agents: tools, memory, orchestration, integrations.",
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
      "Proxy that adds GigaChat support to any tool using the OpenAI API.",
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
  {
    id: "6",
    title: "agents_debates",
    description: [
      "Мультиагентная система дебатов — AI-агенты ведут аргументированную дискуссию.",
      "Multi-agent debate system — AI agents argue a given topic.",
    ],
    tech: ["Python", "Multi-Agent", "LLM"],
    language: "Python",
    url: "https://github.com/Rai220/agents_debates",
    tags: ["multi-agent", "research"],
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
      "Черное Зеркало своими руками — обучаем бота на базе истории чатов",
      "Black Mirror DIY — training a bot on your chat history",
    ],
    url: "https://habr.com/ru/articles/453314/",
    date: "05.2019",
    platform: "Habr",
  },
];
const videos = [
  {
    id: "4",
    date: "26.09.2026",
    thumbnail: "https://i.ytimg.com/vi/Dc98b88qdJg/mqdefault.jpg",
    url: paper.talk,
    title: [
      "Сжатие приводит к истине? Как LLM выбирает, во что верить",
      "Does compression lead to truth? How LLMs choose what to believe",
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
    date: "21.05.2026",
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
    id: "176",
    url: "https://t.me/robofuture/176",
    title: [
      "Проверяю Fable 5.2 на korovany_bench",
      "Testing Fable 5.2 on korovany_bench",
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
    id: "3",
    title: [
      "korovany_bench — самый честный бенчмарк кодовых моделей",
      "korovany_bench — the most honest coding-model benchmark",
    ],
    date: "07.2026",
    url: "https://t.me/robofuture/162",
  },
  {
    id: "1",
    title: [
      "AI + генетика — личный генетический консультант на базе агента",
      "AI + genetics — a personal genome consultant built with agents",
    ],
    date: "07.2026",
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
    skills,
    stats: [
      {
        id: "2",
        label: index ? "GigaChat SDK downloads" : "загрузок GigaChat SDK",
        value: 1000000,
        displayValue: "1M+",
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
