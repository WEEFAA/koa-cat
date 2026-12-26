import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const overlay = readFileSync(new URL("../web/overlay.js", import.meta.url), "utf8");

function createHarness({ state = "idle" } = {}) {
  const actions = [];
  const drawnTails = [];
  const pointerMoves = [];
  const frames = new Map();
  let nextFrame = 0;
  let now = 100;
  const controller = {
    setBounds() {},
    on() {},
    update: () => ({ x: 200, y: 300, state: typeof state === "function" ? state(pointerMoves) : state }),
    pointerMove(x, y, t) {
      pointerMoves.push({ x, y, t });
    },
    pointerLeave() {},
    grab() {
      actions.push("grab");
      return true;
    },
    drop() {
      actions.push("drop");
    },
    press(button, x, y, t) {
      actions.push(button);
      pointerMoves.push({ x, y, t });
    },
  };
  const window = { innerWidth: 800, innerHeight: 600, addEventListener() {} };
  const canvas = { style: {}, getContext: () => ({ clearRect() {}, setTransform() {} }) };

  vm.runInNewContext(overlay, {
    window,
    document: { getElementById: () => canvas },
    requestAnimationFrame(callback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame(id) {
      frames.delete(id);
    },
    performance: { now: () => now },
    JV: { voices: { cat: {} } },
    CatRig: { ANIMALS: {}, draw: (_ctx, _pose, options) => drawnTails.push(options.plumeTail) },
    CatClips: {},
    CatController: { create: () => controller },
  });

  const input = (x, y, buttons, on = true, sound = false, plume = false, mode = 0) =>
    window.__catInput(x, y, buttons, on, sound, plume, mode);
  const render = (time) => {
    now = time;
    const entry = frames.entries().next().value;
    if (!entry) throw new Error("no animation frame scheduled");
    const [id, callback] = entry;
    frames.delete(id);
    callback(time);
  };
  const step = (dtMs, count = 1) => {
    for (let i = 0; i < count; i++) render(now + dtMs);
  };

  return {
    input,
    render,
    step,
    frames,
    actions,
    drawnTails,
    pointerMoves,
    canvas,
    window,
    get now() {
      return now;
    },
  };
}

test("desktop input grabs on drag, drops on release, and swats on click", () => {
  const h = createHarness();
  const { input, render, actions, drawnTails, frames, canvas } = h;
  const inputAt = (x, buttons, on = true, plume = false) =>
    input(x, 300, buttons, on, false, plume);

  assert.equal(frames.size, 0);
  inputAt(200, 0);
  assert.equal(frames.size, 1);
  assert.equal(canvas.width, 512);
  assert.equal(canvas.style.transform, "translate(-56px, 44px)");
  inputAt(200, 0, true, true);
  render(120);
  inputAt(200, 0);
  render(140);
  assert.deepEqual(drawnTails, [false, true, false]);
  inputAt(200, 1);
  inputAt(202, 1);
  assert.deepEqual(actions, []);
  inputAt(220, 1);
  inputAt(260, 1);
  inputAt(260, 0);
  assert.deepEqual(actions, ["grab", "drop"]);

  inputAt(260, 1);
  inputAt(260, 0);
  inputAt(260, 2);
  assert.deepEqual(actions, ["grab", "drop", "left", "right"]);

  inputAt(260, 0);
  inputAt(260, 1);
  inputAt(260, 1, false);
  assert.equal(frames.size, 0);
  assert.equal(canvas.width, 1);
  inputAt(260, 1);
  inputAt(280, 1);
  inputAt(280, 0);
  assert.deepEqual(actions, ["grab", "drop", "left", "right"]);
});

test("lazy mode eases toward the cursor and snaps once it catches up", () => {
  const h = createHarness({ state: "walk" });
  const frameMs = 1000 / 60;
  h.input(100, 300, 0, true, false, false, 1);
  assert.equal(h.pointerMoves.length, 0);
  h.input(500, 300, 0, true, false, false, 1);
  // No instant jump: the frame loop eases the pointer instead.
  assert.equal(h.pointerMoves.length, 0);

  h.step(frameMs);
  assert.equal(h.pointerMoves.length, 1);
  const first = h.pointerMoves[0];
  assert.ok(first.x > 100 && first.x < 106, `first lazy step was ${first.x}`);
  assert.equal(first.y, 300);

  let prev = first.x;
  for (let i = 0; i < 60; i++) {
    h.step(frameMs);
    const p = h.pointerMoves[h.pointerMoves.length - 1];
    assert.ok(p.x >= prev);
    assert.ok(p.x - prev <= 150 * (frameMs / 1000) + 1e-6);
    prev = p.x;
  }
  assert.ok(prev > 150 && prev < 500);

  h.step(frameMs, 400);
  assert.equal(h.pointerMoves[h.pointerMoves.length - 1].x, 500);
  const settled = h.pointerMoves.length;
  h.step(frameMs, 10);
  assert.equal(h.pointerMoves.length, settled);
});

test("wonderer follows moving mouse and wanders with Perlin noise when idle", () => {
  const h = createHarness({ state: "walk" });
  const frameMs = 1000 / 60;
  h.input(200, 300, 0, true, false, false, 2);
  assert.equal(h.pointerMoves.length, 0);
  h.input(260, 320, 0, true, false, false, 2);
  assert.deepEqual(
    { x: h.pointerMoves.at(-1).x, y: h.pointerMoves.at(-1).y },
    { x: 260, y: 320 },
  );

  // A short pause stays with energetic (direct) following, not wandering.
  const before = h.pointerMoves.length;
  h.step(frameMs, 30);
  assert.equal(h.pointerMoves.length, before);

  // Past the idle delay, Perlin steering starts and keeps moving each frame.
  h.step(frameMs, 60);
  assert.ok(h.pointerMoves.length > before);
  const wander = h.pointerMoves.slice(before);
  let last = { x: 260, y: 320 };
  for (const p of wander) {
    assert.ok(p.x >= 0 && p.x <= 800 && p.y >= 0 && p.y <= 600);
    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    assert.ok(dist > 0, "wander should move every frame");
    assert.ok(dist <= 115 * (frameMs / 1000) + 1e-6);
    last = p;
  }
  assert.ok(Math.hypot(last.x - 260, last.y - 320) > 10);

  // A periodic host refresh with unchanged coordinates must not yank the cat
  // back to the parked cursor position.
  const parked = h.pointerMoves.at(-1);
  h.input(260, 320, 0, true, false, false, 2);
  assert.equal(h.pointerMoves.at(-1), parked);
  h.step(frameMs, 2);
  const resumed = h.pointerMoves.at(-1);
  assert.ok(Math.hypot(resumed.x - parked.x, resumed.y - parked.y) < 5);

  // Moving the mouse again snaps back to energetic direct following.
  h.input(400, 450, 0, true, false, false, 2);
  assert.equal(h.pointerMoves.at(-1).x, 400);
  assert.equal(h.pointerMoves.at(-1).y, 450);
  const afterMove = h.pointerMoves.length;
  h.step(frameMs, 20);
  assert.equal(h.pointerMoves.length, afterMove);
});
