import "./postcard.css";

const paper = "#fff4dc";

/** A little tooth in the paper. Keep the same grain while the greeting changes. */
function grain() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const ctx = tile.getContext("2d")!;
  const pixels = ctx.createImageData(128, 128);
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = Math.random() * 255;
    pixels.data[i + 3] = 12;
  }
  ctx.putImageData(pixels, 0, 0);
  return tile;
}

function postmark(ctx: CanvasRenderingContext2D, place: string, altitude: string, date: string, lake: boolean) {
  ctx.save();
  ctx.translate(1560, 973);
  ctx.rotate(-0.18);
  ctx.fillStyle = paper;
  const circle = (radius: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  };
  circle(171);
  ctx.fill();
  ctx.fillStyle = ctx.strokeStyle = lake ? "#285979" : "#b23e1e";
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.lineWidth = 7;
  circle(161);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  circle(150);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "600 32px Geologica, sans-serif";
  for (let i = 0; i < place.length; i++) {
    ctx.save();
    ctx.rotate((i - (place.length - 1) / 2) * 0.247);
    ctx.fillText(place[i], 0, -111);
    ctx.restore();
  }
  // The crest follows the view. A setting sun on the ridge or a moon over the lake.
  ctx.lineWidth = 6;
  ctx.stroke(
    new Path2D(
      lake
        ? "M-106 -9 Q-85 -22 -64 -9 T-22 -9 T20 -9 T62 -9 T104 -9 M-74 7 Q-56 -3 -38 7 T-2 7 T34 7 T70 7 M-5 -89 A32 32 0 1 0 31 -56 A36 36 0 0 1 -5 -89Z"
        : "M-106 5 L-48 -51 L-27 -29 M-53 5 L9 -77 L53 -15 L71 -31 L104 5 M-23 -34 L-5 -39 L7 -30 L22 -41 L38 -36 M-5 5 H66",
    ),
  );
  if (!lake) {
    ctx.beginPath();
    ctx.arc(58, -66, 15, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.font = "840 60px Flex, sans-serif";
  ctx.fillText(altitude, 0, 69);
  ctx.font = "500 26px Geologica, sans-serif";
  ctx.fillText(date, 0, 109, 172);
  ctx.restore();
}

export function postcard(english: boolean) {
  if (document.getElementById("postcard-dialog")) return;
  const t = (ru: string, en: string) => (english ? en : ru);
  const icon = (path: string) =>
    `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const dialog = document.createElement("dialog");
  dialog.id = "postcard-dialog";
  dialog.lang = t("ru", "en");
  dialog.setAttribute("aria-labelledby", "postcard-title");
  dialog.innerHTML = `
    <div class="postcard-layout">
      <button class="dismiss" type="button" aria-label="${t("Закрыть", "Close")}" autofocus>${icon("M5 5l14 14M5 19 19 5")}</button>
      <canvas width="1800" height="1200" role="img" aria-label="${t("Открытка", "Postcard")}"></canvas>
      <div class="postcard-controls">
        <h2 id="postcard-title">${t("Открытка на память", "A postcard to keep")}</h2>
        <div role="group" aria-label="${t("Пейзаж", "Scenery")}">
          <button type="button" aria-pressed="true">${icon("M2 19 12 4l10 15H2ZM8 10l3 2 2-2 4 2")}${t("Вершина", "Summit")}</button>
          <button type="button" aria-pressed="false">${icon("M3 13q2-2 4.5 0t4.5 0 4.5 0 4.5 0 M3 18q2-2 4.5 0t4.5 0 4.5 0 4.5 0 M7 8a5 5 0 0 1 10 0")}${t("Озеро", "Lake")}</button>
        </div>
        <label>${t("Имя на открытке", "Name on the postcard")}
          <input type="text" maxlength="24" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${t("Необязательно", "Optional")}">
        </label>
        <button class="primary" type="button" disabled>${icon("M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5")}${t("Скачать JPEG", "Download JPEG")}</button>
        <p role="status"></p>
      </div>
    </div>`;
  const canvas = dialog.querySelector("canvas")!,
    input = dialog.querySelector("input")!;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const [summit, shore] = dialog.querySelectorAll<HTMLButtonElement>('[role="group"] button');
  const save = dialog.querySelector<HTMLButtonElement>(".primary")!,
    status = dialog.querySelector("p")!;
  const today = new Date();
  const date = english
    ? today.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).toUpperCase()
    : today.toLocaleDateString("ru-RU");
  const texture = ctx.createPattern(grain(), "repeat")!;
  let lake = false,
    photo: HTMLImageElement;
  function draw() {
    if (!photo.naturalWidth) return;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const height = (photo.naturalWidth * 916) / 1688;
    ctx.drawImage(
      photo,
      0,
      (photo.naturalHeight - height) * (lake ? 0.5 : 0.25),
      photo.naturalWidth,
      height,
      56,
      56,
      1688,
      916,
    );
    postmark(ctx, lake ? t("ОЗЕРО", "LAKE") : t("ВЕРШИНА", "SUMMIT"), (lake ? "0" : "189") + t(" м", " m"), date, lake);

    // The monogram on the site, printed in two inks.
    ctx.fillStyle = "#113843";
    ctx.save();
    ctx.translate(66, 1046);
    ctx.scale(2, 2);
    ctx.fill(new Path2D("M0 2h9v15L22 2h11L18 19l16 19H22L9 22v16H0zM25 19 40 2h11L36 19l16 19H40z"));
    ctx.fillStyle = "#ed5126";
    ctx.beginPath();
    ctx.arc(55, 6, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
    ctx.fillRect(225, 1038, 2, 96);
    const name = input.value.trim().replace(/\s+/g, " ");
    const hello = lake ? t("Привет с озера", "Hello from the lake") : t("Привет с вершины", "Hello from the summit");
    const lines = english ? [hello + ",", name + "!"] : [name + ",", hello.toLowerCase() + "!"];
    const greeting = name ? lines.join(" ") : hello + "!";
    canvas.setAttribute("aria-label", greeting);
    ctx.font = "italic 105px Georgia, serif";
    const size = Math.min(105, (105 * 1100) / ctx.measureText(greeting).width);
    if (name && size < 72) {
      ctx.font = "italic 83px Georgia, serif";
      lines.forEach((line, i) => ctx.fillText(line, 270, 1064 + 88 * i, 1100));
    } else {
      ctx.font = `italic ${size}px Georgia, serif`;
      ctx.fillText(greeting, 270, 1086 + size * 0.28, 1100);
    }
    ctx.fillStyle = texture;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  async function scene(atLake: boolean) {
    lake = atLake;
    summit.setAttribute("aria-pressed", String(!lake));
    shore.setAttribute("aria-pressed", String(lake));
    save.disabled = true;
    canvas.setAttribute("aria-busy", "true");
    status.textContent = t("Готовим открытку…", "Preparing postcard…");
    const shot = new Image();
    photo = shot;
    shot.src = "/scenes/" + (lake ? "lake" : t("summit-ru", "summit-en")) + ".webp";
    try {
      await Promise.all([shot.decode(), document.fonts.ready]);
      if (!dialog.open || photo !== shot) return;
      draw();
      canvas.removeAttribute("aria-busy");
      status.textContent = t("Имя остаётся на вашем устройстве.", "Your name stays on your device.");
      save.disabled = false;
    } catch {
      if (!dialog.open || photo !== shot) return;
      status.textContent = t(
        "Не удалось загрузить пейзаж. Выберите его снова.",
        "Couldn’t load this view. Select it to retry.",
      );
    }
  }
  summit.onclick = () => scene(false);
  shore.onclick = () => scene(true);
  input.oninput = draw;
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) save.click();
  };
  save.onclick = () => {
    const filename = "krestnikov-" + (lake ? "lake" : "summit") + "-" + date.replaceAll(" ", "-") + ".jpg";
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          status.textContent = t("Не удалось сохранить открытку.", "Couldn’t save the postcard.");
          return;
        }
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      },
      "image/jpeg",
      0.93,
    );
  };
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.onclick = (event) => {
    event.stopPropagation();
    if (event.target === dialog) dialog.close();
  };
  dialog.onclose = () => {
    dialog.remove();
    document.documentElement.classList.remove("intermission");
  };
  document.body.append(dialog);
  dialog.showModal();
  document.documentElement.classList.add("intermission");
  scene(false);
}
