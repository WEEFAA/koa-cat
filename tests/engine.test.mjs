import test from "node:test";
import assert from "node:assert/strict";

// The engine modules attach their public APIs to globalThis, matching the browser build.
for (const name of ["pose", "rig", "clips", "breeds", "hamster", "rabbit", "controller"]) {
  await import(`../src/engine/${name}.js`);
}

const { CatPose, CatRig, CatClips, CatController } = globalThis;

const EXPECTED_CLIPS = [
  "idle",
  "walk",
  "run",
  "sit",
  "loading",
  "lieDown",
  "sleep",
  "wake",
  "pawLeft",
  "pawRight",
  "pawBoth",
  "spinFall",
  "purr360",
  "stretch",
  "meow",
  "roll",
];

const LOCKED_COATS = ["dog", "pug", "dachshund", "hamster", "rabbit"];

function createMockContext() {
  const gradient = { addColorStop() {} };
  return new Proxy(
    {
      getTransform() {
        return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      },
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        const noop = (...args) => {
          if (
            prop === "createLinearGradient" ||
            prop === "createRadialGradient" ||
            prop === "createPattern"
          ) {
            return gradient;
          }
          if (prop === "measureText") return { width: 10 };
          return undefined;
        };
        target[prop] = noop;
        return noop;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );
}

function assertFiniteTree(value, path = "pose") {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} must be finite, got ${value}`);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assertFiniteTree(child, `${path}.${key}`);
  }
}

function resetCat() {
  CatRig.coat = "black";
  CatClips.animal = "cat";
}

test("CatPose creates defaults, merges overrides, and interpolates angles the short way", () => {
  const rest = CatPose.rest();
  assert.equal(rest.root.yaw, 0);
  assert.equal(rest.head.y, 50);
  assert.equal(rest.legFL.z, 17);

  const custom = CatPose.make({ head: { x: 99 } });
  assert.equal(custom.head.x, 99);
  assert.equal(custom.head.y, 50, "unspecified fields keep their defaults");
  assert.equal(rest.head.x, 0, "defaults are not mutated");

  const a = CatPose.make({ root: { yaw: -Math.PI * 0.9 }, head: { yaw: -Math.PI * 0.9 } });
  const b = CatPose.make({ root: { yaw: Math.PI * 0.9 }, head: { yaw: Math.PI * 0.9 } });
  const mid = CatPose.lerp(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(mid.root.yaw) - Math.PI) < 1e-9, "angle interpolation wraps");
  assert.ok(Math.abs(Math.abs(CatPose.wrap(3 * Math.PI)) - Math.PI) < 1e-9);
});

test("the sprite sheet exposes the 16 cat clips, each with frames, a duration, and a pose", () => {
  assert.deepEqual(CatClips.names, EXPECTED_CLIPS);
  for (const name of EXPECTED_CLIPS) {
    const clip = CatClips.clips[name];
    assert.equal(typeof clip.label, "string", `${name} label`);
    assert.ok(clip.label.length > 0, `${name} label is non-empty`);
    assert.ok(Number.isInteger(clip.frames) && clip.frames > 0, `${name} frames`);
    assert.ok(Number.isFinite(clip.duration) && clip.duration > 0, `${name} duration`);
    assert.equal(typeof clip.pose, "function", `${name} pose`);
    assert.equal(typeof clip.loop, "boolean", `${name} loop`);
  }
  assert.equal(CatClips.clips.idle.loop, true);
  assert.equal(CatClips.clips.pawLeft.loop, false);
});

test("every clip evaluates to finite poses across all eight facings", () => {
  for (const name of CatClips.names) {
    const clip = CatClips.clips[name];
    for (let dir = 0; dir < 8; dir++) {
      for (const t of [0, 0.13, 0.25, 0.5, 0.73, 0.99, 1]) {
        const pose = clip.pose(t, dir);
        for (const part of ["root", "pelvis", "chest", "head", "tail", "eyes", "fx", "shadow"]) {
          assert.ok(pose[part] && typeof pose[part] === "object", `${name}@${t} has ${part}`);
        }
        assertFiniteTree(pose, `${name}@${t}/dir${dir}`);
      }
    }
  }
});

test("black is the default coat and the five other animals remain locked previews", () => {
  resetCat();
  assert.equal(CatRig.coat, "black");
  assert.equal(CatRig.animal, "cat");
  assert.equal(CatRig.COATS.black.label, "Black cat");
  assert.equal(CatRig.COATS.orange.label, "Orange striped cat");
  assert.deepEqual(Object.keys(CatRig.COATS), ["black", "orange", ...LOCKED_COATS]);

  // The app treats a coat with an `animal` flag as "coming soon" and does not allow selecting it.
  assert.equal(CatRig.COATS.black.animal, undefined);
  assert.equal(CatRig.COATS.orange.animal, undefined);
  for (const coat of LOCKED_COATS) {
    assert.equal(CatRig.COATS[coat].animal, coat, `${coat} is a registered locked animal`);
    assert.ok(CatRig.ANIMALS[coat], `${coat} has an animal definition`);
  }
  assert.equal(CatClips.animal, "cat");
});

test("the rig draws every frame of every clip for the black and orange cats", () => {
  const ctx = createMockContext();
  let draws = 0;

  for (const coat of ["black", "orange"]) {
    resetCat();
    CatRig.coat = coat;
    for (const name of CatClips.names) {
      const clip = CatClips.clips[name];
      for (let frame = 0; frame < clip.frames; frame++) {
        const t = clip.loop ? frame / clip.frames : frame / (clip.frames - 1);
        const pose = clip.pose(t, frame % 8);
        const skeleton = CatRig.draw(ctx, pose, {
          x: 300,
          y: 300,
          scale: 1.16,
          view: [0, 0, 1280, 800],
          debug: frame === 0,
        });
        assert.equal(skeleton.tail.length, 13, `${name} tail chain`);
        assert.ok(Number.isFinite(skeleton.root.x) && Number.isFinite(skeleton.root.y));
        draws++;
      }
    }
  }

  assert.equal(draws, 446 * 2);
  resetCat();
});

test("all registered coat rigs render a smoke frame of every clip", () => {
  const ctx = createMockContext();
  const originalCoat = CatRig.coat;
  const originalAnimal = CatClips.animal;
  try {
    for (const coat of Object.keys(CatRig.COATS)) {
      CatRig.coat = coat;
      CatClips.animal = CatRig.animal;
      for (const name of CatClips.names) {
        const clip = CatClips.clips[name];
        const pose = clip.pose(0.5, Math.min(7, clip.frames - 1));
        assert.doesNotThrow(
          () => CatRig.draw(ctx, pose, { x: 200, y: 200, scale: 1, view: [0, 0, 800, 600] }),
          `${coat}/${name}`,
        );
      }
    }
  } finally {
    CatRig.coat = originalCoat;
    CatClips.animal = originalAnimal;
    resetCat();
  }
});

test("CatController exposes its public API", () => {
  assert.deepEqual(Object.keys(CatController).sort(), ["Shake", "TUNE", "create"]);
  assert.equal(typeof CatController.create, "function");
  assert.equal(typeof CatController.Shake, "function");
  assert.equal(typeof CatController.TUNE, "object");
  assert.ok(CatController.TUNE && Object.keys(CatController.TUNE).length > 0);
});
