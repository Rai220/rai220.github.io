import "./ui.js";

function init() {
  // A small point renderer. Three projections share particle IDs so even a
  // transition interrupted halfway can turn smoothly towards the next surface.
  const canvas = document.querySelector("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const halo = document.createElement("canvas");
  halo.className = "halo";
  halo.setAttribute("aria-hidden", "true");
  canvas.after(halo);
  const glow = halo.getContext("2d");
  if (!ctx || !glow || !window.ResizeObserver || !window.IntersectionObserver)
    return;
  const studio = document.querySelector("dialog");
  const fps = document.querySelector("#fps");
  let samples = 0,
    first = 0,
    speed = 1;
  // Track CPU cost separately from monitor refresh rate. Skip alternate points
  // only after sustained slow frames. Keep all surfaces for smooth transitions.
  let thinning = 1,
    frames = 0,
    renderTime = 0;
  const pointLabel = document.querySelector("#points");

  const { sin, cos, PI, min, max, abs, sqrt } = Math;
  const tau = PI * 2;
  const clamp = (v, a, b) => max(a, min(b, v));
  const count = 65536;
  const stride = 4;
  const from = new Float32Array(count * stride),
    to = new Float32Array(from.length);
  const lut = new Uint32Array(4096);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const toggle = document.querySelector("#pause");
  const figure = canvas.closest("figure");
  const en = document.documentElement.lang === "en";
  const names = en ? ["Flux", "Orbit", "Vortex"] : ["Поток", "Орбита", "Вихрь"];
  let current = 0,
    mix = 1,
    running = !motion.matches,
    visible = false;
  let phase = 0,
    turn = 0,
    tilt = 0,
    velocity = 0,
    drag = null,
    frame = 0,
    previous = 0;
  let width,
    height,
    buffer,
    pixels,
    energy,
    scale,
    lightMap,
    glowPixels,
    glowBuffer;
  const palette = new Uint32Array(1024);
  const pulse = new Float32Array(1024);
  let cursorX = 0,
    cursorY = 0,
    focus = 0,
    hover = false;
  function colors(theme) {
    const rates = [
      [0.23, 0.88, 2.3],
      [2.4, 0.53, 0.12],
      [0.77, 0.22, 2.3],
    ][theme];
    for (let i = 0; i < palette.length; i++) {
      const v = i / 80;
      const alpha = 115 * (1 - Math.exp(-v * 0.74));
      const green = 65 + 160 * (1 - Math.exp(-v * 0.4));
      palette[i] =
        (alpha << 24) |
        (theme === 1
          ? (25 << 16) | (green << 8) | 255
          : theme === 2
            ? 0xff2080
            : 0xff0000 | (green << 8) | 20);
    }

    // Precompute a tone curve. Dense crossings go from blue to cyan to white.
    for (let i = 0; i < lut.length; i++) {
      const x = i / 76;
      const r = 6 + 249 * (1 - Math.exp(-x * rates[0]));
      const g = 10 + 245 * (1 - Math.exp(-x * rates[1]));
      const b = 17 + 238 * (1 - Math.exp(-x * rates[2]));
      lut[i] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
  }
  colors(0);

  // Angle resolution is finer than one projected pixel even on a large canvas.
  const period = 16384;
  const sine = new Float32Array(period);
  for (let i = 0; i < period; i++) sine[i] = sin((i * tau) / period);
  const wave = (angle) => sine[(angle * (period / tau)) & (period - 1)];
  const quadrature = (angle) =>
    sine[(angle * (period / tau) + period / 4) & (period - 1)];

  function generate(mode) {
    let seed = 123412;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    }
    for (let i = 0; i < count; i++) {
      const j = i * stride;
      const t = (tau * ((i % 1024) + random() * 0.9)) / 1024;
      const v = random();
      const spread = random();
      const dust = spread < 0.19;
      const rj = random();
      const jitter = (dust ? 0.86 : 0.013) * rj * rj * rj;
      const u = tau * (dust ? v : (Math.floor(i / 1024) + 0.5) / 64);
      let x, y, z;
      if (mode === 0) {
        const a = u + 4 * t + 0.36 * quadrature(3 * u);
        const d = 0.579 + 0.165 * quadrature(a) + 0.182 * quadrature(3 * t);
        x = d * quadrature(2 * t);
        y = d * wave(2 * t);
        z = 0.388 * wave(3 * t) + 0.18 * wave(a);
      } else if (mode === 1) {
        const k = u / PI - 1 + 0.1 * wave(5 * t) * (1 - abs(u / PI - 1));
        const r = sqrt(max(0, 1 - k * k));
        const p = 0.79 + 0.046 * wave(5 * t + 9 * k) + 0.035 * wave(u * 6);
        x = p * r * quadrature(t);
        y = p * k;
        z = p * r * wave(t);
      } else {
        const r = 0.055 + 0.93 * sqrt(v);
        const a =
          8 * r +
          (Math.floor((4 * t) / tau) * PI) / 2 +
          0.22 * wave(t * 4) +
          0.11 * u;
        x = r * quadrature(a);
        y = r * wave(a);
        z = 0.13 * wave(3 * a + u) * r + 0.04 * quadrature(6 * t);
      }
      const lightSeed = random();
      const cube = lightSeed * lightSeed * lightSeed;
      const light = dust ? 26 + cube * cube * cube * 350 : 38 + lightSeed * 94;
      to[j] = x + (random() - 0.5) * jitter;
      to[j + 1] = y + (random() - 0.5) * jitter;
      to[j + 2] = z + (random() - 0.5) * jitter;
      to[j + 3] = light;
    }
  }

  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const ratio = min(
      devicePixelRatio,
      1.8,
      950 / canvas.clientWidth,
      950 / canvas.clientHeight,
    );
    const w = max(1, Math.round(canvas.clientWidth * ratio)),
      h = max(1, Math.round(canvas.clientHeight * ratio));
    if (w === width && h === height) {
      request();
      return;
    }
    width = canvas.width = w;
    height = canvas.height = h;
    scale = min(width * 0.48, height * 0.465);
    buffer = ctx.createImageData(width, height);
    pixels = new Uint32Array(buffer.data.buffer);
    energy = new Uint16Array(width * height);
    halo.width = Math.ceil(width / 8);
    halo.height = Math.ceil(height / 8);
    glowBuffer = glow.createImageData(halo.width, halo.height);
    glowPixels = new Uint32Array(glowBuffer.data.buffer);
    lightMap = new Float32Array(glowPixels.length);
    request();
  }

  function draw() {
    const pitch = 0.37 + 0.24 * sin(phase * 0.79) + tilt;
    const yaw = 0.12 + 0.25 * sin(phase * 0.65) + turn;
    const roll = -0.46 + phase * 0.22;
    const a = cos(pitch),
      b = sin(pitch),
      c = cos(yaw),
      d = sin(yaw),
      e = cos(roll),
      f = sin(roll);
    const t = mix * mix * (3 - 2 * mix);
    const intensity = (scale * scale * thinning) / 74000;
    const haloWidth = halo.width;
    const drift = sin(phase * 1.46) * 0.18;
    const lens = focus * 0.32;
    const lensSize = 15 / (scale * scale);
    const centerX = width * cursorX,
      centerY = height * cursorY;
    for (let i = 0; i < 1024; i++) {
      const w = cos(i * (tau / 1024) * 3 - phase * 3);
      pulse[i] = 0.84 + 0.18 * w + 0.76 * w ** 8;
    }
    lightMap.fill(0);
    energy.fill(0);
    // One pass through interleaved position and luminance data. Splat
    // subpixel samples into four neighbors without allocating per point.
    for (let j = 0; j < to.length; j += stride * thinning) {
      const x = to[j] * t + from[j] * (1 - t);
      const y = to[j + 1] * t + from[j + 1] * (1 - t);
      const z = to[j + 2] * t + from[j + 2] * (1 - t);
      const h = x * c + z * d + drift * y * z;
      const depth = z * c - x * d;
      const k = y * a - depth * b + drift * x * x;
      const q = y * b + depth * a;
      const s = scale * (1 + q * 0.13);
      let px = width * 0.5 + s * (h * e - k * f);
      let py = height * 0.5 + s * (k * e + h * f);
      if (lens > 0.001) {
        const rx = px - centerX,
          ry = py - centerY;
        const bend = lens / (1 + (rx * rx + ry * ry) * lensSize);
        px += rx * bend;
        py += ry * bend;
      }
      const ix = px | 0,
        iy = py | 0;
      if (ix < 1 || iy < 1 || ix >= width - 2 || iy >= height - 2) continue;
      const p = iy * width + ix;
      const l =
        to[j + 3] *
        intensity *
        max(0.1, 1.18 + q * 1.08) *
        pulse[(j >> 2) & 1023];
      lightMap[(iy >> 3) * haloWidth + (ix >> 3)] += l;
      const dx = px - ix,
        dy = py - iy;
      const top = l * (1 - dy),
        bottom = l * dy;
      energy[p] += top * (1 - dx);
      energy[p + 1] += top * dx;
      energy[p + width] += bottom * (1 - dx);
      energy[p + width + 1] += bottom * dx;
    }
    for (let i = 0; i < pixels.length; i++)
      pixels[i] = lut[min(4095, energy[i])];
    // Two separable binomial filters on the 1/8-size light grid.
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < lightMap.length; j += haloWidth) {
        let left = 0;
        for (let i = j; i < j + haloWidth; i++) {
          const mid = lightMap[i];
          lightMap[i] =
            (left + 2 * mid + (i + 1 === j + haloWidth ? 0 : lightMap[i + 1])) *
            0.25;
          left = mid;
        }
      }
      for (let x = 0; x < haloWidth; x++) {
        let up = 0;
        for (let i = x; i < lightMap.length; i += haloWidth) {
          const mid = lightMap[i];
          lightMap[i] = (up + 2 * mid + (lightMap[i + haloWidth] || 0)) * 0.25;
          up = mid;
        }
      }
    }
    for (let i = 0; i < glowPixels.length; i++)
      glowPixels[i] = palette[min(1023, lightMap[i] * 0.012) | 0];
    ctx.putImageData(buffer, 0, 0);
    glow.putImageData(glowBuffer, 0, 0);
  }
  function request() {
    if (!frame && visible && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || !buffer) return;
    const dt = min(0.05, (now - previous) / 1000);
    previous = now;
    if (running && !drag) {
      phase += dt * 0.46 * speed;
      turn += velocity * dt;
      velocity *= Math.exp(-3 * dt);
    }
    focus +=
      ((hover && !drag && running ? 1 : 0) - focus) * (1 - Math.exp(-10 * dt));
    mix = min(1, mix + dt * 1.1);
    const start = performance.now();
    draw();
    if (running && !drag && mix === 1) {
      renderTime += min(30, performance.now() - start);
      if (++frames === 60) {
        const mean = renderTime / frames;
        if (mean > 12 && thinning < 4) thinning *= 2;
        else if (mean < 4 && thinning > 1) thinning /= 2;
        pointLabel.textContent = String(count / thinning).replace(
          /(\d+)(\d{3})$/,
          "$1 $2",
        );
        renderTime = frames = 0;
      }
    }
    if (studio.open && running && !drag) {
      if (!samples) first = now;
      if (now - first >= 750) {
        fps.textContent =
          " / " + Math.round((1000 * samples) / (now - first)) + " FPS";
        samples = 0;
      } else samples++;
    }
    if ((running && !drag) || mix < 1) request();
  }
  function change(step) {
    const t = mix * mix * (3 - 2 * mix);
    for (let i = 0; i < to.length; i++) from[i] += (to[i] - from[i]) * t;
    current = (current + step + names.length) % names.length;
    generate(current);
    mix = motion.matches || !running ? 1 : 0;
    document.querySelector("#mode").textContent =
      "0" + (current + 1) + "  /  " + names[current];
    request();
  }
  function play(value) {
    running = value;
    samples = 0;
    fps.textContent = "";
    toggle.setAttribute(
      "aria-label",
      running ? (en ? "Pause" : "Пауза") : en ? "Play" : "Запустить",
    );
    toggle.classList.toggle("stopped", !running);
    if (!value) {
      velocity = 0;
      mix = 1;
      focus = 0;
    }
    request();
  }
  document.querySelector("#prev").onclick = () => change(-1);
  document.querySelector("#next").onclick = () => change(1);
  toggle.onclick = () => play(!running);
  motion.addEventListener("change", () => play(!motion.matches));
  canvas.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    samples = 0;
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    velocity = 0;
  };
  canvas.onpointermove = (event) => {
    if (!event.isPrimary) return;
    if (!drag) {
      hover = event.pointerType === "mouse";
      cursorX = event.offsetX / canvas.clientWidth;
      cursorY = event.offsetY / canvas.clientHeight;
      return;
    }
    const dx = ((event.clientX - drag.x) * 5) / canvas.clientWidth;
    turn += dx;
    tilt = clamp(
      tilt + ((event.clientY - drag.y) * 4) / canvas.clientHeight,
      -2.7,
      2.7,
    );
    velocity = clamp((dx * 1000) / max(10, event.timeStamp - drag.time), -4, 4);
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
    request();
  };
  canvas.onpointerleave = () => (hover = false);
  canvas.onlostpointercapture = (event) => {
    if (drag && event.timeStamp - drag.time > 90) velocity = 0;
    drag = null;
    request();
  };
  canvas.onkeydown = (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(
        event.key,
      )
    )
      return;
    event.preventDefault();
    if (event.key === "Home") turn = tilt = velocity = 0;
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      turn += event.key === "ArrowLeft" ? -0.18 : 0.18;
    else tilt += event.key === "ArrowUp" ? -0.18 : 0.18;
    request();
  };
  // Let the browser paint the document first. Deep links below the intro
  // need no geometry or pixel buffers until the visitor scrolls up.
  canvas.tabIndex = -1;
  let initialized = false;
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible && !initialized) {
      initialized = true;
      generate(0);
      from.set(to);
      resize();
      play(running);
      canvas.tabIndex = 0;
      figure.classList.add("ready");
      new ResizeObserver(resize).observe(canvas);
    }
    request();
  }).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    samples = 0;
    request();
  });
  const home = figure.parentNode;
  const zoom = document.querySelector("#zoom");
  const close = document.querySelector("#close");
  zoom.onclick = () => {
    studio.insertBefore(figure, studio.querySelector(".tools"));
    studio.showModal();
    close.focus();
    samples = 0;
    resize();
  };
  close.onclick = () => studio.close();
  studio.onclose = () => {
    home.append(figure);
    zoom.focus({ preventScroll: true });
    resize();
  };
  const choices = studio.querySelectorAll(".colors button");
  for (const [i, button] of choices.entries())
    button.onclick = () => {
      colors(i);
      for (const item of choices)
        item.setAttribute("aria-pressed", String(item === button));
      request();
    };
  const slider = studio.querySelector("input");
  slider.oninput = () => (speed = slider.valueAsNumber);
  document.querySelector("#reset").onclick = () => {
    if (current !== 0) change(-current);
    slider.value = speed = 1;
    turn = tilt = velocity = phase = 0;
    choices[0].click();
    request();
  };
}
init();
