import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const overlay = readFileSync(new URL("../web/overlay.js", import.meta.url), "utf8");

test("desktop input grabs on drag, drops on release, and swats on click", () => {
  const actions = [];
  const controller = {
    setBounds() {},
    on() {},
    update: () => ({}),
    pointerMove() {},
    pointerLeave() {},
    grab() {
      actions.push("grab");
      return true;
    },
    drop() {
      actions.push("drop");
    },
    press(button) {
      actions.push(button);
    },
  };
  const window = { innerWidth: 800, innerHeight: 600, addEventListener() {} };
  const canvas = { getContext: () => ({ clearRect() {}, setTransform() {} }) };

  vm.runInNewContext(overlay, {
    window,
    document: { getElementById: () => canvas },
    requestAnimationFrame() {},
    performance: { now: () => 100 },
    JV: { voices: { cat: {} } },
    CatRig: { ANIMALS: {}, draw() {} },
    CatClips: {},
    CatController: { create: () => controller },
  });

  const input = (x, buttons, on = true) => window.__catInput(x, 300, buttons, on, false);
  input(200, 0);
  input(200, 1);
  input(202, 1);
  assert.deepEqual(actions, []);
  input(220, 1);
  input(260, 1);
  input(260, 0);
  assert.deepEqual(actions, ["grab", "drop"]);

  input(260, 1);
  input(260, 0);
  input(260, 2);
  assert.deepEqual(actions, ["grab", "drop", "left", "right"]);

  input(260, 0);
  input(260, 1);
  input(260, 1, false);
  input(260, 1);
  input(280, 1);
  input(280, 0);
  assert.deepEqual(actions, ["grab", "drop", "left", "right"]);
});
