if (
  location.hostname === "krestnikov.org" ||
  location.hostname === "www.krestnikov.org"
) {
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
      if (link?.matches(".language")) {
        gtag("event", "language_switch", {
          from: document.documentElement.lang,
          to: link.lang,
        });
      } else if (link?.hash === "#contact") {
        gtag("event", "cta_hero_click");
      } else if (link?.closest("#services")) {
        gtag("event", "cta_services_click");
      } else if (link && link.origin !== location.origin) {
        gtag("event", "external_link_click", {
          label: link.hostname || link.protocol,
          project: link.closest("article")?.querySelector("h3")?.textContent,
        });
      }
    },
    true,
  );
  window.addEventListener("load", () => document.head.append(script), {
    once: true,
  });
}
