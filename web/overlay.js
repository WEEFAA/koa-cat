/* Cat Cursor — overlay runtime hosted inside the native AppKit app.
 *
 * The native host owns a click-through desktop window and polls the pointer
 * with NSEvent (no event taps, no accessibility permission). It pushes input
 * into this page through window.__catInput(x, y, buttons, on, sound).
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

  // ── Cat controller & renderer ──────────────────────────────────────────
  let width = 1;
  let height = 1;
  let enabled = false;
  let controller = null;
  let lastButtons = 0;
  let leftGesture = null;
  const DRAG_THRESHOLD = 4;
  let lastAnim = 0;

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
    ctx.clearRect(0, 0, width, height);
  }

  function resizeCanvas() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (controller) {
      controller.setBounds(width, height);
      controller.setScale(scale());
    }
    lastAnim = 0;
  }

  function draw(c) {
    ctx.clearRect(0, 0, width, height);
    CatRig.draw(ctx, c.pose, {
      x: c.x,
      y: c.y,
      scale: c.scale,
      view: [0, 0, width, height],
    });
  }

  function enable(x, y) {
    enabled = true;
    lastAnim = 0;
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
    // Paint one frame immediately so the cat is visible on the very first tick.
    const c = controller.update(1 / 60, performance.now());
    draw(c);
  }

  function disable() {
    enabled = false;
    leftGesture = null;
    lastAnim = 0;
    Sound.setActive(false);
    if (controller) {
      controller.pointerLeave();
      controller = null;
    }
    clear();
  }

  window.__catInput = function (x, y, buttons, on, sound) {
    Sound.setSound(!!sound);
    if (!on) {
      if (enabled) disable();
      return;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const cur = buttons | 0;
    if (!enabled || !controller) {
      enable(x, y);
      lastButtons = cur;
      return;
    }
    const now = performance.now();
    const px = clamp(x, 0, width);
    const py = clamp(y, 0, height);
    controller.pointerMove(px, py, now);
    const prev = lastButtons;
    lastButtons = cur;
    const fresh = cur & ~prev;
    if ((fresh & 1) && !(cur & 6)) {
      leftGesture = { x: px, y: py, dragging: false };
    }
    if (fresh & 6 || ((fresh & 1) && (cur & 6))) {
      if (leftGesture?.dragging) controller.drop();
      leftGesture = null;
      controller.press(cur & 4 || (cur & 3) === 3 ? "both" : "right", px, py, now);
    }
    if (!leftGesture) return;
    if (!(cur & 1)) {
      if (leftGesture.dragging) controller.drop();
      else controller.press("left", leftGesture.x, leftGesture.y, now);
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
    else clear();
  };

  function frame() {
    requestAnimationFrame(frame);
    if (!enabled || !controller) {
      lastAnim = 0;
      return;
    }
    const now = performance.now();
    const dt = lastAnim ? Math.min((now - lastAnim) / 1000, 0.05) : 1 / 60;
    lastAnim = now;
    if (dt <= 0) return;
    const c = controller.update(dt, now);
    Sound.frame(c.state);
    draw(c);
  }

  CatRig.coat = "black";
  CatClips.animal = CatRig.animal || "cat";
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(frame);
})();
