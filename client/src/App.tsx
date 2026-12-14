import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Github,
  Send,
  Youtube,
  Menu,
  X,
} from "lucide-react";
import { Knot } from "./components/Knot";
import { Work } from "./components/Work";
import { Research } from "./components/Research";
import type { Language } from "../../shared/portfolio";

function initialLanguage(): Language {
  try {
    return localStorage.getItem("lang") === "en" ? "en" : "ru";
  } catch {
    return "ru";
  }
}
const github = "https://github.com/Rai220";
const email = "k.krestnikov@gmail.com";

export default function App() {
  const [lang, updateLanguage] = useState<Language>("ru");
  useEffect(() => updateLanguage(initialLanguage()), []);
  function setLang(value: Language) {
    updateLanguage(value);
    try {
      localStorage.setItem("lang", value);
    } catch {
      /* Storage can be disabled. */
    }
  }

  const en = lang === "en";
  const name = en ? "Konstantin Krestnikov" : "Константин Крестников";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      name +
      (en ? " — AI Engineer & Evangelist" : " — AI-инженер и евангелист");
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        en
          ? "Konstantin Krestnikov (Rai220). I build AI agents, train language models and run RoboFuture. NeurIPS 2026 author. Projects, talks and collaboration."
          : "Константин Крестников (Rai220). Создаю ИИ-агентов, обучаю языковые модели и веду RoboFuture. Автор статьи на NeurIPS 2026. Проекты, доклады и сотрудничество.",
      );
  }, [lang, name, en]);
  useEffect(() => {
    function followLink() {
      const target = document.getElementById(location.hash.slice(1));
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView();
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);
  if (
    typeof location !== "undefined" &&
    location.pathname !== "/" &&
    location.pathname !== "/index.html"
  )
    return (
      <main>
        <h1>404</h1>
        <a href="/">{en ? "Back home" : "На главную"}</a>
      </main>
    );
  return (
    <div id="top">
      <Header lang={lang} name={name} setLang={setLang} />
      <main>
        <div className="hero">
          <div className="intro">
            <div className="role">AI Engineer (IC) &amp; Evangelist</div>
            <h1>
              {name.split(" ")[0]}
              <br />
              {name.split(" ")[1]}
              <span>.</span>
            </h1>
            <p>
              {en
                ? "I build AI agents and train language models. In my talks and on RoboFuture, I share the code and experiments behind them."
                : "Создаю ИИ-агентов и обучаю языковые модели. Делюсь кодом и результатами экспериментов на конференциях и в канале RoboFuture."}
            </p>
            <div className="links socials">
              <a href={github}>
                <Github />
                GitHub
              </a>
              <a href="https://t.me/robofuture">
                <Send />
                RoboFuture
              </a>
              <a href="https://www.youtube.com/@robofuture">
                <Youtube />
                YouTube
              </a>
            </div>
          </div>
          <Knot lang={lang} />
        </div>
        <Research lang={lang} />
        <Work lang={lang} />
      </main>
      <footer id="contact">
        <h2>{en ? "Get in touch" : "Связаться"}</h2>
        <a className="email" href={"mailto:" + email}>
          {email}
          <ArrowUpRight />
        </a>
        <div className="links">
          <a href="https://t.me/Krestnikov">Telegram</a>
          <a href={github}>GitHub</a>
          <a href="https://www.linkedin.com/in/rai220/">LinkedIn</a>
          <a href="https://habr.com/ru/users/Rai220/">Habr</a>
        </div>
        <div className="end">
          <span suppressHydrationWarning>
            © {new Date().getFullYear()} {name}
          </span>
          <a href="#top">
            {en ? "Top" : "Наверх"}
            <ArrowUp size={16} />
          </a>
        </div>
      </footer>
    </div>
  );
}

function Header({
  lang,
  name,
  setLang,
}: {
  lang: Language;
  name: string;
  setLang: (value: Language) => void;
}) {
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) nav.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [open]);
  const en = lang === "en";
  return (
    <header
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          e.currentTarget.querySelector<HTMLButtonElement>(".menu")?.focus();
        }
      }}
    >
      <a href="#top" onClick={() => setOpen(false)} aria-label={name}>
        <img src="/kk.svg" width="57" height="38" alt="KK" />
      </a>
      <nav
        ref={nav}
        id="nav"
        className={open ? "expanded" : ""}
        onClick={() => setOpen(false)}
      >
        <a href="#impact">{en ? "About" : "Обо мне"}</a>
        <a
          href="#research"
          onClick={() => {
            const panel =
              document.querySelector<HTMLDetailsElement>("#research");
            if (panel) panel.open = true;
          }}
        >
          {en ? "Research" : "Исследования"}
        </a>
        <a href="#projects">{en ? "Projects" : "Проекты"}</a>
        <a href="#content">{en ? "Media" : "Материалы"}</a>
      </nav>
      <div className="actions">
        <div className="lang">
          {(["ru", "en"] as const).map((l) => (
            <button
              key={l}
              lang={l}
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
            >
              {l}
            </button>
          ))}
        </div>
        <a className="contact" href="#contact" onClick={() => setOpen(false)}>
          {en ? "Get in touch" : "Связаться"}
          <ArrowUpRight size={17} />
        </a>
        <button
          className="menu"
          aria-controls="nav"
          aria-expanded={open}
          aria-label={en ? "Menu" : "Меню"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
