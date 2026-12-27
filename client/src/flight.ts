import type { World } from "./world";
import "./flight.css";

/** Edit points, in seconds, along the same path as a reader scrolling the page.
 * Dwell at the landmarks, cross the layer of white cloud quickly and allow time
 * for the flags to unfurl, the mosaic to assemble and the name to rise at night. */
function measure() {
  const height = document.querySelector("#world")!.clientHeight;
  const stop = (seconds: number, selector: string, fraction: number) => {
    const r = document.querySelector(selector)!.getBoundingClientRect();
    return [seconds, r.top + scrollY + r.height * fraction - height / 2];
  };
  const works = document.querySelectorAll(".work");
  return [
    [0, 0], [2.4, 0], stop(4, ".hero", 0.95), stop(5, ".hero", 1.65),
    stop(6.5, "#about .copy", 0.4), stop(8.5, "#gigachat4", 0.45), stop(10, "#gigachat4", 0.68),
    stop(11.6, "#sdk", 0.5), stop(13, "#cubic", 0.42), stop(14.3, "#cubic", 0.72),
    stop(17, "#research .copy", 0.08), stop(18, "#research .copy", 0.25),
    stop(20.2, ".play", 0.32), stop(22, ".play", 0.56),
    stop(23.4, "#projects > .copy", -0.96), stop(26.8, "#projects > .copy", 0.5), stop(28.4, "#projects > .copy", 0.62),
    ...Array.from(works, (el, i) => stop(30.4 + 7.2 * i / Math.max(1, works.length - 1), "#" + el.id, 0.5)),
    stop(40.5, "#media .copy", 0.04), stop(44, "#media .copy", 0.92),
    stop(46.8, "#best .copy", 0.08), stop(50, "#best .copy", 0.94),
    stop(52.5, "#services", 0.23), stop(54.5, "#services", 0.74),
    stop(57.5, "#contact", 0.74), stop(60, "#contact", 0.88),
  ];
}

const two = (n: number) => String(n).padStart(2, "0");
const icon = (d: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export function flight(getWorld: () => World | null, sound: HTMLButtonElement, english: boolean) {
  const t = (ru: string, en: string) => english ? en : ru;
  const chapters = [
    [0, "top", "", t("Вершина", "Summit"), t("При обучении нейросеть ищет путь вниз, к меньшей ошибке.", "Training a neural network means finding a path downhill, towards a smaller error.")],
    [5, "about", "valley", t("Долина", "Valley"), t("Высота каменных башен у тропы показывает результаты GigaChat в тестах.", "The stone towers beside the path show how GigaChat scored on benchmarks.")],
    [16, "research", "salt", t("Солончак", "Salt flat"), t("Что выучит модель, если половина решений неверна?", "What will a model learn if half the solutions are wrong?")],
    [24, "projects", "project-1", t("Дюны", "Dunes"), t("Каждый проект с открытым кодом стал скульптурой.", "Each open-source project became a sculpture.")],
    [39, "media", "mosaic", t("Мозаика", "Mosaic"), t("Больше девяти тысяч плиток складываются в эмблему RoboFuture.", "Over nine thousand tiles come together to form the RoboFuture emblem.")],
    [45, "best", "cinema", t("Кинотеатр", "Cinema"), t("Под открытым небом идут самые популярные доклады года.", "The most watched talks of the year play under the stars.")],
    [51, "services", "camp", t("Лагерь", "Camp"), t("У костра можно обсудить идею нового агента.", "Meet by the fire to talk about building an agent together.")],
    [56, "contact", "lake", t("Озеро", "Lake"), t("Отсюда видна вершина, где начался наш путь.", "Look back at the summit where we started.")],
  ] as const;
  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dialog = document.createElement("dialog");
  const button = (id: string, name: string, d: string) =>
    `<button type="button" id="${id}" aria-label="${name}" title="${name}">${icon(d)}</button>`;
  const camera = t("Сохранить кадр", "Save frame");
  dialog.id = "flight";
  dialog.setAttribute("aria-label", t("Полёт от вершины до озера", "Flight from summit to lake"));
  dialog.innerHTML = `
    <div class="view"></div>
    <div class="deck">
      <span class="chapter"></span>
      ${button("photo", camera, "M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0")}
      ${button("listen", t("Звук", "Sound"), "")}
      ${button("leave", t("Закрыть", "Close"), "M5 5l14 14M5 19 19 5")}
    </div>
    <div class="subtitles">
      <p></p>
      <a><span></span>${icon("M5 12h14m-6-6 6 6-6 6")}</a>
    </div>
    <div class="controls">
      ${button("hold", "", "")}
      <time></time>
      <div class="rail">
        ${chapters.map(([start], i) => `<i style="flex:${(chapters[i + 1]?.[0] ?? 60) - start}"></i>`).join("")}
        <input type="range" min="0" max="60" step="0.1" value="0" aria-label="${t("Время полёта", "Flight time")}">
      </div>
      <span>01:00</span>
      ${button("prev", t("Предыдущая глава", "Previous chapter"), "M5 5v14m14-14L9 12l10 7z")}
      ${button("next", t("Следующая глава", "Next chapter"), "M19 5v14M5 5l10 7-10 7z")}
    </div>
    <div class="toast" role="status"></div>`;
  document.body.append(dialog);
  const find = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  const caption = find(".subtitles p"), title = find(".chapter"), link = find<HTMLAnchorElement>(".subtitles a"),
    reel = find<HTMLInputElement>("input"), label = find("time"), photo = find<HTMLButtonElement>("#photo"),
    listen = find("#listen"), hold = find("#hold"), view = find(".view"),
    prev = find<HTMLButtonElement>("#prev"), next = find<HTMLButtonElement>("#next");
  listen.replaceChildren(sound.querySelector("svg")!.cloneNode(true));
  const works = [...document.querySelectorAll(".work")];
  const bars = [...dialog.querySelectorAll("i")];
  let shots = measure(), time = 0, last = 0, frame = 0, current = -1, playing = true;
  let live: World | null = null;
  const layout = () => {
    shots = measure();
    if (!playing) render();
  };
  const resize = new ResizeObserver(layout);
  resize.observe(document.body);
  resize.observe(dialog);
  // The film can be opened and paused before the renderer finishes starting.
  const changes = new MutationObserver(() => {
    if (!playing) render();
  });
  changes.observe(root, { attributeFilter: ["class"] });
  changes.observe(sound, { attributeFilter: ["aria-pressed"] });
  let previousSecond = -1;
  function render() {
    const world = getWorld();
    live = still.matches ? null : world;
    if (listen.hidden !== !world) listen.hidden = !world;
    if (listen.title !== sound.title) {
      listen.setAttribute("aria-pressed", sound.getAttribute("aria-pressed")!);
      listen.title = sound.title;
    }
    if (photo.hidden !== !live) photo.hidden = !live;
    const index = chapters.reduce<number>((n, [start], i) => time >= start ? i : n, 0);
    const [, id, file, name, line] = chapters[index];
    if (current !== index) {
      current = index;
      prev.disabled = !index;
      next.disabled = index === chapters.length - 1;
      title.textContent = two(index + 1) + " / " + two(chapters.length) + "   " + name;
      link.href = "#" + id;
      link.querySelector("span")!.textContent = index ? document.querySelector(`#nav a[href="#${id}"]`)!.textContent : t("К началу", "Back to start");
    }
    let text: string = line, stillFile: string = file;
    if (live && time >= 11.6 && time < 16) text = t("В 2013 году мы научили этот куб поддерживать разговор.", "In 2013 we taught this cube to hold a conversation.");
    if (live && time >= 19 && time < 24) text = t("Каждый шар — один процент вероятности. Оранжевые достались верному ответу.", "Each ball is one percent of the probability. Orange balls represent the correct answer.");
    if (live && time >= 56 && !still.matches) text = t("Коснитесь неба над озером, чтобы увидеть звездопад.", "Touch the sky above the lake to send a shower of stars across it.");
    if (time >= 30 && time < 39 && works.length) {
      const work = works[Math.min(works.length - 1, Math.max(0, Math.round((time - 30.4) * (works.length - 1) / 7.2)))];
      text = work.querySelector("h3")!.textContent!;
      stillFile = work.id;
    }
    if (caption.textContent !== text) {
      caption.textContent = text;
      if (!still.matches) caption.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1 }], { duration: 350 });
    }
    if (live) {
      const i = Math.max(1, shots.findIndex(([s]) => s >= time));
      const [a, from] = shots[i-1], [b, to] = shots[i];
      const k = (time - a) / (b - a);
      // A little easing at each edit, with enough velocity to carry the camera through.
      const u = k + 0.42 * k * (1 - k) * (2 * k - 1);
      live.direct(Math.max(0, from + u * (to - from)), time);
      if (!view.hidden) view.hidden = true;
    } else {
      if (view.hidden !== !stillFile) view.hidden = !stillFile;
      if (view.dataset.file !== stillFile) {
        view.dataset.file = stillFile;
        view.style.backgroundImage = stillFile ? `url(/scenes/${stillFile}.webp)` : "";
      }
    }
    if (previousSecond !== Math.floor(time)) {
      previousSecond = Math.floor(time);
      label.textContent = time < 60 ? "00:" + two(previousSecond) : "01:00";
      reel.setAttribute("aria-valuetext", name + ", " + label.textContent);
    }
    reel.value = String(time);
    bars.forEach((bar, i) => {
      const a = chapters[i][0], b = chapters[i + 1]?.[0] ?? 60;
      bar.style.setProperty("--fill", String(Math.min(1, Math.max(0, (time-a)/(b-a)))));
    });
  }
  const tick = (now: number) => {
    // A shader compilation stall shouldn't skip a landmark.
    if (last) time = Math.min(60, time + Math.min(0.4, (now - last) / 1000));
    last = now;
    render();
    if (time === 60) play(false);
    else frame = requestAnimationFrame(tick);
  };
  function play(on: boolean) {
    cancelAnimationFrame(frame);
    last = 0;
    playing = on;
    if (on && time >= 60) time = 0;
    hold.title = on ? t("Пауза", "Pause") : time === 60 ? t("Сначала", "Replay") : t("Продолжить", "Resume");
    hold.classList.toggle("replay", time === 60);
    hold.setAttribute("aria-label", hold.title);
    hold.innerHTML = icon(on ? "M8 5v14m8-14v14" : time >= 60 ? "M3 11a9 9 0 1 1 2 7M3 5v6h6" : "M7 4l13 8-13 8z");
    if (on) frame = requestAnimationFrame(tick);
  }
  function seek(seconds: number) {
    time = Math.min(60, Math.max(0, seconds));
    render();
    play(playing && time < 60);
  }
  function close() {
    cancelAnimationFrame(frame);
    resize.disconnect();
    changes.disconnect();
    document.removeEventListener("visibilitychange", visibility);
    still.removeEventListener("change", motion);
    getWorld()?.direct(null);
    root.classList.remove("touring");
    dialog.close();
    dialog.remove();
  }
  const visibility = () => { last = 0 };
  const motion = () => {
    if (still.matches) getWorld()?.direct(null);
    render();
  };
  still.addEventListener("change", motion);
  document.addEventListener("visibilitychange", visibility);
  dialog.oncancel = (e) => { e.preventDefault(); close() };
  find("#leave").onclick = close;
  link.onclick = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    // Land directly on the chapter being watched, without traversing the
    // preceding chapters a second time via smooth scrolling.
    root.style.scrollBehavior = "auto";
    close();
    requestAnimationFrame(() => root.style.scrollBehavior = "");
  };
  listen.onclick = () => { sound.click(); render() };
  hold.onclick = () => play(!playing);
  prev.onclick = () => seek(chapters[current - 1][0]);
  next.onclick = () => seek(chapters[current + 1][0]);
  reel.oninput = () => seek(reel.valueAsNumber);
  dialog.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      seek(time + (e.key === "ArrowLeft" ? -3 : 3));
    } else if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      play(!playing);
    }
  };
  photo.onclick = async () => {
    photo.disabled = true;
    const note = find(".toast");
    try {
      const blob = await live?.photo();
      if (!blob) throw Error("No frame");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "krestnikov-" + chapters[current][1] + "-" + two(Math.floor(time)) + ".jpg";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      note.textContent = t("Кадр сохранён", "Frame saved");
    } catch {
      note.textContent = t("Не удалось сохранить кадр", "Could not save frame");
    }
    setTimeout(() => note.textContent = "", 1800);
    photo.disabled = false;
  };
  root.classList.add("touring");
  dialog.showModal();
  hold.focus();
  render();
  play(true);
}
