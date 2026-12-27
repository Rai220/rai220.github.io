import "./atlas.css";

// These are landmarks in the painting in scripts/atlas.mjs, in a 1000 x 1000 square.
const points = [
  [435, 907, 0],
  [567, 792, 1],
  [407, 705, 2],
  [591, 618, 12],
  [423, 535, 25],
  [565, 441, 31],
  [440, 357, 45],
  [583, 246, 100],
  [525, 129, 189],
];
const trail = `M435 907 C430 864 589 846 567 792
  S387 745 407 705 S609 659 591 618 S391 574 423 535
  S582 483 565 441 S419 391 440 357 S612 292 583 246
  S493 193 525 129`;

/** Both sets of labels point to real anchors so the route can be opened in a new tab. */
export function atlas(links: HTMLAnchorElement[], english: boolean) {
  const t = (ru: string, en: string) => (english ? en : ru);
  const items = [{ hash: "#top", textContent: t("Озеро", "Lake") }, ...links];
  const landscape = english
    ? ["Pier", "Base camp", "Campfire", "Cinema", "Mosaic", "Dunes", "Salt flat", "Trail", "Summit"]
    : ["Причал", "Лагерь", "Костёр", "Кинотеатр", "Мозаика", "Дюны", "Солончак", "Тропа", "Вершина"];
  const here = links.findIndex((a) => a.hasAttribute("aria-current")) + 1;
  const dialog = document.createElement("dialog");
  dialog.id = "atlas";
  dialog.setAttribute("aria-labelledby", "atlas-heading");
  const row = (pin: boolean) =>
    items
      .map(({ hash, textContent }, i) => {
        const [x, y, h] = points[i];
        const current = here === i ? 'aria-current="location"' : "";
        const label = `<span class="place">${textContent}</span>`;
        const no = `<span class="stop-n">${String(i).padStart(2, "0")}</span>`;
        const altitude = `<span class="elevation">${h} ${t("м", "m")}</span>`;
        return `<a href="${hash}" ${current} data-stop="${i}" ${pin ? `style="left:${x / 10}%;top:${y / 10}%"` : ""}>${no}${label}${pin ? `<span class="spot">${landscape[i]}</span>` : altitude}</a>`;
      })
      .join("");
  dialog.innerHTML = `
    <div class="atlas-wrap">
      <div class="terrain">
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path d="${trail}" stroke="#1b1839" stroke-width="5" opacity=".45"/>
          <path d="${trail}" stroke="#ffdf9f" stroke-dasharray="3 7" stroke-linecap="round" stroke-width="2"/>
          <path class="climbed" d="${trail}" stroke="#ff7946" stroke-linecap="round" stroke-width="3.5"/>
        </svg>
        <div class="markers">${row(true)}</div>
      </div>
      <div class="register">
        <h2 id="atlas-heading">${t("Маршрут", "Route map")}</h2>
        <div class="chapters">${row(false)}</div>
      </div>
      <button type="button" autofocus aria-label="${t("Закрыть карту", "Close map")}">
        <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
      </button>
    </div>`;
  document.body.append(dialog);
  const markers = [...dialog.querySelectorAll<HTMLAnchorElement>(".markers a")];
  const rows = [...dialog.querySelectorAll<HTMLAnchorElement>(".chapters a")];
  const path = dialog.querySelector<SVGPathElement>(".climbed")!;
  const distance = path.getTotalLength();
  // Prefix lengths give the exact distances to the markers on the curved trail.
  const measure = path.cloneNode() as SVGPathElement;
  const legs = trail.split(/(?=[CS])/);
  const lengths = points.map((_, i) => {
    if (!i) return 0;
    measure.setAttribute("d", legs.slice(0, i + 1).join(""));
    return measure.getTotalLength();
  });
  path.style.strokeDasharray = String(distance);
  function highlight(i: number) {
    path.style.strokeDashoffset = String(distance - lengths[i]);
    for (const set of [markers, rows]) set.forEach((a, n) => a.classList.toggle("lit", i === n));
  }
  highlight(here);
  const narrow = matchMedia("(max-aspect-ratio: 1/1), (max-width: 48em)");
  function presentation() {
    markers.forEach((a) => (a.tabIndex = narrow.matches ? 0 : -1));
    dialog.querySelector(".markers")!.setAttribute("aria-hidden", String(!narrow.matches));
  }
  presentation();
  narrow.addEventListener("change", presentation);
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.onkeydown = (e) => {
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    const group = narrow.matches ? markers : rows;
    const active = group.findIndex((a) => a === document.activeElement);
    const forward = e.key === "ArrowRight" || e.key === (narrow.matches ? "ArrowUp" : "ArrowDown");
    group[active < 0 ? here : (active + (forward ? 1 : -1) + group.length) % group.length].focus();
  };
  for (const a of [...rows, ...markers]) {
    a.onpointerenter = a.onfocus = () => highlight(+a.dataset.stop!);
    a.onpointerleave = a.onblur = () => highlight(here);
    a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      // Don't flash through every scene on the way to a distant chapter.
      const html = document.documentElement;
      html.style.scrollBehavior = "auto";
      dialog.close();
      requestAnimationFrame(() => (html.style.scrollBehavior = ""));
    };
  }
  dialog.showModal();
  document.documentElement.classList.add("intermission");
  return new Promise<void>((resolve) => {
    dialog.onclose = () => {
      narrow.removeEventListener("change", presentation);
      document.documentElement.classList.remove("intermission");
      dialog.remove();
      resolve();
    };
  });
}
