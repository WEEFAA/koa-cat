/* Koa cursor — overlay runtime hosted inside the native AppKit app.
 *
 * The native host owns a click-through desktop window and polls the pointer
 * with NSEvent (no event taps, no accessibility permission). It pushes input
 * into this page through window.__catInput(x, y, buttons, on, sound, plume, mode).
 *
 * Modes: 0 energetic (direct follow), 1 lazy (lagged follow),
 * 2 wonderer (energetic on mouse movement, Perlin-noise wandering when idle).
 *
 * Everything else — the cat engine, rendering, and audio — stays local here.
 */
(() => {
  "use strict";

  const canvas = document.getElementById("cat");
  const ctx = canvas.getContext("2d", { alpha: true });
  const REDUCED =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const voice = JV.voices.cat;

  // ── Sound ──────────────────────────────────────────────────────────────
  // Same local sound bank and mix behavior as the original page, scoped to
  // the black cat and desktop pet states.
  const Sound = (() => {
    const buffers = new Map();
    const loops = new Map();
    const lastPlay = new Map();
    let ac = null;
    let master = null;
    let active = false;
    let enabled = true;
    let fall = null;
    let sleepAt = -1e9;

    function ensure() {
      if (!enabled || !active) return;
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          ac = new AC();
        } catch (_) {
          return;
        }
        master = ac.createGain();
        master.gain.value = 0.9;
        master.connect(ac.destination);
        for (const [name, value] of Object.entries(JV)) {
          if (typeof value !== "string") continue;
          let bytes;
          try {
            const bin = atob(value);
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          } catch (_) {
            continue;
          }
          try {
            ac.decodeAudioData(
              bytes.buffer,
              (buf) => {
                buffers.set(name, buf);
              },
              () => {},
            );
          } catch (_) {}
        }
      }
      if (ac.state !== "running") {
        const p = ac.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    }

    const canPlay = (name) =>
      active &&
      enabled &&
      ac &&
      ac.state === "running" &&
      buffers.has(name);

    function oneShot(name, opts = {}) {
      if (!canPlay(name)) return null;
      const now = ac.currentTime;
      const group = opts.group || name;
      const prev = lastPlay.get(group);
      if (prev != null && now - prev < (opts.gap ?? 0.04)) return null;
      lastPlay.set(group, now);
      const vary = opts.vary ?? 0.1;
      const rate = (opts.rate || 1) * (1 + (Math.random() - 0.5) * vary);
      const src = ac.createBufferSource();
      src.buffer = buffers.get(name);
      src.playbackRate.value = rate;
      const gain = ac.createGain();
      gain.gain.value = opts.gain ?? 1;
      src.connect(gain);
      gain.connect(master);
      try {
        src.start();
      } catch (_) {
        return null;
      }
      return { src, gain };
    }

    function loop(name, on, opts = {}) {
      const existing = loops.get(name);
      if (on && !existing) {
        if (!canPlay(name)) return;
        const [start, len] = JV.loops[name] || [0, 0];
        const src = ac.createBufferSource();
        src.buffer = buffers.get(name);
        src.loop = true;
        src.loopStart = start;
        src.loopEnd = start + len;
        const gain = ac.createGain();
        const now = ac.currentTime;
        const fade = opts.fade ?? 0.2;
        gain.gain.setValueAtTime(1e-4, now);
        gain.gain.linearRampToValueAtTime(opts.gain ?? 1, now + fade);
        src.connect(gain);
        gain.connect(master);
        try {
          src.start(now, start);
        } catch (_) {
          return;
        }
        loops.set(name, { src, gain });
      } else if (!on && existing) {
        const out = opts.out ?? 0.2;
        const now = ac.currentTime;
        try {
          existing.gain.gain.cancelScheduledValues(now);
          existing.gain.gain.setTargetAtTime(0, now, out / 3);
          existing.src.stop(now + out * 2);
        } catch (_) {}
        loops.delete(name);
      }
    }

    function stopAll() {
      for (const name of [...loops.keys()]) loop(name, false, { out: 0.05 });
      if (fall) {
        try {
          fall.src.stop();
        } catch (_) {}
        fall = null;
      }
    }

    function setSound(on) {
      on = !!on;
      if (on === enabled) return;
      enabled = on;
      if (!enabled) stopAll();
      else ensure();
    }

    function setActive(on) {
      on = !!on;
      if (on === active) return;
      active = on;
      if (active) {
        ensure();
      } else {
        stopAll();
        if (ac && ac.state === "running") {
          const p = ac.suspend();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      }
    }

    function meow(loud) {
      if (!enabled || !active) return;
      const strong = loud > 0.5;
      const pool = strong ? voice.loud : voice.soft;
      const name = pool[Math.floor(Math.random() * pool.length)];
      oneShot(name, {
        rate: 1.06, // black cat voice, same as the original shell
        gap: strong ? 0.7 : 0.35,
        group: "meow",
      });
    }

    function paw(side) {
      if (!enabled || !active) return;
      oneShot(side === "both" ? "pats" : "pat", { vary: 0.16 });
    }

    function change(next, prev) {
      if (!enabled || !active) return;
      if (next === "stretch") oneShot("rub");
      else if (prev === "stretch" && next !== "spinFall") oneShot("drop");
      if (next === "spinFall") {
        if (!fall) fall = oneShot("fall", { vary: 0 });
      } else if (prev === "spinFall" && fall) {
        try {
          fall.src.stop();
        } catch (_) {}
        fall = null;
      }
      if (next === "sleep") sleepAt = performance.now();
    }

    function frame(state) {
      if (!ac || !active || !enabled) return;
      const now = performance.now();
      loop(voice.happy, state === "purr360", {
        rate: 1.06,
        fade: 0.35,
        out: 0.6,
      });
      loop("roll", state === "roll", { fade: 0.08, out: 0.12 });
      loop(voice.sleep, state === "sleep" && now - sleepAt < 14000, {
        rate: 1.06,
        fade: 1.2,
        out: 1.6,
      });
    }

    return { setSound, setActive, meow, paw, change, frame };
  })();

  // ── Perlin noise for the Wonderer wander path ─────────────────────────
  // Classic 2D gradient noise with a fixed permutation table, so the wander
  // is deterministic, smooth, and entirely local (no Math.random flicker).
  const PERM = new Uint8Array(512);
  {
    const p = [
      151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140, 36,
      103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120, 234, 75, 0,
      26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33, 88, 237, 149, 56,
      87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71, 134, 139, 48, 27, 166, 77,
      146, 158, 231, 83, 111, 229, 122, 60, 211, 133, 230, 220, 105, 92, 41, 55, 46,
      245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187,
      208, 89, 18, 169, 200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173,
      186, 3, 64, 52, 217, 226, 250, 124, 123, 5, 202, 38, 147, 118, 126, 255, 82, 85,
      212, 207, 206, 59, 227, 47, 16, 58, 17, 182, 189, 28, 42, 223, 183, 170, 213, 119,
      248, 152, 2, 44, 154, 163, 70, 221, 153, 101, 155, 167, 43, 172, 9, 129, 22, 39,
      253, 19, 98, 108, 110, 79, 113, 224, 232, 178, 185, 112, 104, 218, 246, 97, 228,
      251, 34, 242, 193, 238, 210, 144, 12, 191, 179, 162, 241, 81, 51, 145, 235, 249,
      14, 239, 107, 49, 192, 214, 31, 181, 199, 106, 157, 184, 84, 204, 176, 115, 121,
      50, 45, 127, 4, 150, 254, 138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243, 141,
      128, 195, 78, 66, 215, 61, 156, 180,
    ];
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  function grad(hash, x, y) {
    switch (hash & 7) {
      case 0:
        return x + y;
      case 1:
        return x - y;
      case 2:
        return -x + y;
      case 3:
        return -x - y;
      case 4:
        return x;
      case 5:
        return -x;
      case 6:
        return y;
      default:
        return -y;
    }
  }
  function perlin2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const X = xi & 255;
    const Y = yi & 255;
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const v = fade(yf);
    const aa = PERM[PERM[X] + Y];
    const ab = PERM[PERM[X] + Y + 1];
    const ba = PERM[PERM[X + 1] + Y];
    const bb = PERM[PERM[X + 1] + Y + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v);
  }

  // ── Cat controller & renderer ──────────────────────────────────────────
  const MODE_ENERGETIC = 0;
  const MODE_LAZY = 1;
  const MODE_WONDERER = 2;
  // Lazy: exponential ease (seconds) capped below the run gait threshold.
  const LAZY_TAU = 0.35;
  const LAZY_MAX_SPEED = 150; // px/s
  // Wonderer: wait for a brief mouse pause, then wander at a walking pace.
  const WONDER_IDLE_MS = 900;
  const WANDER_MIN_SPEED = 65; // px/s
  const WANDER_MAX_SPEED = 115; // px/s (still below the controller's run speed)

  let width = 1;
  let height = 1;
  let enabled = false;
  let plumeTail = false;
  let controller = null;
  let lastButtons = 0;
  let leftGesture = null;
  const DRAG_THRESHOLD = 4;
  let lastAnim = null;
  let animationFrame = null;
  let resting = false;
  let mode = MODE_ENERGETIC;
  let mouseX = 0;
  let mouseY = 0;
  let lastMouseMove = 0;
  let lazyX = 0;
  let lazyY = 0;
  let wanderX = 0;
  let wanderY = 0;
  let wanderActive = false;
  let sentX = 0;
  let sentY = 0;
  // Include the largest pose, shadow, and effects at the desktop pet scale.
  const SURFACE_SIZE = 512;

  // A desktop pet should stay pet-sized: the overlay covers every display, so
  // scale must not grow with the window (the original web hero scaled up to
  // 3.9× on a desktop viewport). ~1.25× draws the cat around 130 pt wide.
  const PET_SCALE = 1.25;

  function scale() {
    const animal = CatRig.ANIMALS[CatRig.animal] || {};
    const fit = Math.min(PET_SCALE, width / 260, height / 260);
    return Math.max(0.3, fit) * (animal.scale || 1);
  }

  function clear() {
    ctx.clearRect(0, 0, SURFACE_SIZE, SURFACE_SIZE);
  }

  function resizeCanvas() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (enabled) {
      const pixels = Math.round(SURFACE_SIZE * dpr);
      if (canvas.width !== pixels || canvas.height !== pixels) {
        canvas.width = canvas.height = pixels;
      }
      const backingScale = pixels / SURFACE_SIZE;
      ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
    }
    if (controller) {
      controller.setBounds(width, height);
      controller.setScale(scale());
    }
    lastAnim = null;
  }

  function draw(c) {
    const left = Math.round(c.x) - SURFACE_SIZE / 2;
    const top = Math.round(c.y) - SURFACE_SIZE / 2;
    canvas.style.transform = `translate(${left}px, ${top}px)`;
    clear();
    CatRig.draw(ctx, c.pose, {
      x: c.x - left,
      y: c.y - top,
      scale: c.scale,
      plumeTail,
      view: [-left, -top, width - left, height - top],
    });
  }

  function normalizeMode(value) {
    value = value | 0;
    return value === MODE_LAZY || value === MODE_WONDERER ? value : MODE_ENERGETIC;
  }

  function feedPointer(x, y, now) {
    if (!controller) return;
    controller.pointerMove(x, y, now);
    sentX = x;
    sentY = y;
  }

  function anchorModePointers(x, y, active) {
    sentX = x;
    sentY = y;
    lazyX = x;
    lazyY = y;
    wanderX = x;
    wanderY = y;
    wanderActive = !!active;
  }

  function enable(x, y) {
    enabled = true;
    resting = false;
    lastAnim = null;
    resizeCanvas();
    const px = clamp(x, 0, width);
    const py = clamp(y, 0, height);
    controller = CatController.create({
      x: px,
      y: py,
      scale: scale(),
      reducedMotion: REDUCED,
    });
    controller.setBounds(width, height);
    controller.on("hit", (e) => Sound.paw(e.side));
    controller.on("meow", (e) => Sound.meow(e.loud));
    controller.on("state", (e) => Sound.change(e.state, e.prev));
    Sound.setActive(true);
    mouseX = px;
    mouseY = py;
    lastMouseMove = performance.now();
    lastButtons = 0;
    leftGesture = null;
    anchorModePointers(px, py, false);
    // Paint one frame immediately so the cat is visible on the very first tick.
    const c = controller.update(1 / 60, performance.now());
    draw(c);
    animationFrame = requestAnimationFrame(frame);
  }

  function disable() {
    enabled = false;
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
    canvas.width = canvas.height = 1;
    leftGesture = null;
    lastAnim = null;
    wanderActive = false;
    Sound.setActive(false);
    if (controller) {
      controller.pointerLeave();
      controller = null;
    }
  }

  window.__catInput = function (x, y, buttons, on, sound, plume, nextMode) {
    const now = performance.now();
    Sound.setSound(!!sound);
    plumeTail = !!plume;
    const next = normalizeMode(nextMode);
    if (!on) {
      mode = next;
      if (enabled) disable();
      return;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const cur = buttons | 0;
    if (!enabled || !controller) {
      mode = next;
      enable(x, y);
      lastButtons = cur;
      return;
    }
    const modeChanged = next !== mode;
    const px = clamp(x, 0, width);
    const py = clamp(y, 0, height);
    const moved = Math.hypot(px - mouseX, py - mouseY) > 0.01;
    const prev = lastButtons;
    if (modeChanged) {
      // Anchor synthetic pointers to the last pointer the controller saw.
      lazyX = sentX;
      lazyY = sentY;
      wanderX = sentX;
      wanderY = sentY;
      wanderActive = false;
      lastMouseMove = now;
      mode = next;
    }
    mouseX = px;
    mouseY = py;
    resting = false;
    if (moved || cur !== 0 || cur !== prev) lastMouseMove = now;
    lastButtons = cur;

    if (mode === MODE_ENERGETIC) {
      feedPointer(px, py, now);
    } else if (cur !== 0 || modeChanged) {
      // Buttons and mode switches take effect at the real cursor immediately.
      feedPointer(px, py, now);
      anchorModePointers(px, py, false);
      lastMouseMove = now;
    } else if (mode === MODE_WONDERER && moved) {
      // Energetic following whenever the mouse actually moves.
      feedPointer(px, py, now);
      anchorModePointers(px, py, false);
    }
    // Lazy without buttons eases toward the cursor in stepMode(); an idle
    // Wonderer starts its Perlin wander there once the pause is long enough.

    const fresh = cur & ~prev;
    if ((fresh & 1) && !(cur & 6)) {
      leftGesture = { x: px, y: py, dragging: false };
    }
    if (fresh & 6 || ((fresh & 1) && (cur & 6))) {
      if (leftGesture?.dragging) controller.drop();
      leftGesture = null;
      controller.press(cur & 4 || (cur & 3) === 3 ? "both" : "right", px, py, now);
      anchorModePointers(px, py, false);
    }
    if (!leftGesture) return;
    if (!(cur & 1)) {
      if (leftGesture.dragging) controller.drop();
      else {
        controller.press("left", leftGesture.x, leftGesture.y, now);
        anchorModePointers(leftGesture.x, leftGesture.y, false);
      }
      leftGesture = null;
    } else if (
      !leftGesture.dragging &&
      Math.hypot(px - leftGesture.x, py - leftGesture.y) >= DRAG_THRESHOLD
    ) {
      leftGesture.dragging = controller.grab({ height: 2, dy: 0 });
    }
  };

  window.__catOff = function () {
    if (enabled) disable();
  };

  // Advance the synthetic pointer for Lazy and Wonderer modes. Runs from the
  // animation loop so idle Rust polls (which only fire on input changes) still
  // let the cat lag behind the cursor or wander around on its own.
  function stepMode(now, dt) {
    if (!controller) return;
    if (mode === MODE_LAZY) {
      if (lastButtons !== 0) return;
      const dx = mouseX - lazyX;
      const dy = mouseY - lazyY;
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
        lazyX = mouseX;
        lazyY = mouseY;
      } else {
        const k = 1 - Math.exp(-dt / LAZY_TAU);
        let sx = dx * k;
        let sy = dy * k;
        const cap = LAZY_MAX_SPEED * dt;
        const step = Math.hypot(sx, sy);
        if (step > cap) {
          sx *= cap / step;
          sy *= cap / step;
        }
        lazyX += sx;
        lazyY += sy;
      }
      if (lazyX !== sentX || lazyY !== sentY) feedPointer(lazyX, lazyY, now);
      return;
    }
    if (mode !== MODE_WONDERER) return;
    if (lastButtons !== 0) {
      lastMouseMove = now;
      wanderActive = false;
      return;
    }
    if (now - lastMouseMove < WONDER_IDLE_MS) return;
    if (!wanderActive) {
      wanderActive = true;
      wanderX = sentX;
      wanderY = sentY;
    }
    const t = now / 1000;
    const angle = perlin2(t * 0.12, 17.31) * Math.PI * 2;
    let vx = Math.cos(angle);
    let vy = Math.sin(angle);
    const marginX = Math.max(1, Math.min(120, width * 0.18));
    const marginY = Math.max(1, Math.min(100, height * 0.18));
    if (wanderX < marginX) vx += ((marginX - wanderX) / marginX) * 2.2;
    else if (wanderX > width - marginX)
      vx -= ((wanderX - (width - marginX)) / marginX) * 2.2;
    if (wanderY < marginY) vy += ((marginY - wanderY) / marginY) * 2.2;
    else if (wanderY > height - marginY)
      vy -= ((wanderY - (height - marginY)) / marginY) * 2.2;
    const len = Math.hypot(vx, vy) || 1;
    const pace = clamp(0.5 + 0.5 * perlin2(t * 0.19, 53.7), 0, 1);
    const speed = WANDER_MIN_SPEED + (WANDER_MAX_SPEED - WANDER_MIN_SPEED) * pace;
    wanderX = clamp(wanderX + (vx / len) * speed * dt, 0, width);
    wanderY = clamp(wanderY + (vy / len) * speed * dt, 0, height);
    feedPointer(wanderX, wanderY, now);
  }

  function frame(now) {
    animationFrame = null;
    if (!enabled || !controller) return;
    animationFrame = requestAnimationFrame(frame);
    const elapsed = lastAnim === null ? 1000 / 60 : now - lastAnim;
    const interval = 1000 / (resting ? 30 : 60);
    // Allow a little display-clock jitter around the target interval.
    if (lastAnim !== null && elapsed < interval - 1) return;
    lastAnim = now;
    const dt = Math.min(elapsed / 1000, 0.05);
    stepMode(now, dt);
    const c = controller.update(dt, now);
    resting = c.state === "idle" || c.state === "sit" || c.state === "sleep";
    Sound.frame(c.state);
    draw(c);
  }

  CatRig.coat = "black";
  CatClips.animal = CatRig.animal || "cat";
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  canvas.width = canvas.height = 1;
})();
