import { ArrowUpRight, ChevronDown } from "lucide-react";
import { paper, type Language } from "../../../shared/portfolio";

function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 520 220"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      {Array.from({ length: 50 }, (_, i) => (
        <path
          key={i}
          stroke="currentColor"
          strokeWidth=".85"
          d={`M-10 ${225 - i * 1.6} C 160 ${200 - i * 5.5} 190 ${-170 + i * 11} 335 ${116 + i * 1.9} S 540 ${75 - i * 5} 600 100`}
        />
      ))}
    </svg>
  );
}

export function Research({ lang }: { lang: Language }) {
  const en = lang === "en";
  return (
    <details id="research">
      <summary>
        <span className="tag">
          <span>NeurIPS 2026</span> {en ? "Main track" : "Основной трек"}
        </span>
        <h2 lang="en">{paper.title}</h2>
        <Wave />
        <span className="circle">
          <ChevronDown />
        </span>
      </summary>
      <div className="abstract">
        <h3>
          {en
            ? "What happens when half the solutions are wrong?"
            : "Что выберет модель, если половина решений неверна?"}
        </h3>
        <p>
          {en
            ? "I trained transformers from scratch on math problems with conflicting solutions. In an experiment with random errors, an 86M-parameter model assigned 59% of the probability mass to the correct answer among the candidate solutions. When mistakes followed a consistent rule, the preference for the correct answer disappeared."
            : "Я обучал трансформеры с нуля на математических задачах с противоречивыми решениями. В эксперименте со случайными ошибками модель на 86 млн параметров отдала верному ответу 59% вероятности среди всех рассматриваемых вариантов. Когда ошибки подчинялись одному правилу, преимущество верного ответа исчезало."}
        </p>
        <div className="links">
          {[
            [paper.url, en ? "NeurIPS poster" : "Постер NeurIPS"],
            [paper.arxiv, "arXiv"],
            [paper.review, "OpenReview"],
            [paper.talk, en ? "Talk (RU)" : "Доклад"],
          ].map(([url, label]) => (
            <a key={url} href={url}>
              {label}
              <ArrowUpRight size={16} />
            </a>
          ))}
        </div>
      </div>
    </details>
  );
}
