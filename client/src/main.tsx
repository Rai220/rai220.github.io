import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const root = document.getElementById("root")!;
if (
  root.querySelector("#top") &&
  ["/", "/index.html"].includes(location.pathname)
) {
  hydrateRoot(root, <App />);
} else {
  createRoot(root).render(<App />);
}

if (import.meta.env.PROD) {
  const id = "G-RY8EJ63KRL";
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  const w = window as Window & { dataLayer?: unknown[] };
  const queue = (w.dataLayer ??= []);
  function gtag(..._args: unknown[]) {
    queue.push(arguments);
  }
  gtag("js", new Date());
  gtag("config", id);
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a");
      if (link?.hash === "#contact") {
        gtag("event", "cta_hero_click");
      } else if (link?.closest("#services")) {
        gtag("event", "cta_services_click");
      } else if (link && link.origin !== location.origin) {
        gtag("event", "external_link_click", {
          label: link.hostname || link.protocol,
          project: link.querySelector("h3")?.textContent,
        });
      }
      const button = event.target.closest<HTMLButtonElement>("button[lang]");
      if (button && button.lang !== document.documentElement.lang) {
        gtag("event", "language_switch", {
          from: document.documentElement.lang,
          to: button.lang,
        });
      }
    },
    true,
  );
  document.head.append(script);
}
